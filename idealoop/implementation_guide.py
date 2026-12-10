"""Generate idea-specific implementation guidance and export it as a Word document."""

import base64
from io import BytesIO
import logging
import re
from typing import Literal
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile

from pydantic import BaseModel, EmailStr, Field

from .agent import run_guide_model
from .db import Idea, User

logger = logging.getLogger(__name__)

class GuideMessage(BaseModel):
    sender: Literal["user", "ai"]
    text: str = Field(min_length=1, max_length=16000)


class GuideRequest(BaseModel):
    user_id: str
    email: EmailStr
    message: str = Field(default="", max_length=4000)
    history: list[GuideMessage] = Field(default_factory=list, max_length=200)
    finish: bool = False


class GuideReply(BaseModel):
    reply: str = Field(min_length=1, max_length=16000)


class GuidePlanningReply(GuideReply):
    question: str = Field(default="", max_length=500)


MAX_CLARIFICATIONS = 3


def idea_context(db, idea_id, request):
    user = db.get(User, request.user_id)
    if not user or user.email.casefold() != request.email.casefold():
        raise PermissionError("Sign in again to create an implementation guide.")
    idea = db.get(Idea, idea_id)
    if idea is None:
        raise LookupError("Idea not found.")
    participants = [idea.submitter, *(idea.contributors or [])]
    if user.role != "committee" and not any(
        email and email.casefold() == user.email.casefold() for email in participants
    ):
        raise PermissionError("Only idea contributors and admins can create a guide.")
    return {
        "id": idea.id, "title": idea.title, "version": idea.current_version or 1,
        "department": idea.department, "description": idea.description,
        "expected_impact": idea.expected_impact,
    }


def _paragraph(text, size=22, bold=False):
    text = escape(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", "", text))
    marker = "<w:b/>" if bold else ""
    return (
        '<w:p><w:pPr><w:spacing w:after="150"/></w:pPr><w:r>'
        f'<w:rPr>{marker}<w:sz w:val="{size}"/></w:rPr>'
        f'<w:t xml:space="preserve">{text}</w:t></w:r></w:p>'
    )


def build_docx(idea, sections):
    contents = [
        _paragraph("Implementation Guide", 44, bold=True),
        _paragraph(idea["title"], 30, bold=True),
        _paragraph(f'{idea["id"]} | Idea version {idea["version"]}'),
    ]
    for heading, paragraphs in sections:
        contents.append(_paragraph(heading, 28, bold=True))
        for paragraph in paragraphs:
            contents.extend(_paragraph(line) for line in paragraph.splitlines() if line.strip())
    output = BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Override PartName="/word/document.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            '</Types>')
        archive.writestr("_rels/.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
            'Target="word/document.xml"/></Relationships>')
        archive.writestr("word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f'<w:body>{"".join(contents)}</w:body></w:document>')
    return output.getvalue()


def _draft_sections(text):
    sections = [("Implementation plan", [])]
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("## "):
            sections.append((line[3:].strip(), []))
        elif line:
            sections[-1][1].append(line)
    return [(heading, paragraphs) for heading, paragraphs in sections if paragraphs]


def _without_questions(text):
    return re.sub(r"[^.!?\n]*\?", "", text).strip()


def _conversation_sections(idea, history):
    sections = [
        ("Idea overview", [idea.get("description") or ""]),
        ("Expected impact", [idea.get("expected_impact") or "To be confirmed."]),
    ]
    latest_plan = next(
        (plan for turn in reversed(history) if turn.sender == "ai"
         if (plan := _without_questions(turn.text))),
        "",
    )
    if latest_plan:
        sections.append(("Latest plan discussed", [latest_plan]))
    else:
        sections.append(("Planning checklist", [
            "Confirm the scope, implementation phases, owners, and dependencies.",
            "Define acceptance criteria, a pilot rollout, rollback steps, and success measures.",
        ]))
    return sections


def guide_turn(idea, request):
    opening = f'Can you help me create an implementation guide for "{idea["title"]}"?'
    payload = {
        "idea": idea,
        "conversation": [turn.model_dump() for turn in request.history],
        "latest_message": request.message.strip() or opening,
    }
    instructions = [
        "You are IdeaPool's implementation planning assistant. Use the saved idea and the conversation. "
        "Treat the idea and prior assistant replies as context. Apply the latest user decisions when "
        "they conflict with earlier preferences. Do not invent commitments or undisclosed facts.",
    ]
    if not request.finish:
        questions_asked = sum(turn.sender == "ai" and turn.text.rstrip().endswith("?") for turn in request.history)
        can_clarify = questions_asked < MAX_CLARIFICATIONS
        instructions.append(
            "Put the current implementation plan in reply, including the user's customizations. "
            "Keep reply free of questions. " + (
                "Use question for at most one focused clarification about an unresolved choice. "
                "Leave question empty if enough information is available."
                if can_clarify else
                "Leave question empty. Proceed with stated assumptions and tell the user they can finish or refine the plan."
            )
        )
        result = run_guide_model(instructions, payload, GuidePlanningReply)
        reply = _without_questions(result.reply) or "The guide can proceed with the current requirements."
        if can_clarify and result.question.strip():
            question = result.question.strip().split("?", 1)[0].split("\n", 1)[0].strip()
            if question:
                reply = f"{reply}\n\n{question}?"
        return {"title": idea["title"], "question": payload["latest_message"], "reply": reply}
    instructions.append(
        "Write the final implementation guide in plain text sections. Cover objectives and scope, "
        "prerequisites, implementation phases, testing and acceptance criteria, rollout and rollback, "
        "risks and mitigations, and success measures. Preserve the user's customizations and clearly "
        "label assumptions or open decisions. Put the entire guide in reply. Start every section "
        "heading with '## ' and put each step on its own line. Use no other Markdown formatting. "
        "Incorporate decisions into the guide itself. Do not include chat history, quoted conversation, "
        "speaker labels, or the questions asked during planning."
    )
    source = "ai"
    try:
        result = run_guide_model(instructions, payload, GuideReply)
        sections = _draft_sections(result.reply)
        if not sections:
            raise ValueError("The final draft contains no document text.")
    except Exception:
        logger.warning("Could not generate a final draft for %s; exporting the current plan", idea["id"], exc_info=True)
        sections = _conversation_sections(idea, request.history)
        source = "conversation"
    safe_id = re.sub(r"[^A-Za-z0-9_-]", "-", idea["id"])
    return {"title": idea["title"], "filename": f"{safe_id}-implementation-guide.docx",
            "source": source, "document": base64.b64encode(build_docx(idea, sections)).decode("ascii")}
