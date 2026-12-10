"""HTTP routes for the IdeaPool application."""

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel

from . import controllers, organization_services
from .implementation_guide import GuideRequest, guide_turn, idea_context
from . import services as s
from .request_schemas import (
    Actor,
    ArchiveIn,
    LoginIn,
    ChatIn,
    CollaborationInvite,
    CollaborationResponse,
    CommentIn,
    FormSuggestionsIn,
    IdeaIn,
    IdeaUsageIn,
    IdeaUsageOut,
    JoinIn,
    ImpactIn,
    ImplementationProgressIn,
    MailIn,
    OverrideIn,
    RevisionIn,
    Role,
    StartIn,
    TransitionIn,
    UpdateIn,
    ProjectOut,
    ProjectIdeasIn,
    ProjectWriteIn,
    UserCreateIn,
    UserOut,
    UserUpdateIn,
    VersionDecisionIn,
)
from .schemas import FormSuggestions

router = APIRouter(prefix="/api/idealoop", tags=["IdeaPool"])


# Routes not yet moved into controllers.py call services directly through this helper,
# with the same error mapping as the rest of the API.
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


class ArchiveIn(Actor):
    reason: str = ""


class JoinIn(BaseModel):
    actor: str
    note: str = ""              # optional: what the user would add to the existing idea


@router.post("/auth/login", response_model=UserOut, summary="Authenticate a database-backed account")
def login(body: LoginIn):
    return controllers.authenticate_user(body)


@router.get("/auth/session", response_model=UserOut)
def validate_session(user_id: str, email: str, role: Role):
    return controllers.validate_account(user_id, email, role)


@router.get("/admin/users", response_model=list[UserOut])
def users(actor: str, role: Role):
    return controllers.list_users(actor, role)


@router.post("/admin/users", response_model=UserOut)
def create_user(body: UserCreateIn):
    return controllers.create_user(body)


@router.put("/admin/users/{user_id}", response_model=UserOut)
def update_user(user_id: str, body: UserUpdateIn):
    return controllers.update_user(user_id, body)


@router.delete("/admin/users/{user_id}")
def delete_user(user_id: str, actor: str, role: Role):
    return controllers.delete_user(user_id, actor, role)


@router.get("/admin/projects", response_model=list[ProjectOut])
def projects(actor: str, role: Role):
    return controllers.list_projects(actor, role)


@router.get("/admin/idea-usage", response_model=list[IdeaUsageOut])
def idea_usage(actor: str, role: Role):
    return call(organization_services.list_idea_usage, actor, role)


@router.put("/admin/idea-usage/{idea_id}", response_model=IdeaUsageOut)
def update_idea_usage(idea_id: str, body: IdeaUsageIn):
    return call(organization_services.update_idea_usage, idea_id, body.actor, body.role,
                body.project_ids, body.organization)


@router.post("/admin/projects", response_model=ProjectOut)
def create_project(body: ProjectWriteIn):
    return controllers.create_project(body)


@router.post("/admin/projects/{project_id}/ideas", response_model=list[IdeaUsageOut])
def add_project_ideas(project_id: str, body: ProjectIdeasIn):
    return call(organization_services.add_project_ideas, project_id, body.actor, body.role, body.idea_ids)


@router.put("/admin/projects/{project_id}", response_model=ProjectOut)
def update_project(project_id: str, body: ProjectWriteIn):
    return controllers.update_project(project_id, body)


@router.delete("/admin/projects/{project_id}")
def delete_project(project_id: str, actor: str, role: Role):
    return controllers.delete_project(project_id, actor, role)


@router.post(
    "/idea-form/suggestions",
    response_model=FormSuggestions,
    summary="Generate editable values for blank idea form fields",
)
def suggest_form_fields(body: FormSuggestionsIn):
    return controllers.suggest_form_fields(body.fields)


# ---------- ideas
@router.post("/ideas", summary="Submit an idea: duplicate check first, then save + evaluate",
             description="Returns status 'possible_duplicate' with matches (nothing saved) when the idea "
                         "already exists. Resend with confirm_new=true to submit anyway, or call "
                         "/ideas/{id}/join to join the existing idea. Otherwise returns status 'submitted'.")
def submit(body: IdeaIn):
    return controllers.submit_idea(body)

@router.post("/ideas/{idea_id}/analyse", summary="Run or retry the AI analysis (overlaps + evaluation + suggested v2)")
def analyse(idea_id: str):
    return controllers.analyse_idea(idea_id)

@router.get("/ai-pending", summary="Ideas saved without an AI evaluation (AI was unavailable)")
def ai_pending():
    return controllers.ai_pending()

@router.post("/ideas/{idea_id}/join", summary="Join an existing idea as a contributor instead of submitting a duplicate")
def join(idea_id: str, body: JoinIn):
    return controllers.join_idea(idea_id, body.actor, body.note)

@router.get("/ideas")
def list_ideas(status: str = ""):
    return controllers.list_ideas(status)

@router.delete("/ideas/{idea_id}", summary="Archive an idea (nothing is deleted; it can be restored)")
def delete_idea(idea_id: str, actor: str, role: Role = "employee"):
    return controllers.delete_idea(idea_id, actor, role)


@router.post("/ideas/{idea_id}/archive", summary="Archive an idea with a reason; all versions and history are kept")
def archive(idea_id: str, body: ArchiveIn):
    return controllers.archive_idea(idea_id, body.actor, body.role, body.reason)


@router.post("/ideas/{idea_id}/restore", summary="Restore an archived idea to its previous status")
def restore(idea_id: str, body: Actor):
    return controllers.restore_idea(idea_id, body.actor, body.role)

@router.get("/ideas/{idea_id}", summary="Everything about one idea, including the audit trail")
def get_idea(idea_id: str):
    return controllers.get_idea(idea_id)

@router.get("/similar", summary="Live 'similar ideas exist' check while typing (no LLM)")
def similar(text: str):
    hits = call(s.similar_while_typing, text)
    return {"message": f"{len(hits)} similar idea(s) exist" if hits else "No similar ideas", "matches": hits}

# ---------- AI playbooks
@router.post("/ideas/{idea_id}/evaluate", summary="Re-run evaluate-idea + improve-idea")
def evaluate(idea_id: str):
    return call(lambda db: s.evaluation_view(s.evaluate_and_save(db, idea_id, "manual", "ai")))


@router.post("/ideas/{idea_id}/overlaps", summary="Run duplicate detection (similarity + detect-overlaps)")
def overlaps(idea_id: str):
    return controllers.detect_overlaps(idea_id)


@router.post("/ideas/{idea_id}/refine", summary="Apply a revision and rescore; returns the score change")
def refine(idea_id: str, body: RevisionIn):
    return controllers.refine_idea(idea_id, body)


@router.get("/ideas/{idea_id}/versions", summary="Accepted version history")
def versions(idea_id: str):
    return controllers.list_versions(idea_id)


@router.get("/ideas/{idea_id}/versions/{version}", summary="One version and its evaluation")
def version(idea_id: str, version: int):
    return controllers.get_version(idea_id, version)


@router.post("/ideas/{idea_id}/improve", summary="Preview an AI improvement")
def improve(idea_id: str, body: Actor):
    return controllers.improve_idea(idea_id, body.actor, body.role)


@router.post("/ideas/{idea_id}/versions/{version}/accept", summary="Accept a proposed idea version")
def accept_version(idea_id: str, version: int, body: VersionDecisionIn):
    return controllers.accept_version(idea_id, version, body.actor, body.role)


@router.post("/ideas/{idea_id}/versions/{version}/reject", summary="Reject a proposed version")
def reject_version(idea_id: str, version: int, body: VersionDecisionIn):
    return controllers.reject_version(idea_id, version, body.actor, body.role, body.reason)


@router.get("/ideas/{idea_id}/discussion-summary", summary="AI committee summary (advisory)")
def summary(idea_id: str):
    return controllers.discussion_summary(idea_id)


@router.post("/ideas/{idea_id}/override", summary="Reviewer overrides an AI score (logged)")
def override(idea_id: str, body: OverrideIn):
    return controllers.override_score(idea_id, body)


@router.post("/merges/{proposal_id}/accept")
def accept_merge(proposal_id: int, body: Actor):
    return controllers.decide_merge(proposal_id, True, body.actor, body.role)


@router.post("/merges/{proposal_id}/reject")
def reject_merge(proposal_id: int, body: Actor):
    return controllers.decide_merge(proposal_id, False, body.actor, body.role)


@router.post("/ideas/{idea_id}/transition", summary="Move status (state machine enforced)")
def move(idea_id: str, body: TransitionIn):
    return controllers.transition_idea(idea_id, body)


@router.post("/ideas/{idea_id}/comments")
def comment(idea_id: str, body: CommentIn):
    return controllers.add_comment(idea_id, body)


@router.get("/collabs")
def list_collabs(actor: str, role: Role = "employee"):
    return controllers.list_collaborations(actor, role)


@router.post("/collabs/{target_id}/invite")
def invite_collab(target_id: str, body: CollaborationInvite):
    return controllers.invite_collaboration(target_id, body)


@router.post("/collabs/{collab_id}/respond")
def respond_collab(
    collab_id: int,
    body: CollaborationResponse,
    background_tasks: BackgroundTasks,
):
    result = controllers.respond_collaboration(collab_id, body)
    if result.get("idea_id"):
        background_tasks.add_task(controllers.analyse_idea, result["idea_id"])
    return result


@router.put("/ideas/{idea_id}/progress")
def update_progress(idea_id: str, body: ImplementationProgressIn):
    return controllers.update_progress(idea_id, body)


@router.post("/ideas/{idea_id}/start", summary="Approved -> In Progress; runs plan-execution")
def start(idea_id: str, body: StartIn):
    return controllers.start_execution(idea_id, body)


@router.post("/milestones/{milestone_id}/complete")
def milestone_done(milestone_id: int, body: Actor):
    return controllers.complete_milestone(milestone_id, body.actor)


@router.post("/ideas/{idea_id}/updates")
def status_update(idea_id: str, body: UpdateIn):
    return controllers.post_status_update(idea_id, body)


@router.post("/impact/{impact_id}", summary="Record realised impact, tagged estimated or measured")
def impact(impact_id: int, body: ImpactIn):
    return controllers.record_impact(impact_id, body)


@router.get("/dashboard")
def get_dashboard():
    return controllers.get_dashboard()


@router.get("/notifications", summary="List notifications for the current actor")
def notifications(limit: int = 50, actor: str = "", role: Role = "employee"):
    return controllers.get_notifications(limit, actor, role)


@router.get("/playbooks", summary="The playbook behind each AI function")
def playbooks():
    return controllers.list_playbooks()


@router.get("/playbooks/{name}")
def playbook(name: str):
    return controllers.get_playbook(name)


@router.post("/email/send", summary="Send an SMTP email")
def send_mail(body: MailIn):
    return controllers.send_mail(body)


@router.post("/chat", summary="Chat with the IdeaPool AI copilot")
def chat(body: ChatIn):
    return controllers.chat(body.message, body.actor, body.role)


@router.post("/ideas/{idea_id}/implementation-guide")
def implementation_guide(idea_id: str, body: GuideRequest):
    context = call(idea_context, idea_id, body)
    try:
        return guide_turn(context, body)
    except Exception as error:
        raise HTTPException(502, "The implementation guide service is unavailable. Please try again.") from error
