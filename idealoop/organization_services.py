"""Organization account and project operations backed by the database."""

from uuid import uuid4

from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from .db import Idea, IdeaUsage, Project, User, allocate_user_id
from .security import hash_password, verify_password
from .services import WorkflowError

USAGE_STATUSES = ("Approved", "In Progress", "Delivered")


def _require_admin(db, actor, role):
    if role != "committee":
        raise PermissionError("Only Admin can manage organization accounts and projects.")
    admin = db.get_user_by_email(actor.strip())
    if not admin or admin.role != "committee":
        raise PermissionError("The Admin account could not be verified.")
    return admin


def _user_view(user):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "department": user.department,
        "role": "Admin" if user.role == "committee" else "User",
        "is_bootstrap": user.is_bootstrap,
        "created_at": user.created_at,
    }


def _project_view(project):
    return {"id": project.id, "name": project.name, "created_at": project.created_at}


def authenticate_user(db, email, password):
    normalized_email = email.strip().casefold()
    user = db.get_user_by_email(normalized_email)
    if not user or not verify_password(password, user.password_hash):
        return None
    return _user_view(user)


def active_account(db, user_id, email, role):
    user = db.get(User, user_id)
    if not user or user.email.casefold() != email.strip().casefold() or user.role != role:
        return None
    return _user_view(user)


def list_users(db, actor, role):
    _require_admin(db, actor, role)
    return [_user_view(user) for user in db.list_users()]


def create_user(db, actor, role, name, email, department, password):
    _require_admin(db, actor, role)
    normalized_email = email.strip().casefold()
    if db.get_user_by_email(normalized_email):
        raise WorkflowError("An account with that email already exists.")
    if normalized_email == actor.strip().casefold():
        raise WorkflowError("The Admin account cannot be recreated as an employee.")
    user = User(
        id=allocate_user_id(db, "USER"),
        name=name.strip(),
        email=normalized_email,
        department=department.strip(),
        password_hash=hash_password(password),
        role="employee",
        is_bootstrap=False,
    )
    db.add(user)
    db.flush()
    return _user_view(user)


def update_user(db, user_id, actor, role, name, department):
    _require_admin(db, actor, role)
    user = db.get(User, user_id)
    if not user:
        raise LookupError("User not found.")
    if user.is_bootstrap:
        raise PermissionError("The environment-configured Admin account cannot be edited here.")
    user.name = name.strip()
    user.department = department.strip()
    db.flush()
    return _user_view(user)


def delete_user(db, user_id, actor, role):
    _require_admin(db, actor, role)
    user = db.get(User, user_id)
    if not user:
        raise LookupError("User not found.")
    if user.is_bootstrap:
        raise PermissionError("The environment-configured Admin account cannot be deleted here.")
    db.delete(user)
    return {"deleted": user_id}


def list_projects(db, actor, role):
    _require_admin(db, actor, role)
    return [_project_view(project) for project in db.list_projects()]


def _idea_usage_view(idea, project_ids, organization):
    return {
        "id": idea.id,
        "title": idea.title,
        "status": idea.status,
        "project_ids": project_ids,
        "organization": organization,
    }


def list_idea_usage(db, actor, role):
    _require_admin(db, actor, role)
    project_ids = {project.id for project in db.list_projects()}
    records = (
        db.query(Idea, IdeaUsage)
        .outerjoin(IdeaUsage, IdeaUsage.idea_id == Idea.id)
        .filter(Idea.status.in_(USAGE_STATUSES))
        .order_by(Idea.created_at.desc(), Idea.id)
    )
    return [
        _idea_usage_view(idea, [key for key in usage.project_ids if key in project_ids], usage.organization)
        if usage else _idea_usage_view(idea, [], "")
        for idea, usage in records
    ]


def update_idea_usage(db, idea_id, actor, role, project_ids, organization):
    _require_admin(db, actor, role)
    idea = db.get(Idea, idea_id)
    if not idea:
        raise LookupError("Idea not found.")
    if idea.status not in USAGE_STATUSES:
        raise WorkflowError("Usage can only be recorded for approved ideas.")
    available = {project.id for project in db.list_projects()}
    if not available.issuperset(project_ids):
        raise WorkflowError("A selected project is no longer available. Refresh the page and try again.")
    values = {"project_ids": list(dict.fromkeys(project_ids)), "organization": organization.strip()}
    _save_idea_usage(db, idea_id, values)
    return _idea_usage_view(idea, **values)


def _save_idea_usage(db, idea_id, values):
    insert = {"sqlite": sqlite_insert, "postgresql": postgres_insert}[db.get_bind().dialect.name]
    statement = insert(IdeaUsage).values(idea_id=idea_id, **values)
    db.execute(statement.on_conflict_do_update(index_elements=[IdeaUsage.idea_id], set_=values))


def add_project_ideas(db, project_id, actor, role, idea_ids):
    _require_admin(db, actor, role)
    if not db.get(Project, project_id):
        raise LookupError("Project not found.")
    ideas = (
        db.query(Idea).filter(Idea.id.in_(idea_ids), Idea.status.in_(USAGE_STATUSES))
        .order_by(Idea.id).with_for_update().all()
    )
    if len(ideas) != len(set(idea_ids)):
        raise WorkflowError("One or more selected ideas are no longer approved. Refresh and try again.")
    updated = []
    for idea in ideas:
        usage = db.get(IdeaUsage, idea.id)
        values = {
            "project_ids": list(dict.fromkeys([*(usage.project_ids if usage else []), project_id])),
            "organization": usage.organization if usage else "",
        }
        _save_idea_usage(db, idea.id, values)
        updated.append(_idea_usage_view(idea, **values))
    return updated


def create_project(db, actor, role, name):
    _require_admin(db, actor, role)
    normalized_name = name.strip()
    if not normalized_name:
        raise WorkflowError("Project name cannot be blank.")
    if db.get_project_by_name(normalized_name):
        raise WorkflowError("A project with that name already exists.")
    project = Project(id=str(uuid4()), name=normalized_name)
    db.add(project)
    db.flush()
    return _project_view(project)


def update_project(db, project_id, actor, role, name):
    _require_admin(db, actor, role)
    project = db.get(Project, project_id)
    if not project:
        raise LookupError("Project not found.")
    normalized_name = name.strip()
    if not normalized_name:
        raise WorkflowError("Project name cannot be blank.")
    existing = db.get_project_by_name(normalized_name)
    if existing and existing.id != project.id:
        raise WorkflowError("A project with that name already exists.")
    project.name = normalized_name
    db.flush()
    return _project_view(project)


def delete_project(db, project_id, actor, role):
    _require_admin(db, actor, role)
    project = db.get(Project, project_id)
    if not project:
        raise LookupError("Project not found.")
    db.delete(project)
    return {"deleted": project_id}
