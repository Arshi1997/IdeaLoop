"""IdeaPool tables. Everything a human or the AI changes leaves an AuditEvent."""
from datetime import datetime, timezone
import json
import os

from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy import JSON, Boolean, CheckConstraint, Column, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint, create_engine, func, inspect, select

from .config import DB_URL

#engine = create_engine(DB_URL, connect_args={"check_same_thread": False} if DB_URL.startswith("sqlite") else {})
engine = create_engine(DB_URL, connect_args={"check_same_thread": False, "timeout": 30} if DB_URL.startswith("sqlite") else {},)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
Base = declarative_base()


def now():
    return datetime.now(timezone.utc)


class Idea(Base):
    __tablename__ = "il_idea"
    id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    department = Column(String)
    description = Column(Text, nullable=False)
    expected_impact = Column(Text)
    submitter = Column(String)
    status = Column(String, default="Submitted", index=True)
    is_initiative = Column(Boolean, default=False)          # parent created by a merge
    parent_id = Column(String, ForeignKey("il_idea.id"))     # set on children of a merge
    contributors = Column(JSON, default=list)                # everyone credited (merges keep all)
    owner = Column(String)
    created_at = Column(DateTime(timezone=True), default=now)
    current_version = Column(Integer, default=1)  # the version number of the current accepted revision


class User(Base):
    __tablename__ = "il_user"
    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, nullable=False, unique=True, index=True)
    department = Column(String, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="employee")
    is_bootstrap = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=now)


class UserIdSequence(Base):
    __tablename__ = "il_user_id_sequence"
    prefix = Column(String, primary_key=True)
    last_number = Column(Integer, nullable=False)


def allocate_user_id(connection, prefix):
    table = UserIdSequence.__table__
    dialect = connection.dialect.name if hasattr(connection, "dialect") else connection.get_bind().dialect.name
    insert = {"sqlite": sqlite_insert, "postgresql": postgres_insert}[dialect]
    increment = insert(table).values(prefix=prefix, last_number=1).on_conflict_do_update(
        index_elements=[table.c.prefix],
        set_={"last_number": table.c.last_number + 1},
    ).returning(table.c.last_number)
    while True:
        number = connection.execute(increment).scalar_one()
        reference = f"{prefix}-{number:03d}"
        if connection.execute(select(User.id).where(User.id == reference)).scalar_one_or_none() is None:
            return reference


class Project(Base):
    __tablename__ = "il_project"
    id = Column(String, primary_key=True)
    name = Column(String, nullable=False, unique=True, index=True)
    created_at = Column(DateTime(timezone=True), default=now)


class IdeaUsage(Base):
    __tablename__ = "il_idea_usage"
    idea_id = Column(String, ForeignKey("il_idea.id", ondelete="CASCADE"), primary_key=True)
    project_ids = Column(JSON, nullable=False)
    organization = Column(String(100), nullable=False)


class ImplementationProgress(Base):
    __tablename__ = "il_implementation_progress"
    __table_args__ = (
        CheckConstraint("stage IN ('Design', 'Development', 'Testing', 'Maintenance', 'Live')",
                        name="ck_implementation_stage"),
    )
    idea_id = Column(String, ForeignKey("il_idea.id"), primary_key=True)
    stage = Column(String, nullable=False)


class Collaboration(Base):
    __tablename__ = "il_collaboration"
    id = Column(Integer, primary_key=True)
    target_id = Column(String, nullable=False)
    requester = Column(String, nullable=False)
    recipient = Column(String, nullable=False)
    source = Column(JSON, nullable=False)
    ai_draft = Column(JSON, nullable=False)
    custom_draft = Column(JSON)
    status = Column(String, nullable=False, default="pending")
    revision = Column(Integer, nullable=False, default=0)
    idea_id = Column(String)
    created_at = Column(DateTime(timezone=True), default=now)


class Evaluation(Base):
    __tablename__ = "il_evaluation"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, ForeignKey("il_idea.id"), index=True)
    version = Column(Integer)
    trigger = Column(String)                 # submitted | refined | manual
    idea_snapshot = Column(JSON)             # the text that was scored
    scores = Column(JSON)                    # AI scores as returned by the playbook
    effective_scores = Column(JSON)          # after human overrides
    overall = Column(Float)                  # weighted, from effective scores
    recommendation = Column(String)
    risk_flags = Column(JSON)
    suggestions = Column(JSON)
    playbook_version = Column(String)
    created_at = Column(DateTime(timezone=True), default=now)
    idea_version = Column(Integer)  # the version of the idea that was evaluated (0 for the original submission, 1+ for revisions)

class IdeaVersion(Base):
    __tablename__ = "il_idea_version"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, ForeignKey("il_idea.id"), index=True)
    version = Column(Integer)
    based_on = Column(Integer)  # the version this one was based on
    title = Column(String)
    description = Column(Text)
    expected_impact = Column(Text)
    change_summary = Column(Text)
    changes = Column(JSON)        # record of what changed in this version
    created_by = Column(String)   # who created it
    created_at = Column(DateTime(timezone=True), default=now)
    status = Column(String, default="pending")   # pending | accepted | rejected
    source = Column(String, default="employee")  # employee | ai | reviewer
    __table_args__ = (UniqueConstraint("idea_id", "version", name="uq_idea_version"),)

class ScoreOverride(Base):
    __tablename__ = "il_score_override"
    id = Column(Integer, primary_key=True)
    evaluation_id = Column(Integer, ForeignKey("il_evaluation.id"))
    criterion = Column(String)
    old_score = Column(Integer)
    new_score = Column(Integer)
    reason = Column(Text)
    reviewer = Column(String)
    created_at = Column(DateTime(timezone=True), default=now)


class IdeaLink(Base):
    __tablename__ = "il_link"
    id = Column(Integer, primary_key=True)
    idea_a = Column(String, ForeignKey("il_idea.id"), index=True)
    idea_b = Column(String, ForeignKey("il_idea.id"), index=True)
    relation = Column(String)
    explanation = Column(Text)
    source = Column(String, default="ai")    # ai | reviewer


class MergeProposal(Base):
    __tablename__ = "il_merge_proposal"
    id = Column(Integer, primary_key=True)
    child_ids = Column(JSON)
    parent_title = Column(String)
    parent_summary = Column(Text)
    why = Column(Text)
    status = Column(String, default="proposed")   # proposed | accepted | rejected 
    created_at = Column(DateTime(timezone=True), default=now)


class Comment(Base):
    __tablename__ = "il_comment"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, ForeignKey("il_idea.id"), index=True)
    parent_comment_id = Column(Integer, ForeignKey("il_comment.id"))
    author = Column(String)
    role = Column(String)
    body = Column(Text)
    created_at = Column(DateTime(timezone=True), default=now)


class Milestone(Base):
    __tablename__ = "il_milestone"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, ForeignKey("il_idea.id"), index=True)
    title = Column(String)
    due_in_weeks = Column(Integer)
    done_when = Column(Text)
    done = Column(Boolean, default=False)


class StatusUpdate(Base):
    __tablename__ = "il_status_update"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, ForeignKey("il_idea.id"), index=True)
    author = Column(String)
    body = Column(Text)
    created_at = Column(DateTime(timezone=True), default=now)


class ImpactMetric(Base):
    __tablename__ = "il_impact"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, ForeignKey("il_idea.id"), index=True)
    metric = Column(String)
    planned = Column(Float)
    realised = Column(Float)
    basis = Column(String, default="estimated")   # estimated | measured
    baseline = Column(Text)
    measurement = Column(Text)


class AuditEvent(Base):
    __tablename__ = "il_audit"
    id = Column(Integer, primary_key=True)
    idea_id = Column(String, index=True)
    actor = Column(String)
    action = Column(String)
    detail = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=now)


class Notification(Base):
    __tablename__ = "il_notification"
    id = Column(Integer, primary_key=True)
    channel = Column(String)
    message = Column(Text)
    idea_id = Column(String)
    created_at = Column(DateTime(timezone=True), default=now)


def reconcile_collaborated_ideas(connection):
    """Repair source status for collaborations finalized before source updates were introduced."""
    rows = connection.execute(
        select(Collaboration.id, Collaboration.idea_id, Collaboration.source,
               Collaboration.target_id, Collaboration.recipient)
        .join(Idea, Collaboration.idea_id == Idea.id)
        .where(Collaboration.status.in_(("approved", "submitted")),
               Idea.status.in_(("Approved", "In Progress", "Delivered")))
        .order_by(Collaboration.id)
    ).all()
    for row in rows:
        targets = row.source.get("_target_owners", {row.target_id: row.recipient})
        for target_id, owner in targets.items():
            if target_id == row.idea_id or not owner:
                continue
            result = connection.execute(Idea.__table__.update().where(
                Idea.id == target_id,
                Idea.status.in_(("Submitted", "Under Review")),
                func.lower(func.trim(Idea.submitter)) == owner.strip().lower(),
                (Idea.parent_id.is_(None) | (Idea.parent_id == row.idea_id)),
            ).values(status="Collabed", parent_id=row.idea_id))
            if result.rowcount:
                connection.execute(AuditEvent.__table__.insert().values(
                    idea_id=target_id, actor="system", action="collaboration_source_reconciled",
                    detail={"collaboration_id": row.id, "parent_id": row.idea_id},
                ))


def remove_unused_columns(connection):
    unused_columns = {
        "il_idea": ("reviewer",),
        "il_collaboration": ("requester_choice", "recipient_choice"),
        "il_merge_proposal": ("parent_id", "decided_by"),
    }
    inspector = inspect(connection)
    for table, columns in unused_columns.items():
        existing = {column["name"] for column in inspector.get_columns(table)}
        for column in columns:
            if column not in existing:
                continue
            quoted_table = f'"{table}"'
            quoted_column = f'"{column}"'
            populated = connection.exec_driver_sql(
                f"SELECT COUNT(*) FROM {quoted_table} WHERE {quoted_column} IS NOT NULL"
            ).scalar_one()
            if populated:
                raise RuntimeError(
                    f"Refusing to drop {table}.{column}: it contains {populated} non-null values."
                )
            connection.exec_driver_sql(
                f"ALTER TABLE {quoted_table} DROP COLUMN {quoted_column}"
            )
            inspector = inspect(connection)


def migrate_implementation_progress(connection):
    table = ImplementationProgress.__tablename__
    existing = {column["name"] for column in inspect(connection).get_columns(table)}
    legacy_columns = {"percentage", "stage_percentages", "workflow_stage"} & existing
    if not legacy_columns:
        return

    fields = ["idea_id", "stage"]
    fields.extend(column for column in ("percentage", "stage_percentages", "workflow_stage") if column in existing)
    rows = connection.exec_driver_sql(
        f"SELECT {', '.join(fields)} FROM {table}"
    ).mappings().all()
    for row in rows:
        percentage = row.get("percentage")
        stage_percentages = row.get("stage_percentages")
        if isinstance(stage_percentages, str):
            stage_percentages = json.loads(stage_percentages)
        if percentage not in (None, 0) or stage_percentages:
            connection.execute(AuditEvent.__table__.insert().values(
                idea_id=row["idea_id"],
                actor="system",
                action="legacy_progress_percentages_archived",
                detail={
                    "percentage": percentage,
                    "stage_percentages": stage_percentages,
                },
            ))

    if connection.dialect.name == "sqlite":
        connection.exec_driver_sql(
            "CREATE TABLE il_implementation_progress_new ("
            "idea_id VARCHAR NOT NULL PRIMARY KEY, "
            "stage VARCHAR NOT NULL, "
            "CONSTRAINT ck_implementation_stage CHECK "
            "(stage IN ('Design', 'Development', 'Testing', 'Maintenance', 'Live')), "
            "FOREIGN KEY(idea_id) REFERENCES il_idea (id))"
        )
        for row in rows:
            stage = row.get("workflow_stage") or row["stage"]
            connection.exec_driver_sql(
                "INSERT INTO il_implementation_progress_new (idea_id, stage) VALUES (?, ?)",
                (row["idea_id"], stage),
            )
        connection.exec_driver_sql(f"DROP TABLE {table}")
        connection.exec_driver_sql(
            f"ALTER TABLE il_implementation_progress_new RENAME TO {table}"
        )
        return

    for row in rows:
        stage = row.get("workflow_stage") or row["stage"]
        connection.execute(
            ImplementationProgress.__table__.update()
            .where(ImplementationProgress.idea_id == row["idea_id"])
            .values(stage=stage)
        )
    if connection.dialect.name == "postgresql":
        connection.exec_driver_sql(
            f"ALTER TABLE {table} DROP CONSTRAINT IF EXISTS ck_implementation_percentage"
        )
    for column in legacy_columns:
        connection.exec_driver_sql(f"ALTER TABLE {table} DROP COLUMN {column}")


def provision_bootstrap_admin(connection):
    from .security import hash_password, verify_password

    email = os.getenv("IDEALOOP_ADMIN_EMAIL", "").strip().casefold()
    password = os.getenv("IDEALOOP_ADMIN_PASSWORD", "")
    if not email and not password:
        return
    if not email or not password:
        raise RuntimeError("Set both IDEALOOP_ADMIN_EMAIL and IDEALOOP_ADMIN_PASSWORD.")

    current = connection.execute(
        select(User.id, User.password_hash, User.is_bootstrap).where(func.lower(User.email) == email)
    ).mappings().one_or_none()
    if current and not current["is_bootstrap"]:
        raise RuntimeError("IDEALOOP_ADMIN_EMAIL is already assigned to a non-Admin account.")

    password_hash = (
        current["password_hash"]
        if current and verify_password(password, current["password_hash"])
        else hash_password(password)
    )
    values = {
        "name": os.getenv("IDEALOOP_ADMIN_NAME", "").strip() or email.split("@", 1)[0] or email,
        "email": email,
        "department": os.getenv("IDEALOOP_ADMIN_DEPARTMENT", "").strip(),
        "password_hash": password_hash,
        "role": "committee",
        "is_bootstrap": True,
    }
    if current:
        connection.execute(User.__table__.update().where(User.id == current["id"]).values(**values))
    else:
        connection.execute(User.__table__.insert().values(id=allocate_user_id(connection, "ADMIN"), **values))


def init_db():
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        remove_unused_columns(connection)
        migrate_implementation_progress(connection)
        # Keep existing undecided ideas in the admin review queue.
        connection.execute(Idea.__table__.update().where(Idea.status == "Parked").values(status="Under Review"))
        connection.execute(Evaluation.__table__.update().where(
            Evaluation.recommendation == "park"
        ).values(recommendation="reject"))
        reconcile_collaborated_ideas(connection)
        provision_bootstrap_admin(connection)
