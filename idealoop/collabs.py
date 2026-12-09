"""Pending collaboration drafts and consent workflow."""
from sqlalchemy import update

from . import services as s
from .db import Collaboration, Idea

DRAFT_FIELDS = ("title", "description", "expected_impact")


def identity(actor):
    return actor.strip().casefold()


def view(row):
    return {key: getattr(row, key) for key in (
        "id", "target_id", "requester", "recipient", "source", "ai_draft", "custom_draft",
        "requester_choice", "recipient_choice", "status", "revision", "idea_id", "created_at",
    )}


def list_collabs(db, actor):
    actor = identity(actor)
    return [view(row) for row in db.query(Collaboration).filter(
        (Collaboration.requester == actor) | (Collaboration.recipient == actor)
    ).order_by(Collaboration.id.desc())]


def invite(db, target_id, actor, source):
    target = s._get(db, target_id)
    requester, recipient = identity(actor), identity(target.submitter or "")
    if not requester or requester == "anonymous" or not recipient or requester == recipient:
        raise s.WorkflowError("Choose a pending idea from another submitter.")
    if target.status not in s.PENDING_COLLABORATION_STATUSES:
        raise s.WorkflowError("This idea is no longer pending.")
    existing = db.query(Collaboration).filter_by(target_id=target_id, requester=requester, status="pending").first()
    if existing:
        return view(existing)
    if target_id not in {match["id"] for match in s.check_duplicates(db, source, actor)["matches"]}:
        raise s.WorkflowError("Submit the idea again to check for current collaboration matches.")
    result, _ = s.run_playbook("combine-ideas", {
        "first": {key: source.get(key) for key in DRAFT_FIELDS},
        "second": {key: getattr(target, key) for key in DRAFT_FIELDS},
    })
    row = Collaboration(target_id=target_id, requester=requester, recipient=recipient, source=source,
                        ai_draft=result.model_dump(), status="pending")
    db.add(row)
    db.flush()
    return view(row)


def respond(db, collab_id, actor, revision, action, draft):
    row = db.get(Collaboration, collab_id)
    if not row:
        raise LookupError("Collaboration not found.")
    actor = identity(actor)
    if actor not in {row.requester, row.recipient}:
        raise PermissionError("Only the two participants can respond.")
    if row.status != "pending" or row.revision != revision:
        raise s.WorkflowError("This collaboration changed. Refresh to review the latest draft.")
    role = "requester" if actor == row.requester else "recipient"
    choice_field = f"{role}_choice"
    changes = {}
    approved = action == "approve"
    if action == "suggest":
        if not draft or any(not draft.get(key, "").strip() for key in DRAFT_FIELDS):
            raise s.WorkflowError("Enter a title, description and expected impact for your combined draft.")
        changes = {"custom_draft": {key: draft[key].strip() for key in DRAFT_FIELDS}, "requester_choice": None, "recipient_choice": None}
    elif action in {"ai", "custom"}:
        if action == "custom" and not row.custom_draft:
            raise s.WorkflowError("Add a custom combined draft first.")
        changes[choice_field] = action
    elif action == "decline":
        changes["status"] = "declined"
    elif approved:
        if role != "recipient":
            raise PermissionError("Only the invited user can approve sending the idea to Admin.")
        if not row.recipient_choice or row.recipient_choice != row.requester_choice:
            raise s.WorkflowError("Both participants must select the same draft before approval.")
        target = s._get(db, row.target_id)
        if target.status not in s.PENDING_COLLABORATION_STATUSES or identity(target.submitter or "") != row.recipient:
            raise s.WorkflowError("The matching idea is no longer eligible for collaboration.")
        changes["status"] = "submitted"
    else:
        raise s.WorkflowError("Choose a valid collaboration action.")
    changed = db.execute(update(Collaboration).where(
        Collaboration.id == collab_id, Collaboration.revision == revision, Collaboration.status == "pending",
    ).values(**changes, revision=revision + 1)).rowcount
    if not changed:
        raise s.WorkflowError("This collaboration changed. Refresh to review it.")
    if approved:
        combined = row.ai_draft if row.recipient_choice == "ai" else row.custom_draft
        result = s.submit_idea(db, {**combined, "department": row.source.get("department")},
                               row.requester, run_ai=False, idea_id=f"COLLAB-{row.id:03d}")
        idea = db.get(Idea, result["idea"]["id"])
        idea.contributors = [row.requester, row.recipient]
        db.execute(update(Collaboration).where(Collaboration.id == collab_id).values(idea_id=idea.id))
        s.audit(db, idea.id, actor, "collaboration_approved", collaboration_id=collab_id)
    db.refresh(row)
    return view(row)


def notifications(db, actor):
    return [{
        "channel": "Collabs", "idea_id": row["idea_id"], "collab_id": row["id"], "at": row["created_at"],
        "message": f'{row["ai_draft"]["title"]}: ' + {
            "pending": "Review the combined draft and choose an option in Collabs.",
            "declined": "The collaboration was declined.",
            "submitted": "Both participants agreed and the combined idea was sent to Admin.",
        }[row["status"]],
    } for row in list_collabs(db, actor)]
