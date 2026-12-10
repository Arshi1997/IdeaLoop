"""Application controllers: translate validated requests into service operations."""

import os

from fastapi import HTTPException

from . import collabs, organization_services, services
from .mail import build_branded_email_html, send_email
from .repositories import session_scope


def _handle_error(error):
    if isinstance(error, LookupError):
        raise HTTPException(404, str(error)) from error
    if isinstance(error, PermissionError):
        raise HTTPException(403, str(error)) from error
    if isinstance(error, services.WorkflowError):
        raise HTTPException(400, str(error)) from error
    if isinstance(error, RuntimeError):
        raise HTTPException(502, f"AI service error: {error}") from error
    raise error


def _run(operation, *args, **kwargs):
    try:
        with session_scope() as repository:
            return operation(repository, *args, **kwargs)
    except (LookupError, PermissionError, services.WorkflowError, RuntimeError) as error:
        _handle_error(error)


def authenticate_user(body):
    user = _run(organization_services.authenticate_user, str(body.email), body.password)
    if not user:
        raise HTTPException(401, "The email or password is incorrect.")
    return user


def validate_account(user_id, email, role):
    user = _run(organization_services.active_account, user_id, email, role)
    if not user:
        raise HTTPException(401, "Your IdeaPool session has ended. Sign in again.")
    return user


def list_users(actor, role):
    return _run(organization_services.list_users, actor, role)


def create_user(body):
    return _run(
        organization_services.create_user,
        body.actor,
        body.role,
        body.name,
        str(body.email),
        body.department,
        body.password,
    )


def update_user(user_id, body):
    return _run(
        organization_services.update_user,
        user_id,
        body.actor,
        body.role,
        body.name,
        body.department,
    )


def delete_user(user_id, actor, role):
    return _run(organization_services.delete_user, user_id, actor, role)


def list_projects(actor, role):
    return _run(organization_services.list_projects, actor, role)


def create_project(body):
    return _run(organization_services.create_project, body.actor, body.role, body.name)


def update_project(project_id, body):
    return _run(
        organization_services.update_project,
        project_id,
        body.actor,
        body.role,
        body.name,
    )


def delete_project(project_id, actor, role):
    return _run(organization_services.delete_project, project_id, actor, role)


def suggest_form_fields(fields):
    try:
        return services.suggest_form_fields(fields)
    except Exception as error:
        raise HTTPException(
            502,
            "AI suggestions are temporarily unavailable. Try again shortly.",
        ) from error

def submit_idea(body):
    data = body.model_dump(exclude={"submitter", "run_ai", "confirm_new", "estimated_cost_inr"})
    if body.estimated_cost_inr is not None:
        data["description"] += f"\n\nEstimated Cost: INR {body.estimated_cost_inr:.2f}"
    return _run(
        services.submit_idea,
        data,
        body.submitter,
        body.run_ai,
        confirm_new=body.confirm_new,
    )


def analyse_idea(idea_id):
    return _run(services.analyse_idea, idea_id)


def ai_pending():
    return _run(services.ideas_pending_ai)


def list_ideas(status):
    return _run(services.list_ideas_summary, status)


def delete_idea(idea_id, actor, role):
    return _run(services.delete_idea, idea_id, actor, role)


def archive_idea(idea_id, actor, role, reason):
    return _run(services.archive_idea, idea_id, actor, role, reason)


def restore_idea(idea_id, actor, role):
    return _run(services.restore_idea, idea_id, actor, role)


def join_idea(idea_id, actor, note):
    return _run(services.join_existing_idea, idea_id, actor, note)


def get_idea(idea_id):
    return _run(services.idea_detail, idea_id)


def find_similar(text, submitter):
    hits = _run(services.similar_while_typing, text, submitter)
    return {
        "message": f"{len(hits)} similar idea(s) exist" if hits else "No similar ideas",
        "matches": hits,
    }


def detect_overlaps(idea_id):
    return _run(services.detect_and_save, idea_id, "ai")


def refine_idea(idea_id, body):
    return _run(services.refine_idea, idea_id, body.model_dump(exclude={"author"}), body.author)


def list_versions(idea_id):
    return _run(services.list_versions, idea_id)


def get_version(idea_id, version):
    return _run(services.get_version, idea_id, version)


def improve_idea(idea_id, actor, role):
    return _run(services.improve_and_save, idea_id, actor, role)


def accept_version(idea_id, version, actor, role):
    return _run(services.accept_version, idea_id, version, actor, role)


def reject_version(idea_id, version, actor, role, reason):
    return _run(services.reject_version, idea_id, version, actor, role, reason)


def discussion_summary(idea_id):
    return _run(services.discussion_summary, idea_id)


def override_score(idea_id, body):
    return _run(
        services.override_score,
        idea_id,
        body.criterion,
        body.score,
        body.reason,
        body.actor,
        body.role,
    )


def decide_merge(proposal_id, accept, actor, role):
    return _run(services.decide_merge, proposal_id, accept, actor, role)


def transition_idea(idea_id, body):
    return _run(services.transition, idea_id, body.to, body.actor, body.role, body.reason)


def add_comment(idea_id, body):
    return _run(services.add_comment, idea_id, body.actor, body.role, body.body, body.reply_to)


def list_collaborations(actor, role):
    return _run(collabs.list_collabs, actor, role)


def invite_collaboration(target_id, body):
    source = {**body.source.model_dump(), "department": body.department}
    return _run(collabs.invite, target_id, body.actor, source, body.additional_target_ids)


def respond_collaboration(collab_id, body):
    draft = body.draft.model_dump() if body.draft else None
    return _run(
        collabs.respond,
        collab_id,
        body.actor,
        body.revision,
        body.action,
        draft,
        body.role,
    )


def update_progress(idea_id, body):
    return _run(
        services.save_implementation_progress,
        idea_id,
        body.actor,
        body.stage,
    )


def start_execution(idea_id, body):
    return _run(services.start_execution, idea_id, body.owner, body.actor, body.role)


def complete_milestone(milestone_id, actor):
    return _run(services.complete_milestone, milestone_id, actor)


def post_status_update(idea_id, body):
    return _run(services.post_update, idea_id, body.author, body.body)


def record_impact(impact_id, body):
    return _run(services.record_impact, impact_id, body.realised, body.basis, body.actor)


def get_dashboard():
    return _run(services.dashboard)


def get_notifications(limit, actor, role):
    return _run(services.notifications, actor, role, limit)


def list_playbooks():
    return services.list_playbooks()


def get_playbook(name):
    try:
        return services.get_playbook(name)
    except LookupError as error:
        raise HTTPException(404, str(error)) from error


def send_mail(body):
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
    except Exception as error:
        raise HTTPException(502, f"Email service error: {error}") from error


def chat(message, actor, role):
    if role == "committee":
        prompt = (
            "You are answering an Admin. Personalize the response around review decisions: "
            "approve, reject, request revision, or review AI versus final score. "
            f"Admin account: {actor}. Question: {message}"
        )
    else:
        prompt = f"You are answering an employee. Question: {message}"

    try:
        return services.chat_with_copilot(prompt)
    except services.WorkflowError as error:
        raise HTTPException(400, str(error)) from error
    except Exception as error:
        raise HTTPException(502, f"AI service error: {error}") from error
