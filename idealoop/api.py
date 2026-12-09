"""IdeaLoop REST API. Mounted in main.py under /api/idealoop (see /docs).

Auth is mocked: each write names its `actor` and `role` (employee | committee | owner).
"""
import os
import re
from decimal import Decimal
from typing import Annotated, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from . import collabs, services as s
from .agent import PLAYBOOKS, run_playbook
from .db import Idea, Notification, init_db
from .schemas import CombinedIdea, FormSuggestions
from .mail import build_branded_email_html, send_email

Role = Literal["employee", "committee", "owner"]
router = APIRouter(prefix="/api/idealoop", tags=["IdeaLoop"])
init_db()


def call(fn, *args, **kw):
    try:
        with s.session() as db:
            return fn(db, *args, **kw)
    except LookupError as e:
        raise HTTPException(404, str(e))
    except PermissionError as e:
        raise HTTPException(403, str(e))
    except s.WorkflowError as e:
        raise HTTPException(400, str(e))
    except RuntimeError as e:
        raise HTTPException(502, f"AI service error: {e}")


class Actor(BaseModel):
    actor: str
    role: Role = "employee"


class IdeaIn(BaseModel):
    title: str
    department: str | None = None
    description: str
    expected_impact: str | None = None
    submitter: str
    estimated_cost_inr: Decimal | None = Field(default=None, ge=0, decimal_places=2)
    run_ai: bool = True
    confirm_new: bool = False   # true when the user clicks "Submit anyway" after a duplicate warning


class FormSuggestionsIn(BaseModel):
    fields: dict[str, str] = Field(max_length=12)


FORM_LIMITS = {
    "title": 120, "department": 30, "category": 40, "problem": 1200, "solution": 1200,
    "impact": 1000, "techStack": 200, "cost": 60, "effort": 5, "timeline": 5,
    "futureScope": 1000, "risks": 1000,
}
FORM_OPTIONS = {
    "department": ["QA", "Dev", "Development", "DevOps", "DBA", "PMO", "Finance", "HR", "Admin", "Other"],
    "category": ["Automation", "Artificial Intelligence", "Process Improvement", "Cost Optimization", "Security", "Other"],
}


@router.post("/idea-form/suggestions", response_model=FormSuggestions,
             summary="Generate editable values for blank idea form fields")
def suggest_form_fields(body: FormSuggestionsIn):
    filled = {key: body.fields.get(key, "").strip()[:limit]
              for key, limit in FORM_LIMITS.items() if body.fields.get(key, "").strip()}
    missing = FORM_LIMITS.keys() - filled.keys()
    if not missing or not any(filled.get(key) for key in ("title", "problem", "solution")):
        return {"suggestions": []}
    try:
        result, _ = run_playbook("suggest-idea-fields", {
            "filled": filled, "missing": sorted(missing),
            "options": FORM_OPTIONS, "limits": FORM_LIMITS,
        })
    except Exception as exc:
        raise HTTPException(502, "AI suggestions are temporarily unavailable. Try again shortly.") from exc

    suggestions = {}
    for entry in result.suggestions:
        key, value = entry.field, entry.value.strip()
        if key not in missing or not value or len(value) > FORM_LIMITS[key]:
            continue
        if key in FORM_OPTIONS and value not in FORM_OPTIONS[key]:
            continue
        if key in {"effort", "timeline"} and (not value.isascii() or not value.isdecimal() or int(value) < 1):
            continue
        if key == "cost" and not re.fullmatch(r"[0-9]+(?:[.][0-9]{1,2})?", value):
            continue
        suggestions.setdefault(key, value)
    return {"suggestions": [{"field": key, "value": value} for key, value in suggestions.items()]}


class RevisionIn(BaseModel):
    author: str
    title: str = ""
    description: str = ""
    expected_impact: str = ""


class OverrideIn(Actor):
    criterion: str
    score: int
    reason: str


class TransitionIn(Actor):
    to: str
    reason: str = ""


class CommentIn(Actor):
    body: str
    reply_to: Optional[int] = None


class StartIn(Actor):
    owner: str


class UpdateIn(BaseModel):
    author: str
    body: str


class ImpactIn(BaseModel):
    actor: str
    realised: float
    basis: Literal["estimated", "measured"]
    
class VersionDecisionIn(Actor):
    reason: str = ""


# ---------- ideas
@router.post("/ideas", summary="Submit an idea: duplicate check first, then save + evaluate",
             description="Returns status 'possible_duplicate' with matches (nothing saved) when the idea "
                         "already exists. Resend with confirm_new=true to submit anyway, or call "
                         "/collabs/{id}/invite to invite its submitter. Otherwise returns status 'submitted'.")
def submit(body: IdeaIn):
    data = body.model_dump(exclude={"submitter", "run_ai", "confirm_new", "estimated_cost_inr"})
    if body.estimated_cost_inr is not None:
        data["description"] += f"\n\nEstimated Cost: INR {body.estimated_cost_inr:.2f}"
    return call(s.submit_idea, data, body.submitter, body.run_ai, confirm_new=body.confirm_new)


@router.post("/ideas/{idea_id}/analyse", summary="Run or retry the AI evaluation")
def analyse(idea_id: str):
    return call(s.analyse_idea, idea_id)


@router.get("/ai-pending", summary="Ideas saved without an AI evaluation (AI was unavailable)")
def ai_pending():
    return call(s.ideas_pending_ai)


@router.get("/ideas")
def list_ideas(status: str = ""):
    return call(s.list_ideas_summary, status)


@router.delete("/ideas/{idea_id}", summary="Delete an idea and its related records")
def delete_idea(idea_id: str, actor: str, role: Role = "employee"):
    return call(s.delete_idea, idea_id, actor, role)


@router.get("/ideas/{idea_id}", summary="Everything about one idea, including the audit trail")
def get_idea(idea_id: str):
    return call(s.idea_detail, idea_id)


@router.get("/similar", summary="Live 'similar ideas exist' check while typing (no LLM)")
def similar(text: str, submitter: str):
    hits = call(s.similar_while_typing, text, submitter)
    return {"message": f"{len(hits)} similar idea(s) exist" if hits else "No similar ideas", "matches": hits}


# ---------- AI playbooks
@router.post("/ideas/{idea_id}/overlaps", summary="Run duplicate detection (similarity + detect-overlaps)")
def overlaps(idea_id: str):
    return call(s.detect_and_save, idea_id, "ai")


@router.post("/ideas/{idea_id}/refine", summary="Apply a revision and rescore; returns the score change")
def refine(idea_id: str, body: RevisionIn):
    return call(s.refine_idea, idea_id, body.model_dump(exclude={"author"}), body.author)

@router.get("/ideas/{idea_id}/versions", summary="Accepted version history")
def versions(idea_id: str):
    return call(s.list_versions, idea_id)

@router.get("/ideas/{idea_id}/versions/{version}", summary="One version, It's changes,and it's evaluation")
def version(idea_id: str, version: int):
    return call(s.get_version, idea_id, version)

@router.post("/ideas/{idea_id}/improve", summary="Preview an AI improvement")
def improve(idea_id: str, body: Actor):
    return call(s.improve_and_save, idea_id, body.actor, body.role)

@router.post("/ideas/{idea_id}/versions/{version}/accept", summary="make a proposed version the current version, then rescore")
def accept_version(idea_id: str, version: int, body: VersionDecisionIn):
    return call(s.accept_version, idea_id, version, body.actor, body.role)

@router.post("/ideas/{idea_id}/versions/{version}/reject", summary="Reject a proposed version")
def reject_version(idea_id: str, version: int, body: VersionDecisionIn):
    return call(s.reject_version, idea_id, version, body.actor, body.role, body.reason)

@router.get("/ideas/{idea_id}/discussion-summary", summary="AI committee summary (advisory)")
def summary(idea_id: str):
    return call(s.discussion_summary, idea_id)


# ---------- human decisions
@router.post("/ideas/{idea_id}/override", summary="Reviewer overrides an AI score (logged)")
def override(idea_id: str, body: OverrideIn):
    return call(s.override_score, idea_id, body.criterion, body.score, body.reason, body.actor, body.role)


@router.post("/merges/{proposal_id}/accept")
def accept_merge(proposal_id: int, body: Actor):
    return call(s.decide_merge, proposal_id, True, body.actor, body.role)


@router.post("/merges/{proposal_id}/reject")
def reject_merge(proposal_id: int, body: Actor):
    return call(s.decide_merge, proposal_id, False, body.actor, body.role)


@router.post("/ideas/{idea_id}/transition", summary="Move status (state machine enforced)")
def move(idea_id: str, body: TransitionIn):
    return call(s.transition, idea_id, body.to, body.actor, body.role, body.reason)


@router.post("/ideas/{idea_id}/comments")
def comment(idea_id: str, body: CommentIn):
    return call(s.add_comment, idea_id, body.actor, body.role, body.body, body.reply_to)


class CollaborationSource(CombinedIdea):
    description: str = Field(min_length=1, max_length=6500)


class CollaborationInvite(Actor):
    source: CollaborationSource
    additional_target_ids: list[str] = Field(default_factory=list, max_length=1)
    department: str | None = None


class CollaborationResponse(Actor):
    revision: int
    action: Literal["suggest", "approve", "decline"]
    draft: CombinedIdea | None = None


@router.get("/collabs")
def list_collabs(actor: str, role: Role = "employee"):
    return call(collabs.list_collabs, actor, role)


@router.post("/collabs/{target_id}/invite")
def invite_collab(target_id: str, body: CollaborationInvite):
    return call(collabs.invite, target_id, body.actor, {**body.source.model_dump(), "department": body.department},
                body.additional_target_ids)


@router.post("/collabs/{collab_id}/respond")
def respond_collab(collab_id: int, body: CollaborationResponse, background_tasks: BackgroundTasks):
    result = call(collabs.respond, collab_id, body.actor, body.revision, body.action,
                  body.draft.model_dump() if body.draft else None, body.role)
    if result["idea_id"]:
        background_tasks.add_task(call, s.analyse_idea, result["idea_id"])
    return result


# ---------- execution
class ImplementationProgressIn(Actor):
    stage: Literal["Design", "Development", "Testing", "Maintenance", "Live"]
    stage_percentages: dict[str, Annotated[int, Field(strict=True, ge=0, le=100)]] | None = None


@router.get("/progress")
def list_progress(actor: str, role: Role = "employee"):
    return call(s.list_progress_projects, actor, role)


@router.put("/ideas/{idea_id}/progress")
def update_progress(idea_id: str, body: ImplementationProgressIn):
    return call(s.save_implementation_progress, idea_id, body.actor, body.stage, body.stage_percentages)


@router.post("/ideas/{idea_id}/start", summary="Approved -> In Progress; runs plan-execution")
def start(idea_id: str, body: StartIn):
    return call(s.start_execution, idea_id, body.owner, body.actor, body.role)


@router.post("/milestones/{milestone_id}/complete")
def milestone_done(milestone_id: int, body: Actor):
    return call(s.complete_milestone, milestone_id, body.actor)


@router.post("/ideas/{idea_id}/updates")
def status_update(idea_id: str, body: UpdateIn):
    return call(s.post_update, idea_id, body.author, body.body)


@router.post("/impact/{impact_id}", summary="Record realised impact, tagged estimated or measured")
def impact(impact_id: int, body: ImpactIn):
    return call(s.record_impact, impact_id, body.realised, body.basis, body.actor)


# ---------- dashboard, notifications, playbooks
@router.get("/dashboard")
def get_dashboard():
    return call(s.dashboard)


@router.get("/notifications", summary="Mock Slack/Teams messages")
def notifications(limit: int = 50, actor: str = "", role: Role = "employee"):
    def recent(db):
        identity = actor.strip().casefold()
        events = collabs.notifications(db, actor, role) if identity else []
        rows = db.query(Notification).order_by(Notification.id.desc()).all()
        for row in rows:
            idea = db.get(Idea, row.idea_id) if row.idea_id else None
            admin_notice = bool(identity and role == "committee" and row.channel == "Admin")
            is_participant = bool(idea and identity and identity in {
                (idea.submitter or "").strip().casefold(),
                (idea.owner or "").strip().casefold(),
                *(person.strip().casefold() for person in (idea.contributors or [])),
            })
            if admin_notice or (row.channel != "Admin" and is_participant):
                events.append({
                    "idea_id": row.idea_id,
                    "message": row.message,
                    "at": row.created_at,
                })

        unique = {}
        for event in events:
            at = event["at"]
            stamp = at.timestamp() if hasattr(at, "timestamp") else str(at)
            key = (event.get("idea_id"), event.get("collab_id"), event.get("message"), stamp)
            unique[key] = event
        return sorted(
            unique.values(),
            key=lambda event: event["at"].timestamp() if hasattr(event["at"], "timestamp") else 0,
            reverse=True,
        )[:max(1, min(limit, 100))]
    return call(recent)


@router.get("/playbooks", summary="The playbook behind each AI function")
def playbooks():
    return [{"name": p.name, "description": p.description, "allowed_tools": p.allowed_tools or [],
             **{k: v for k, v in (p.metadata or {}).items()}} for p in PLAYBOOKS.get_all_skills()]


@router.get("/playbooks/{name}")
def playbook(name: str):
    p = PLAYBOOKS.get_skill(name)
    if not p:
        raise HTTPException(404, f"no playbook {name}")
    return {"name": p.name, "metadata": p.metadata, "allowed_tools": p.allowed_tools, "instructions": p.instructions}


class MailIn(BaseModel):
    to: str
    subject: str
    body: str
    html: str | None = None
    action_label: str | None = None
    action_url: str | None = None


@router.post("/email/send", summary="Send an SMTP email")
def send_mail(body: MailIn):
    try:
        app_url = os.getenv("IDEALOOP_APP_URL", "http://localhost:5173").rstrip("/")
        html = body.html or build_branded_email_html(
            body.subject,
            body.body,
            app_url,
            body.action_label,
            body.action_url,
        )
        sent = send_email(body.to, body.subject, body.body, html)
        if not sent:
            return {"sent": False, "reason": "SMTP is not configured"}
        return {"sent": True}
    except Exception as exc:
        raise HTTPException(502, f"Email service error: {exc}") from exc


class ChatIn(BaseModel):
    message: str
    actor: str = "anonymous"
    role: Role = "employee"


@router.post("/chat", summary="Chat with the IdeaLoop AI copilot")
def chat(body: ChatIn):
    try:
        if body.role == "committee":
            message = (
                "You are answering an Admin. Personalize the response around review decisions: "
                "approve, reject, request revision, or review AI versus final score. "
                f"Admin account: {body.actor}. Question: {body.message}"
            )
        else:
            message = f"You are answering an employee. Question: {body.message}"
        return s.chat_with_copilot(message)
    except s.WorkflowError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(502, f"AI service error: {e}")