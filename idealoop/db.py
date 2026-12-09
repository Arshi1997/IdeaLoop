"""IdeaLoop tables. Everything a human or the AI changes leaves an AuditEvent."""
from datetime import datetime, timezone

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
    reviewer = Column(String)
    created_at = Column(DateTime(timezone=True), default=now)
    current_version = Column(Integer, default=1)  # the version number of the current accepted revision


class ImplementationProgress(Base):
    __tablename__ = "il_implementation_progress"
    __table_args__ = (
        CheckConstraint("percentage BETWEEN 0 AND 100", name="ck_implementation_percentage"),
        CheckConstraint("stage IN ('Design', 'Development', 'Testing', 'Maintenance', 'Live')",
                        name="ck_implementation_stage"),
    )
    idea_id = Column(String, ForeignKey("il_idea.id"), primary_key=True)
    stage = Column(String, nullable=False)
    percentage = Column(Integer, nullable=False)
    stage_percentages = Column(JSON)
    workflow_stage = Column(String)


class Collaboration(Base):
    __tablename__ = "il_collaboration"
    id = Column(Integer, primary_key=True)
    target_id = Column(String, nullable=False)
    requester = Column(String, nullable=False)
    recipient = Column(String, nullable=False)
    source = Column(JSON, nullable=False)
    ai_draft = Column(JSON, nullable=False)
    custom_draft = Column(JSON)
    requester_choice = Column(String)
    recipient_choice = Column(String)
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
    parent_id = Column(String)
    decided_by = Column(String)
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
    channel = Column(String)        # mock: slack | teams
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


def init_db():
    Base.metadata.create_all(engine)
    # Keep existing undecided ideas in the admin review queue.
    with engine.begin() as connection:
        columns = inspect(connection).get_columns(ImplementationProgress.__tablename__)
        if not any(column["name"] == "stage_percentages" for column in columns):
            connection.exec_driver_sql("ALTER TABLE il_implementation_progress ADD COLUMN stage_percentages JSON")
        if not any(column["name"] == "workflow_stage" for column in columns):
            connection.exec_driver_sql("ALTER TABLE il_implementation_progress ADD COLUMN workflow_stage VARCHAR(30)")
        connection.execute(Idea.__table__.update().where(Idea.status == "Parked").values(status="Under Review"))
        connection.execute(Evaluation.__table__.update().where(
            Evaluation.recommendation == "park"
        ).values(recommendation="reject"))
        reconcile_collaborated_ideas(connection)
