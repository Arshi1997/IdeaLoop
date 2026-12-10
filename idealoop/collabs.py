"""Pending collaboration drafts and consent workflow."""
from sqlalchemy import update

from . import services as s
from .db import Collaboration, Idea
from .mail import build_branded_email_html, send_email
import os

DRAFT_FIELDS = ("title", "description", "expected_impact")


def identity(actor):
    return actor.strip().casefold()


def target_owners(row):
    return row.source.get("_target_owners", {row.target_id: row.recipient})


def view(row, db=None):
    targets = target_owners(row)
    recipients = list(dict.fromkeys(targets.values()))
    approvals = row.source.get("_approvals", [])
    if "_invitation_workflow" not in row.source:
        approvals = [row.requester, *approvals]
    declined = row.source.get("_declined_by")
    invitations = [{
        "actor": person, "role": role,
        "status": "declined" if declined == person else "accepted" if person in approvals else "awaiting_response",
    } for person, role in [(row.requester, "initiator"), *((person, "contributor") for person in recipients)]]
    invitations.append({
        "actor": None, "role": "admin",
        "status": "declined" if declined == "admin" else "accepted" if row.source.get("_admin_approved") else "awaiting_response",
    })
    source_ideas = [{"id": None, "title": row.source["title"], "author": row.requester}]
    for target_id, owner in targets.items():
        target = db.get(Idea, target_id) if db is not None else None
        source_ideas.append({"id": target_id, "title": target.title if target else target_id, "author": owner})
    return {
        "source_ideas": source_ideas,
        "id": row.id, "reference": f"COLLAB-{row.id:03d}", "target_id": row.target_id,
        "target_ids": list(targets), "requester": row.requester, "recipients": recipients,
        "invitations": invitations, "ai_draft": row.ai_draft, "custom_draft": row.custom_draft,
        "status": row.status, "revision": row.revision, "idea_id": row.idea_id, "created_at": row.created_at,
        "source": {key: value for key, value in row.source.items() if not key.startswith("_")},
    }


def list_collabs(db, actor, role="employee"):
    actor = identity(actor)
    return [view(row, db) for row in db.query(Collaboration).order_by(Collaboration.id.desc())
            if role == "committee" or actor == row.requester or actor in target_owners(row).values()]


def invite(db, target_id, actor, source, additional_ids=()):
    requester = identity(actor)
    ids = list(dict.fromkeys([target_id, *additional_ids]))
    if len(ids) > 2:
        raise s.WorkflowError("Select at most two matching ideas.")
    targets = [s._get(db, idea_id) for idea_id in ids]
    owners = {target.id: identity(target.submitter or "") for target in targets}
    if not requester or requester == "anonymous" or any(not owner or owner == requester for owner in owners.values()):
        raise s.WorkflowError("Choose pending ideas from other submitters.")
    if len(set(owners.values())) != len(owners):
        raise s.WorkflowError("Select one matching idea per invited author.")
    if any(target.status not in s.PENDING_COLLABORATION_STATUSES for target in targets):
        raise s.WorkflowError("One or more matching ideas are no longer pending.")
    existing = next((row for row in db.query(Collaboration).filter_by(requester=requester, status="pending")
                     if target_owners(row) == owners and view(row)["source"] == source), None)
    if existing:
        return view(existing, db)
    matches = s.check_duplicates(db, source, actor, for_collaboration=True)
    if not set(ids) <= {match["id"] for match in matches["matches"] + matches["related"]}:
        raise s.WorkflowError("Submit the idea again to check for current collaboration matches.")
    result, _ = s.run_playbook("combine-ideas", {
        "ideas": [{key: source.get(key) for key in DRAFT_FIELDS},
                  *[{key: getattr(target, key) for key in DRAFT_FIELDS} for target in targets]],
    })
    row = Collaboration(target_id=target_id, requester=requester, recipient=owners[target_id],
                        source={**source, "_target_owners": owners, "_invitation_workflow": True, "_approvals": [requester]}, ai_draft=result.model_dump(), status="pending")
    db.add(row)
    db.flush()
    app_url = os.getenv("IDEALOOP_APP_URL", "http://localhost:5173").rstrip("/")
    collabs_url = f"{app_url}/user/collaborations"
    for recipient in set(owners.values()):
        if "@" in recipient:
            try:
                send_email(
                    recipient,
                    f"IdeaPool collaboration request: {row.id}",
                    f"{requester} invited you to collaborate on a similar idea.\n\nAccept or decline here: {collabs_url}",
                    build_branded_email_html(
                        "You are invited to collaborate",
                        f"{requester} invited you to collaborate on a similar idea.",
                        app_url,
                        "Review invitation",
                        collabs_url,
                        "A new IdeaPool collaboration request is waiting for you.",
                    ),
                )
            except Exception as exc:
                print(f"[mail] Could not email collaboration invite to {recipient}: {exc}")
    return view(row, db)


def respond(db, collab_id, actor, revision, action, draft, role="employee"):
    row = db.get(Collaboration, collab_id)
    if not row:
        raise LookupError("Collaboration not found.")
    actor = identity(actor)
    is_admin = role == "committee"
    state = view(row, db)
    participants = {row.requester, *state["recipients"]}
    if not actor or actor == "anonymous" or (not is_admin and actor not in participants):
        raise PermissionError("Only invited participants and Admin can respond.")
    if row.status != "pending" or row.revision != revision:
        raise s.WorkflowError("This collaboration changed. Refresh to review the latest draft.")
    source = {**row.source, "_invitation_workflow": True}
    accepted = {entry["actor"] for entry in state["invitations"]
                if entry["status"] == "accepted" and entry["role"] != "admin"}
    admin_approved = bool(source.get("_admin_approved"))
    changes = {}
    originals = []
    if action == "suggest":
        if is_admin:
            raise PermissionError("Only participants can propose a combined draft.")
        if not draft or any(not draft.get(key, "").strip() for key in DRAFT_FIELDS):
            raise s.WorkflowError("Enter a title, description and expected impact for your combined draft.")
        changes["custom_draft"] = {key: draft[key].strip() for key in DRAFT_FIELDS}
        accepted, admin_approved = {actor}, False
        source.pop("_admin_actor", None)
    elif action == "decline":
        changes["status"] = "declined"
        source["_declined_by"] = "admin" if is_admin else actor
    elif action == "approve":
        if is_admin:
            admin_approved = True
            source["_admin_actor"] = actor
        else:
            accepted.add(actor)
        if admin_approved and participants <= accepted:
            for target_id, owner in target_owners(row).items():
                target = s._get(db, target_id)
                originals.append(target)
                if target.status not in s.PENDING_COLLABORATION_STATUSES or identity(target.submitter or "") != owner:
                    raise s.WorkflowError("A matching idea is no longer eligible for collaboration.")
            changes["status"] = "approved"
    else:
        raise s.WorkflowError("Choose a valid collaboration action.")
    source.update(_approvals=sorted(accepted), _admin_approved=admin_approved)
    changed = db.execute(update(Collaboration).where(
        Collaboration.id == collab_id, Collaboration.revision == revision, Collaboration.status == "pending",
    ).values(**changes, source=source, revision=revision + 1)).rowcount
    if not changed:
        raise s.WorkflowError("This collaboration changed. Refresh to review it.")
    if changes.get("status") == "approved":
        combined = row.custom_draft or row.ai_draft
        result = s.submit_idea(db, {**combined, "department": source.get("department")},
                               row.requester, run_ai=False, idea_id=state["reference"])
        idea = db.get(Idea, result["idea"]["id"])
        idea.contributors = [row.requester, *state["recipients"]]
        for original in sorted(originals, key=lambda item: item.id):
            db.refresh(original, with_for_update=True)
            if (original.status not in s.PENDING_COLLABORATION_STATUSES
                    or identity(original.submitter or "") != target_owners(row)[original.id]):
                raise s.WorkflowError("A matching idea is no longer eligible for collaboration.")
            original.parent_id = idea.id
            s._move(db, original, "Collabed", actor, f"Combined into {idea.id}")
        s.transition(db, idea.id, "Approved", source["_admin_actor"], "committee", "Collaboration invitation approved by Admin and all participants.")
        db.execute(update(Collaboration).where(Collaboration.id == collab_id).values(idea_id=idea.id))
        s.audit(db, idea.id, actor, "collaboration_approved", collaboration_id=collab_id,
                contributors=idea.contributors, sources=state["target_ids"])
    db.refresh(row)
    app_url = os.getenv("IDEALOOP_APP_URL", "http://localhost:5173").rstrip("/")
    collabs_url = f"{app_url}/{'admin' if is_admin else 'user'}/collaborations"
    recipients = {person for person in participants if "@" in person}
    action_label = {"approve": "approved", "decline": "declined", "suggest": "updated with a suggested draft"}[action]
    message = f"Collaboration {state['reference']} was {action_label} by {actor}."
    for recipient in recipients:
        try:
            send_email(
                recipient,
                f"IdeaPool collaboration update: {state['reference']}",
                f"{message}\n\nOpen collaboration: {collabs_url}",
                build_branded_email_html(
                    "Collaboration update",
                    message,
                    app_url,
                    "Open collaboration",
                    collabs_url,
                    f"Update for collaboration {state['reference']}",
                ),
            )
        except Exception as exc:
            print(f"[mail] Could not email collaboration update to {recipient}: {exc}")
    return view(row, db)


def notifications(db, actor, role="employee"):
    return [{
        "channel": "Collabs", "idea_id": row["idea_id"], "collab_id": row["id"], "at": row["created_at"],
        "message": f'{row["reference"]} {row["ai_draft"]["title"]}: ' + {
            "pending": "Review the collaboration invitation in Collabs.",
            "declined": "The collaboration was declined.",
            "approved": "All approvals are complete. The shared idea is ready.",
            "submitted": "The shared idea was sent to Admin.",
        }[row["status"]],
    } for row in list_collabs(db, actor, role)]
