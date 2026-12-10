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


def _conversation_sections(idea, history):
    sections = [
        ("Idea overview", [idea.get("description") or ""]),
        ("Expected impact", [idea.get("expected_impact") or "To be confirmed."]),
    ]
    latest_plan = next((turn.text for turn in reversed(history) if turn.sender == "ai"), "")
    if latest_plan:
        sections.append(("Latest plan discussed", [latest_plan]))
    else:
        sections.append(("Planning checklist", [
            "Confirm the scope, implementation phases, owners, and dependencies.",
            "Define acceptance criteria, a pilot rollout, rollback steps, and success measures.",
        ]))
    requirements = [turn.text for turn in history if turn.sender == "user"]
    if requirements:
        sections.append(("Conversation requests and refinements", requirements))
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
        instructions.append(
            "Propose a concise, idea-specific plan and ask one or two relevant questions about unresolved "
            "choices such as scope, technology, resources, or rollout. On later turns, incorporate the user's "
            "customizations and summarize what changed. Avoid asking again about resolved choices."
        )
        result = run_guide_model(instructions, payload, GuideReply)
        return {"title": idea["title"], "question": payload["latest_message"], "reply": result.reply}
    instructions.append(
        "Write the final implementation guide in plain text sections. Cover objectives and scope, "
        "prerequisites, implementation phases, testing and acceptance criteria, rollout and rollback, "
        "risks and mitigations, and success measures. Preserve the user's customizations and clearly "
        "label assumptions or open decisions. Put the entire guide in reply. Start every section "
        "heading with '## ' and put each step on its own line. Use no other Markdown formatting."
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
