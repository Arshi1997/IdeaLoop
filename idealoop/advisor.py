"""Implementation advisor (add-on). After an idea is approved, the AI first asks where and how it will
be implemented, then produces an implementation guide: resources, steps, tech stack and starter code
for technical ideas, or a process plan for non-technical ones.

Self-contained: its own table, schemas and playbooks. Nothing in services.py, db.py, schemas.py or
api.py is changed. To switch the feature off, remove its router line from main.py.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Literal

from pydantic import BaseModel, Field
from sqlalchemy import JSON, Column, DateTime, Integer, String

from .agent import run_playbook
from .db import Base, Idea, Milestone, engine
from .schemas import SCHEMAS
from . import services as s

ADVISOR_STATUSES = {"Approved", "In Progress"}        # the advisor is for ideas that will be built


# ---------------------------------------------------------------- AI output schemas
class AdvisorQuestion(BaseModel):
    id: str = Field(description="Short id such as q1")
    question: str = Field(max_length=300)
    why: str = Field(max_length=300, description="Why the answer changes the plan")
    options: List[str] = Field(default_factory=list, description="Suggested answers; empty for free text")


class AdvisorQuestions(BaseModel):
    idea_type: Literal["technical", "process"]
    questions: List[AdvisorQuestion] = Field(min_length=3, max_length=5)


class Resource(BaseModel):
    role: str
    effort: str = Field(description="e.g. '1 person, 6 weeks' or '0.5 FTE'")
    note: str = ""


class Step(BaseModel):
    title: str
    weeks: int = Field(ge=1, le=52)
    deliverable: str


class StackChoice(BaseModel):
    layer: str = Field(description="e.g. backend, chat integration, database, CI/CD")
    choice: str
    why: str


class CodeFile(BaseModel):
    filename: str
    language: str
    content: str = Field(max_length=8000)


class RiskItem(BaseModel):
    risk: str
    mitigation: str


class ImplementationGuide(BaseModel):
    idea_type: Literal["technical", "process"]
    summary: str = Field(max_length=800)
    resources: List[Resource]
    tools: List[str] = Field(default_factory=list)
    budget_estimate: str = Field(description="A range, always labelled as an estimate")
    steps: List[Step] = Field(min_length=2, max_length=10)
    tech_stack: List[StackChoice] = Field(default_factory=list)
    starter_code: List[CodeFile] = Field(default_factory=list, max_length=3)
    risks: List[RiskItem] = Field(default_factory=list)
    open_questions: List[str] = Field(default_factory=list)


# Register with the shared playbook runner (adds to the dict at import time; schemas.py is not edited).
SCHEMAS.setdefault("AdvisorQuestions", AdvisorQuestions)
SCHEMAS.setdefault("ImplementationGuide", ImplementationGuide)


# ---------------------------------------------------------------- storage (own table)
def _now():
    return datetime.now(timezone.utc)


class AdvisorSession(Base):
    """One advisor run for one idea: questions, then answers and the guide. Every run is kept."""
    __tablename__ = "il_advisor_session"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, index=True)
    idea_version = Column(Integer)
    status = Column(String, default="questions")          # questions | planned | accepted
    idea_type = Column(String)
    questions = Column(JSON)
    answers = Column(JSON)
    guide = Column(JSON)
    playbook_versions = Column(JSON)
    created_by = Column(String)
    accepted_by = Column(String)
    created_at = Column(DateTime(timezone=True), default=_now)


Base.metadata.create_all(engine, tables=[AdvisorSession.__table__])   # creates only this new table


# ---------------------------------------------------------------- logic
def _check_access(idea: Idea, actor: str, role: str) -> None:
    people = {(idea.submitter or "").strip().casefold(), (idea.owner or "").strip().casefold(),
              *((c or "").strip().casefold() for c in (idea.contributors or []))}
    if role != "committee" and actor.strip().casefold() not in people:
        raise PermissionError("Only the idea's owner, author, contributors or an admin can use the advisor.")
    if idea.status not in ADVISOR_STATUSES:
        raise s.WorkflowError(f"The implementation advisor is for approved ideas (now {idea.status}).")


def _context(db, idea: Idea) -> dict:
    ev = s.latest_evaluation(db, idea.id)
    return {"idea": s._payload(idea),
            "evaluation": ({"overall": ev.overall, "recommendation": ev.recommendation,
                            "risk_flags": ev.risk_flags} if ev else None)}


def _view(row: AdvisorSession) -> dict:
    return {"session_id": row.id, "idea_id": row.idea_id, "idea_version": row.idea_version,
            "status": row.status, "idea_type": row.idea_type, "questions": row.questions or [],
            "answers": row.answers or {}, "guide": row.guide, "playbook_versions": row.playbook_versions or {},
            "created_by": row.created_by, "accepted_by": row.accepted_by, "created_at": row.created_at}


def ask_questions(db, idea_id: str, actor: str, role: str) -> dict:
    """Step 1: the AI asks 3-5 questions about where and how the idea will be implemented."""
    idea = s._get(db, idea_id)
    _check_access(idea, actor, role)
    out, ver = run_playbook("advisor-questions", _context(db, idea))
    row = AdvisorSession(idea_id=idea_id, idea_version=idea.current_version or 1, status="questions",
                         idea_type=out.idea_type, questions=[q.model_dump() for q in out.questions],
                         playbook_versions={"advisor-questions": ver}, created_by=actor)
    db.add(row)
    db.flush()
    s.audit(db, idea_id, actor, "advisor_questions", session_id=row.id, count=len(out.questions),
            playbook_version=ver)
    return _view(row)


def make_plan(db, idea_id: str, session_id: int, answers: dict, actor: str, role: str) -> dict:
    """Step 2: with the answers, the AI writes the implementation guide."""
    idea = s._get(db, idea_id)
    _check_access(idea, actor, role)
    row = db.get(AdvisorSession, session_id)
    if not row or row.idea_id != idea_id:
        raise LookupError(f"No advisor session {session_id} for {idea_id}.")
    if row.status != "questions":
        raise s.WorkflowError(f"Session {session_id} already has a plan; ask new questions to start again.")
    asked = {q["id"]: q["question"] for q in row.questions or []}
    qa = [{"question": text, "answer": (str(answers.get(qid) or "").strip() or "unknown")}
          for qid, text in asked.items()]
    if all(item["answer"] == "unknown" for item in qa):
        raise s.WorkflowError("Answer at least one question so the plan fits your situation.")
    out, ver = run_playbook("implementation-advisor", {**_context(db, idea), "idea_type": row.idea_type,
                                                        "answers": qa})
    guide = out.model_dump()
    if guide["idea_type"] == "process":                     # no code for non-technical ideas
        guide["starter_code"], guide["tech_stack"] = [], []
    row.answers = {qid: (str(answers.get(qid) or "").strip() or "unknown") for qid in asked}
    row.guide, row.status = guide, "planned"
    row.playbook_versions = {**(row.playbook_versions or {}), "implementation-advisor": ver}
    db.flush()
    s.audit(db, idea_id, actor, "advisor_plan", session_id=row.id, steps=len(guide["steps"]),
            code_files=len(guide["starter_code"]), playbook_version=ver)
    return _view(row)


def accept_plan(db, idea_id: str, session_id: int, actor: str, role: str,
                create_milestones: bool = False) -> dict:
    """A person accepts the guide. Optionally its steps become milestones, only if the idea has none yet."""
    idea = s._get(db, idea_id)
    _check_access(idea, actor, role)
    row = db.get(AdvisorSession, session_id)
    if not row or row.idea_id != idea_id or row.status != "planned":
        raise s.WorkflowError(f"Session {session_id} has no plan waiting to be accepted.")
    created = 0
    if create_milestones:
        if db.query(Milestone).filter_by(idea_id=idea_id).count():
            raise s.WorkflowError(f"{idea_id} already has milestones; accept without create_milestones.")
        week = 0
        for step in row.guide.get("steps", []):
            week += int(step.get("weeks") or 1)
            db.add(Milestone(idea_id=idea_id, title=step["title"], due_in_weeks=week,
                             done_when=step.get("deliverable", "")))
            created += 1
    row.status, row.accepted_by = "accepted", actor
    s.audit(db, idea_id, actor, "advisor_plan_accepted", session_id=row.id, milestones_created=created)
    s.notify(db, idea_id, f"Implementation guide for {idea_id} accepted by {actor}"
                          + (f"; {created} milestones created." if created else "."))
    return {**_view(row), "milestones_created": created}


def list_sessions(db, idea_id: str) -> list[dict]:
    s._get(db, idea_id)
    rows = db.query(AdvisorSession).filter_by(idea_id=idea_id).order_by(AdvisorSession.id.desc())
    return [_view(r) for r in rows]
