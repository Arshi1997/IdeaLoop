"""Persistence boundary for SQLAlchemy sessions and database operations."""

from contextlib import contextmanager

from sqlalchemy import func

from .db import Project, SessionLocal, User


class Repository:
    """Expose the session operations used by services without leaking its lifecycle."""

    def __init__(self, session):
        self._session = session

    def get(self, *args, **kwargs):
        return self._session.get(*args, **kwargs)

    def get_user_by_email(self, email):
        return self._session.query(User).filter(func.lower(User.email) == email.casefold()).one_or_none()

    def list_users(self):
        return self._session.query(User).order_by(User.is_bootstrap.desc(), User.created_at, User.email).all()

    def get_project_by_name(self, name):
        return self._session.query(Project).filter(func.lower(Project.name) == name.casefold()).one_or_none()

    def list_projects(self):
        return self._session.query(Project).order_by(func.lower(Project.name)).all()

    def query(self, *args, **kwargs):
        return self._session.query(*args, **kwargs)

    def add(self, *args, **kwargs):
        return self._session.add(*args, **kwargs)

    def delete(self, *args, **kwargs):
        return self._session.delete(*args, **kwargs)

    def execute(self, *args, **kwargs):
        return self._session.execute(*args, **kwargs)

    def flush(self, *args, **kwargs):
        return self._session.flush(*args, **kwargs)

    def commit(self):
        return self._session.commit()

    def rollback(self):
        return self._session.rollback()

    def refresh(self, *args, **kwargs):
        return self._session.refresh(*args, **kwargs)

    def merge(self, *args, **kwargs):
        return self._session.merge(*args, **kwargs)

    def get_bind(self):
        return self._session.get_bind()

    def close(self):
        self._session.close()


@contextmanager
def session_scope():
    repository = Repository(SessionLocal())
    try:
        yield repository
        repository.commit()
    except Exception:
        repository.rollback()
        raise
    finally:
        repository.close()
