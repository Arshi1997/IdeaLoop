"""Routes for the implementation advisor (add-on). Switch on in main.py:

    from idealoop.advisor_api import router as advisor_router
    app.include_router(advisor_router)
"""
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import advisor
from . import services as s

Role = Literal["employee", "reviewer", "committee", "owner"]
router = APIRouter(prefix="/api/idealoop", tags=["Implementation advisor"])


def _call(fn, *args, **kw):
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


class AdvisorActor(BaseModel):
    actor: str
    role: Role = "employee"


class PlanIn(AdvisorActor):
    session_id: int
    answers: dict[str, str] = Field(description='Question id -> answer, e.g. {"q1": "QA team, Azure staging"}')


class AcceptIn(AdvisorActor):
    create_milestones: bool = False


@router.post("/ideas/{idea_id}/advisor/questions",
             summary="Step 1: the AI asks where and how the approved idea will be implemented")
def advisor_questions(idea_id: str, body: AdvisorActor):
    return _call(advisor.ask_questions, idea_id, body.actor, body.role)


@router.post("/ideas/{idea_id}/advisor/plan",
             summary="Step 2: answers in, implementation guide out (resources, steps, stack, starter code)")
def advisor_plan(idea_id: str, body: PlanIn):
    return _call(advisor.make_plan, idea_id, body.session_id, body.answers, body.actor, body.role)


@router.post("/ideas/{idea_id}/advisor/{session_id}/accept",
             summary="Accept the guide; optionally turn its steps into milestones")
def advisor_accept(idea_id: str, session_id: int, body: AcceptIn):
    return _call(advisor.accept_plan, idea_id, session_id, body.actor, body.role, body.create_milestones)


@router.get("/ideas/{idea_id}/advisor", summary="All advisor sessions for an idea, newest first")
def advisor_sessions(idea_id: str):
    return _call(advisor.list_sessions, idea_id)
