"""Organization account and project operations backed by the database."""

from uuid import uuid4

from .db import Project, User, allocate_user_id
from .security import hash_password, verify_password
from .services import WorkflowError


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
