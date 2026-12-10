"""Business logic. The AI recommends through playbooks; this module enforces the rules.

- Status changes follow a fixed state machine, and decisions need an admin.
- Every change by a human or the AI is written to the audit trail.
- Status changes create workflow notifications and email updates.
"""
import os
import re

from . import similarity
from .agent import PLAYBOOKS, run_copilot, run_playbook
from sqlalchemy import func
from .config import SIMILAR_TOP_K, WEIGHTS
from .db import (AuditEvent, Comment, Evaluation, Idea, IdeaLink, IdeaVersion, ImpactMetric, ImplementationProgress, MergeProposal, Milestone,
                 Notification, ScoreOverride, StatusUpdate)
from .schemas import CRITERIA, LINK_RELATIONS
from .tools import idea_dict
from .mail import build_branded_email_html, send_email
from .repositories import session_scope as session


class WorkflowError(ValueError):
    """The request breaks a workflow rule (HTTP 400)."""


# When the AI duplicate check is unavailable, ideas at least this similar (stage-1 text similarity,
# 0-1) are still shown as possible duplicates. On the judging set, true duplicates score 0.20-0.30
# and the closest unrelated pair 0.15. Re-tune if you change similarity.py or your data.
FALLBACK_DUPLICATE_SIMILARITY = 0.2

# Which detect-overlaps relations mean "this idea already exists" (warn + offer Join).
# Other LINK_RELATIONS (complementary) are returned as "related": shown as context, never blocking.
DUPLICATE_RELATIONS = {"duplicate", "subset"}
FORM_FIELD_LIMITS = {
    "title": 120,
    "department": 30,
    "category": 40,
    "problem": 1200,
    "solution": 1200,
    "impact": 1000,
    "techStack": 200,
    "cost": 60,
    "effort": 5,
    "timeline": 5,
    "futureScope": 1000,
    "risks": 1000,
}
FORM_FIELD_OPTIONS = {
    "department": ["QA", "Dev", "Development", "DevOps", "DBA", "PMO", "Finance", "HR", "Admin", "Other"],
    "category": ["Automation", "Artificial Intelligence", "Process Improvement", "Cost Optimization", "Security", "Other"],
}

# Nothing is ever deleted. Ideas are archived (status "Archived") and can be restored; replaced AI
# overlap links are kept with source "ai-superseded". Closed ideas are left out of duplicate checks.
CLOSED_STATUSES = {"Merged", "Archived"}
ACTIVE_LINK_SOURCES = {"ai", "reviewer"}


def suggest_form_fields(fields: dict[str, str]) -> dict:
    filled = {
        key: fields.get(key, "").strip()[:limit]
        for key, limit in FORM_FIELD_LIMITS.items()
        if fields.get(key, "").strip()
    }
    missing = FORM_FIELD_LIMITS.keys() - filled.keys()
    if not missing or not any(filled.get(key) for key in ("title", "problem", "solution")):
        return {"suggestions": []}

    result, _ = run_playbook("suggest-idea-fields", {
        "filled": filled,
        "missing": sorted(missing),
        "options": FORM_FIELD_OPTIONS,
        "limits": FORM_FIELD_LIMITS,
    })
    suggestions = {}
    for entry in result.suggestions:
        key, value = entry.field, entry.value.strip()
        if key not in missing or not value or len(value) > FORM_FIELD_LIMITS[key]:
            continue
        if key in FORM_FIELD_OPTIONS and value not in FORM_FIELD_OPTIONS[key]:
            continue
        if key in {"effort", "timeline"} and (
            not value.isascii() or not value.isdecimal() or int(value) < 1
        ):
            continue
        if key == "cost" and not re.fullmatch(r"[0-9]+(?:[.][0-9]{1,2})?", value):
            continue
        suggestions.setdefault(key, value)
    return {"suggestions": [{"field": key, "value": value} for key, value in suggestions.items()]}


def list_playbooks() -> list[dict]:
    return [
        {
            "name": playbook.name,
            "description": playbook.description,
            "allowed_tools": playbook.allowed_tools or [],
            **(playbook.metadata or {}),
        }
        for playbook in PLAYBOOKS.get_all_skills()
    ]


def get_playbook(name: str) -> dict:
    playbook = PLAYBOOKS.get_skill(name)
    if not playbook:
        raise LookupError(f"no playbook {name}")
    return {
        "name": playbook.name,
        "metadata": playbook.metadata,
        "allowed_tools": playbook.allowed_tools,
        "instructions": playbook.instructions,
    }


def all_ideas(db) -> list[dict]:
    """Every idea as a plain dict (used by the similarity search)."""
    return [idea_dict(i) for i in db.query(Idea).order_by(Idea.id)]


def _get(db, idea_id: str) -> Idea:
    idea = db.get(Idea, idea_id)
    if not idea:
        raise LookupError(f"{idea_id} not found")
    return idea


def audit(db, idea_id, actor, action, **detail):
    db.add(AuditEvent(idea_id=idea_id, actor=actor, action=action, detail=detail))


def notify(db, idea_id, message):
    """Store workflow notifications and send SMTP email updates where recipients are known."""
    db.add(Notification(channel="workflow", idea_id=idea_id, message=message))
    print(f"[notify] {message}")
    idea = db.get(Idea, idea_id)
    recipients = set()
    if idea:
        recipients.update(
            person.strip()
            for person in [idea.submitter, idea.owner, *(idea.contributors or [])]
            if person and "@" in person
        )
    admin_email = os.getenv("IDEALOOP_ADMIN_EMAIL", "").strip()
    base_url = os.getenv("IDEALOOP_APP_URL", "http://localhost:5173").rstrip("/")
    for recipient in recipients:
        try:
            role_path = "admin" if admin_email and recipient.casefold() == admin_email.casefold() else "user"
            link = f"{base_url}/{role_path}/ideas/{idea_id}"
            send_email(
                recipient,
                f"IdeaPool update: {idea_id}",
                f"{message}\n\nView the idea: {link}",
                build_branded_email_html(
                    "An update on your idea",
                    message,
                    base_url,
                    "View idea",
                    link,
                    f"New workflow update for {idea_id}",
                ),
            )
        except Exception as exc:
            print(f"[mail] Could not email {recipient}: {exc}")


def _require_role(role, allowed, what):
    if role not in allowed:
        raise PermissionError(f"Only {' or '.join(sorted(allowed))} can {what} (you are '{role}').")


def _payload(i: Idea) -> dict:
    return {"id": i.id, "title": i.title, "department": i.department,
            "description": i.description, "expected_impact": i.expected_impact,
            "version": i.current_version or 1}


# ---------------------------------------------------------------- 1. submit, evaluate, refine, override

def next_id(db, prefix="IDEA") -> str:
    ids = [i.id for i in db.query(Idea.id).filter(Idea.id.like(f"{prefix}-%"))]
    n = max((int(x.split("-")[1]) for x in ids), default=0) + 1
    return f"{prefix}-{n:03d}"


PENDING_COLLABORATION_STATUSES = {"Submitted", "Under Review", "Re-submitted"}


def collaboration_candidates(db, submitter: str) -> list[dict]:
    actor = submitter.strip().casefold()
    return [
        idea_dict(idea)
        for idea in db.query(Idea).filter(Idea.status.in_(PENDING_COLLABORATION_STATUSES)).order_by(Idea.id)
        if (idea.submitter or "").strip().casefold() != actor
    ]


def similar_while_typing(db, text: str, submitter: str, k: int = SIMILAR_TOP_K) -> list[dict]:
    """Stage 1 only (fast, no LLM): powers the '3 similar ideas exist' hint while the user types."""
    open_ideas = [i for i in all_ideas(db) if i["status"] not in CLOSED_STATUSES]
    hits = similarity.rank(text, open_ideas, k=k, min_score=0.15)
    return [{"id": h["id"], "title": h["title"], "status": h["status"], "similarity": h["similarity"]} for h in hits]


def check_duplicates(db, data: dict, submitter: str, pool=None, *, for_collaboration=False) -> dict:
    """Duplicate check on a draft BEFORE it is saved: stage 1 similarity, then the detect-overlaps
    playbook. Writes nothing. Returns "matches" (duplicates: the idea already exists) and "related" (other overlaps)."""
    draft = {"id": "NEW", "title": data["title"], "department": data.get("department"),
             "description": data["description"], "expected_impact": data.get("expected_impact"),
             "status": "Draft", "version": 1}
    if pool is None:
        pool = all_ideas(db)
    pool = [i for i in pool if i["status"] not in CLOSED_STATUSES]
    cands = similarity.rank(similarity.idea_text(draft), pool, k=SIMILAR_TOP_K)
    if not cands:
        return {"matches": [], "related": [], "candidates": [], "ai_available": True}
    try:
        report, ver = run_playbook("detect-overlaps", {
            "purpose": "optional_collaboration" if for_collaboration else "duplicate_check",
            "idea": {k: draft[k] for k in ("id", "title", "department", "description", "expected_impact", "version")},
            "candidates": [{k: c[k] for k in ("id", "title", "department", "description", "expected_impact")}
                           for c in cands]})
    except Exception:
        # AI unavailable (rate limit, 503, bad output): fall back to similarity alone, so the user is
        # still warned about very close matches instead of the submission failing.
        matches = [{"id": c["id"], "title": c["title"], "status": c["status"], "similarity": c["similarity"],
                    "relation": "similar",
                    "explanation": "Very similar wording (AI check unavailable; based on text similarity only)."}
                   for c in cands if c["similarity"] >= FALLBACK_DUPLICATE_SIMILARITY]
        related = [{"id": c["id"], "title": c["title"], "status": c["status"], "similarity": c["similarity"],
                    "relation": "related_distinct", "explanation": "The titles suggest a related work area. Review both scopes before inviting."}
                   for c in cands if for_collaboration and c["similarity"] < FALLBACK_DUPLICATE_SIMILARITY
                   and similarity.title_overlap(draft["title"], c["title"])]
        return {"matches": matches, "related": related, "ai_available": False,
                "candidates": [{"id": c["id"], "title": c["title"], "similarity": c["similarity"]} for c in cands]}
    by_id = {c["id"]: c for c in cands}
    found = [{"id": p.id, "title": by_id[p.id]["title"], "status": by_id[p.id]["status"],
              "similarity": by_id[p.id]["similarity"], "relation": p.relation, "explanation": p.explanation}
             for p in report.pairs if p.id in by_id and (p.relation in LINK_RELATIONS
                   or (for_collaboration and p.relation == "related_distinct"))]
    if for_collaboration:
        classified = {pair.id: pair.relation for pair in report.pairs}
        found.extend({"id": c["id"], "title": c["title"], "status": c["status"], "similarity": c["similarity"],
                      "relation": "related_distinct", "explanation": "The titles suggest a related work area. Review both scopes before inviting."}
                     for c in cands if c["id"] not in classified
                     and similarity.title_overlap(draft["title"], c["title"]))
    return {"matches": [m for m in found if m["relation"] in DUPLICATE_RELATIONS],          # "already exists"
            "related": [m for m in found if m["relation"] not in DUPLICATE_RELATIONS],      # overlap, not a copy
            "playbook_version": ver,
            "candidates": [{"id": c["id"], "title": c["title"], "similarity": c["similarity"]} for c in cands]}


def submit_idea(db, data: dict, submitter: str, run_ai: bool = True, idea_id: str | None = None,
                confirm_new: bool = False) -> dict:
    """Submit flow:
    1. Duplicate check first (nothing saved yet). If existing ideas match, return them with
       status "possible_duplicate" so the UI can show "this idea already exists" and offer
       Invite the other submitter or Submit anyway (call again with confirm_new=True).
    2. Otherwise save as v1 / Submitted, then evaluate.
    """
    approved_matches = []
    if run_ai:
        author = submitter.strip().casefold()
        ideas = db.query(Idea).order_by(Idea.id).all()
        own = [idea_dict(idea) for idea in ideas if (idea.submitter or "").strip().casefold() == author]
        own_matches = check_duplicates(db, data, submitter, own)["matches"]
        if own_matches:
            return {"status": "own_duplicate", "idea": None, "matches": own_matches,
                    "message": "A similar idea already exists under your account. View it or revise your submission."}
        approved = [idea_dict(idea) for idea in ideas if idea.status in {"Approved", "In Progress", "Delivered"}
                    and (idea.submitter or "").strip().casefold() != author]
        approved_matches = check_duplicates(db, data, submitter, approved)["matches"]
        if not approved_matches and not confirm_new:
            pending = check_duplicates(db, data, submitter, for_collaboration=True)
            matches = pending["matches"] + pending["related"]
            if matches:
                return {"status": "possible_duplicate", "idea": None, "matches": matches, "related": [],
                        "message": "Similar pending ideas were found. Invite their authors or submit your own idea."}

    idea = Idea(id=idea_id or next_id(db), title=data["title"], department=data.get("department"),
                description=data["description"], expected_impact=data.get("expected_impact"),
                submitter=submitter, contributors=[submitter], status="Submitted",
                current_version=1)
    db.add(idea)
    db.flush()
    ensure_v1(db, idea, submitter)
    audit(db, idea.id, submitter, "submitted", duplicate_warning_overridden=confirm_new)
    notify(db, idea.id, f"New idea {idea.id} '{idea.title}' submitted by {submitter}.")
    if approved_matches:
        audit(db, idea.id, submitter, "approved_idea_match", matches=approved_matches)
        db.add(Notification(channel="Admin", idea_id=idea.id,
                            message=f"{idea.id} matches approved ideas: " + ", ".join(match["id"] for match in approved_matches)))
    out = {"status": "submitted", "idea": idea_dict(idea), "approved_matches": approved_matches}
    if run_ai:
        db.commit()   # the idea is saved for good here, whatever happens to the AI calls below
        out.update(_run_ai_analysis(db, idea.id, trigger="submitted"))
    return out


def _run_ai_analysis(db, idea_id: str, trigger: str) -> dict:
    """Evaluate a submitted idea. If the AI fails, its half-written results are
    rolled back, the failure is audited, and the idea stays saved with ai_status "pending"."""
    try:
        ev = evaluate_and_save(db, idea_id, trigger=trigger, actor="ai")
        db.commit()
    except Exception as e:
        db.rollback()   # drops only the AI's partial writes; everything committed before stays
        audit(db, idea_id, "ai", "ai_analysis_failed", trigger=trigger, error=str(e)[:500])
        notify(db, idea_id, f"AI analysis for {idea_id} is pending: the AI service was unavailable. "
                            "It will need a retry.")
        return {"ai_status": "pending", "ai_error": str(e)[:300],
                "overlaps": None, "evaluation": None, "proposal": None}
    # Link related ideas and propose merges (challenge min-have #2). Runs after the evaluation is
    # saved, so an overlap-check failure never loses the scores.
    overlaps = None
    try:
        overlaps = detect_and_save(db, idea_id, actor="ai")
        db.commit()
    except Exception as e:
        db.rollback()
        audit(db, idea_id, "ai", "ai_overlap_check_failed", trigger=trigger, error=str(e)[:500])
    return {"ai_status": "done", "overlaps": overlaps, "evaluation": evaluation_view(ev)}


def analyse_idea(db, idea_id: str) -> dict:
    """POST /ideas/{id}/analyse - run (or retry) the AI analysis, e.g. after it failed on submit."""
    idea = _get(db, idea_id)
    if idea.status in ("Merged", "Collabed", "Delivered", "Rejected"):
        raise WorkflowError(f"{idea_id} is {idea.status}; there is nothing to analyse.")
    result = _run_ai_analysis(db, idea_id, trigger="retry")
    return {"idea": idea_dict(_get(db, idea_id)), **result}


def ideas_pending_ai(db) -> list[dict]:
    """Ideas that were saved but never got an AI evaluation (e.g. the AI was down at submit time)."""
    evaluated = set(db.query(Evaluation.idea_id, Evaluation.idea_version).distinct())
    return [{"id": i.id, "title": i.title, "status": i.status}
            for i in db.query(Idea).order_by(Idea.id)
            if (i.id, i.current_version or 1) not in evaluated and i.status not in ("Merged", "Collabed", "Delivered", "Rejected")]


def join_existing_idea(db, idea_id: str, user: str, note: str = "") -> dict:
    """The user found their idea already exists: add them as a contributor instead of creating a duplicate.
    An optional note (what they would add) is posted as a comment on the existing idea."""
    idea = _get(db, idea_id)
    if idea.status not in PENDING_COLLABORATION_STATUSES:
        raise WorkflowError(f"{idea.id} is no longer pending and is closed to new collaborators.")
    actor = user.strip().casefold()
    if actor == (idea.submitter or "").strip().casefold():
        raise WorkflowError("You already own this idea.")
    if not any(actor == contributor.strip().casefold() for contributor in idea.contributors or []):
        idea.contributors = [*(idea.contributors or []), user]   # reassign so the JSON column is saved
        audit(db, idea.id, user, "contributor_joined", via="duplicate_check")
        notify(db, idea.id, f"{user} joined {idea.id} '{idea.title}' as a contributor.")
    if note.strip():
        add_comment(db, idea.id, user, "employee", note.strip())
    return idea_dict(idea)


# Value gate: an idea with low business impact AND low strategic fit never ranks above "weak",
# however cheap or easy it is. Shown to users via evaluation_view()["value_gate_applied"].
VALUE_GATE_CAP = 2.5


def value_gate_applies(scores: dict) -> bool:
    return "strategic_alignment" in scores and (
        scores["business_impact"]["score"] <= 2 and scores["strategic_alignment"]["score"] <= 2
    )


def weighted_overall(scores: dict) -> float:
    criteria = [c for c in CRITERIA if c in scores]
    raw = sum(WEIGHTS[c] * scores[c]["score"] for c in criteria) / sum(WEIGHTS[c] for c in criteria)
    if value_gate_applies(scores):
        raw = min(raw, VALUE_GATE_CAP)
    return round(raw, 2)


def latest_evaluation(db, idea_id, idea_version=None) -> Evaluation | None:
    query = db.query(Evaluation).filter_by(idea_id=idea_id)
    if idea_version is not None:
        query = query.filter_by(idea_version=idea_version)
    return query.order_by(Evaluation.version.desc()).first()


def evaluate_and_save(db, idea_id: str, trigger: str, actor: str) -> Evaluation:
    """Evaluate the current idea version and store its scores."""
    idea = _get(db, idea_id)
    payload = _payload(idea)
    ev, ver = run_playbook("evaluate-idea", {"idea": payload})
    scores = ev.scores.model_dump()
    prev = latest_evaluation(db, idea_id)
    row = Evaluation(idea_id=idea_id, version=(prev.version + 1 if prev else 1), trigger=trigger,
                     idea_version=idea.current_version or 1,
                     idea_snapshot=payload, scores=scores, effective_scores=scores,
                     overall=weighted_overall(scores), recommendation=ev.recommendation,
                     risk_flags=list(ev.risk_flags), suggestions={}, playbook_version=ver)
    db.add(row)
    db.flush()
    audit(db, idea_id, actor, "ai_evaluated", version=row.version, idea_version=row.idea_version,
          overall=row.overall, recommendation=row.recommendation, playbooks=["evaluate-idea"],
          playbook_versions={"evaluate-idea": ver})
    return row


def evaluation_view(ev: Evaluation) -> dict:
    return {"evaluation_id": ev.id, "version": ev.version, "trigger": ev.trigger, "overall": ev.overall,
            "scores": ev.effective_scores, "ai_scores": ev.scores, "recommendation": ev.recommendation,
            "risk_flags": ev.risk_flags, "suggestions": ev.suggestions, "weights": WEIGHTS,
            "value_gate_applied": value_gate_applies(ev.effective_scores),   # UI: "Capped at 2.5: low impact and fit"
            "value_gate_cap": VALUE_GATE_CAP}

def refine_idea(db, idea_id: str, revision: dict, author: str) -> dict:
    """A contributor's own edit, saved as a new accepted version, then rescored.
    (To take the AI's suggested version, use accept_version instead.)"""
    idea = _get(db, idea_id)
    if author not in (idea.contributors or []):
        raise PermissionError("Only a contributor to this idea can revise it.")
    if idea.status not in EDITABLE_STATUSES:
        raise WorkflowError(f"Ideas can be revised only while Submitted or Needs Revision (now {idea.status}).")
    before = latest_evaluation(db, idea_id)
    v = record_human_version(db, idea, revision, author)
    if v is None:
        raise WorkflowError("Nothing changed in this revision.")
    if idea.status == "Needs Revision":
        _move(db, idea, "Re-submitted", author, "resubmitted after revision")
    after = evaluate_and_save(db, idea_id, trigger="refined", actor="ai")
    return {"version": _version_dict(v), "before": before.overall if before else None, "after": after.overall,
            "delta": round(after.overall - before.overall, 2) if before else None,
            "evaluation": evaluation_view(after)}


def override_score(db, idea_id: str, criterion: str, new_score: int, reason: str, reviewer: str, role: str) -> dict:
    _require_role(role, {"committee"}, "override an AI score")
    if criterion not in CRITERIA or not 1 <= new_score <= 5:
        raise WorkflowError(f"criterion must be one of {CRITERIA} and score 1-5")
    if not reason.strip():
        raise WorkflowError("An override needs a reason.")
    ev = latest_evaluation(db, idea_id)
    if not ev:
        raise WorkflowError("Idea has no evaluation to override.")
    eff = {c: dict(v) for c, v in ev.effective_scores.items()}
    old = eff[criterion]["score"]
    eff[criterion].update(score=new_score, rationale=f"[override by {reviewer}] {reason}", confidence="high")
    ev.effective_scores, old_overall = eff, ev.overall
    ev.overall = weighted_overall(eff)
    db.add(ScoreOverride(evaluation_id=ev.id, criterion=criterion, old_score=old, new_score=new_score,
                         reason=reason, reviewer=reviewer))
    audit(db, idea_id, reviewer, "score_overridden", criterion=criterion, old=old, new=new_score, reason=reason,
          overall_before=old_overall, overall_after=ev.overall)
    return evaluation_view(ev)


# ---------------------------------------------------------------- 2. duplicates and merges

def detect_and_save(db, idea_id: str, actor: str) -> dict:
    """Stage 1 similarity -> stage 2 detect-overlaps playbook. Saves links and any merge proposal."""
    idea = _get(db, idea_id)
    pool = [i for i in all_ideas(db) if i["status"] not in CLOSED_STATUSES and i["id"] != idea.parent_id]
    cands = similarity.rank(similarity.idea_text(idea_dict(idea)), pool, k=SIMILAR_TOP_K, exclude_id=idea_id)
    if not cands:
        return {"candidates": [], "pairs": [], "merge_proposal": None}
    report, ver = run_playbook("detect-overlaps", {
        "idea": _payload(idea),
        "candidates": [{k: c[k] for k in ("id", "title", "department", "description", "expected_impact")}
                       for c in cands]})
    cand_ids = {c["id"] for c in cands}
    pairs = [p for p in report.pairs if p.id in cand_ids]
    for p in pairs:
        a, b = sorted([idea_id, p.id])
        # keep the previous AI verdict as history instead of deleting it
        db.query(IdeaLink).filter_by(idea_a=a, idea_b=b, source="ai").update(
            {"source": "ai-superseded"}, synchronize_session=False)
        db.add(IdeaLink(idea_a=a, idea_b=b, relation=p.relation, explanation=p.explanation, source="ai"))
    linked = [p.id for p in pairs if p.relation in LINK_RELATIONS]
    proposal_out = None
    if report.merge_proposal and linked:
        children = {idea_id, *[c for c in report.merge_proposal.child_ids if c in linked]}
        # One open proposal per cluster: fold any open proposal that shares an idea into this one,
        # so ideas checked at different times (001+002, later 003) end up in a single merge.
        eligible_ids = {idea_id, *(i["id"] for i in pool)}
        overlapping = [m for m in db.query(MergeProposal).filter_by(status="proposed").order_by(MergeProposal.id)
                       if children & set(m.child_ids) and set(m.child_ids) <= eligible_ids]
        for m in overlapping:
            children |= set(m.child_ids)
        mp = overlapping[0] if overlapping else MergeProposal()
        for m in overlapping[1:]:
            m.status = "superseded"
        mp.child_ids = sorted(children)
        mp.parent_title = report.merge_proposal.parent_title
        mp.parent_summary = report.merge_proposal.parent_summary
        mp.why = report.merge_proposal.why
        if not overlapping:
            db.add(mp)
        db.flush()
        audit(db, idea_id, actor, "merge_proposed", proposal_id=mp.id, children=mp.child_ids)
        proposal_out = {"proposal_id": mp.id, "children": mp.child_ids, "parent_title": mp.parent_title,
                        "parent_summary": mp.parent_summary, "why": mp.why}
    audit(db, idea_id, actor, "ai_overlap_check", candidates=sorted(cand_ids), linked=linked,
          playbook_version=ver)
    return {"candidates": [{"id": c["id"], "title": c["title"], "similarity": c["similarity"]} for c in cands],
            "pairs": [p.model_dump() for p in pairs], "merge_proposal": proposal_out}


def decide_merge(db, proposal_id: int, accept: bool, reviewer: str, role: str, run_ai: bool = True) -> dict:
    _require_role(role, {"committee"}, "accept or reject a merge")
    mp = db.get(MergeProposal, proposal_id)
    if not mp or mp.status != "proposed":
        raise WorkflowError("No open merge proposal with that id.")

    if not accept:
        mp.status = "rejected"
        for c in mp.child_ids:
            audit(db, c, reviewer, "merge_rejected", proposal_id=mp.id)
        return {"proposal_id": mp.id, "status": "rejected"}
    children = [_get(db, c) for c in mp.child_ids]
    closed = [c.id for c in children if c.status not in PENDING_COLLABORATION_STATUSES]
    if closed:
        raise WorkflowError(f"Cannot merge ideas that are outside the pending review queue: {closed}")
    contributors = sorted({p for c in children for p in (c.contributors or [])})
    parent = Idea(id=next_id(db, "INIT"), title=mp.parent_title, description=mp.parent_summary,
                  department=", ".join(sorted({c.department for c in children if c.department})),
                  expected_impact="; ".join(f"{c.id}: {c.expected_impact}" for c in children if c.expected_impact),
                  submitter=reviewer, contributors=contributors, is_initiative=True, status="Submitted")
    db.add(parent)
    db.flush()
    for c in children:
        c.parent_id = parent.id
        _move(db, c, "Merged", reviewer, f"merged into {parent.id}")
    mp.status = "accepted"
    audit(db, parent.id, reviewer, "initiative_created", proposal_id=mp.id, children=mp.child_ids,
          contributors=contributors)
    notify(db, parent.id, f"{', '.join(mp.child_ids)} merged into {parent.id} '{parent.title}'. "
                          f"Credited: {', '.join(contributors)}.")
    out = {"proposal_id": mp.id, "status": "accepted", "initiative": idea_dict(parent), "contributors": contributors}
    if run_ai:
        out["evaluation"] = evaluation_view(evaluate_and_save(db, parent.id, trigger="merged", actor="ai"))
    return out


# ---------------------------------------------------------------- 3. review workflow

TRANSITIONS = {
    "Submitted": {"Under Review", "Merged", "Collabed", "Approved", "Needs Revision", "Rejected"},
    "Re-submitted": {"Under Review", "Merged", "Collabed", "Approved", "Needs Revision", "Rejected"},
    "Under Review": {"Approved", "Needs Revision", "Rejected", "Merged", "Collabed"},
    "Needs Revision": {"Submitted", "Re-submitted", "Rejected", "Merged"},
    "Rejected": set(),
    "Approved": {"In Progress"},
    "In Progress": {"Delivered"},
    "Delivered": set(),
    "Merged": set(),
    "Archived": set(),          # left only through restore_idea
}
ARCHIVABLE = {"Submitted", "Re-submitted", "Under Review", "Needs Revision"}
MERGEABLE = {"Submitted", "Under Review", "Needs Revision"}
DECISIONS = {"Approved", "Needs Revision", "Rejected"}   # admin only, reason required
# Moves that have their own endpoint with extra steps, so the generic transition refuses them.
SPECIAL = {"Merged": "accept a merge proposal", "In Progress": "start execution with an owner",
           "Submitted": "revise the idea", "Archived": "archive the idea"}


def _move(db, idea: Idea, to: str, actor: str, reason: str = ""):
    if to not in TRANSITIONS.get(idea.status, set()):
        allowed = sorted(TRANSITIONS.get(idea.status, set()))
        raise WorkflowError(f"{idea.id}: cannot go from {idea.status} to {to}. Allowed: {allowed or 'none'}")
    frm, idea.status = idea.status, to
    audit(db, idea.id, actor, "status_changed", frm=frm, to=to, reason=reason)
    notify(db, idea.id, f"{idea.id} '{idea.title}': {frm} -> {to} by {actor}" + (f" ({reason})" if reason else ""))


def transition(db, idea_id: str, to: str, actor: str, role: str, reason: str = "") -> dict:
    idea = _get(db, idea_id)
    if to in SPECIAL:
        raise WorkflowError(f"To move to {to}, {SPECIAL[to]}.")
    reason = reason.strip()
    if to in DECISIONS:
        _require_role(role, {"committee"}, f"decide '{to}'")
        if not reason:
            raise WorkflowError("A decision needs a reason; it is shown to the author.")
    elif to == "Under Review":
        _require_role(role, {"committee"}, "start a review")
    elif to == "Delivered":
        _require_role(role, {"owner", "committee"}, "mark an idea delivered")
    _move(db, idea, to, actor, reason)
    return idea_dict(idea)



def add_comment(db, idea_id: str, author: str, role: str, body: str, parent_comment_id: int | None = None) -> dict:
    _get(db, idea_id)
    if parent_comment_id and not db.get(Comment, parent_comment_id):
        raise WorkflowError("Parent comment not found.")
    c = Comment(idea_id=idea_id, author=author, role=role, body=body, parent_comment_id=parent_comment_id)
    db.add(c)
    db.flush()
    audit(db, idea_id, author, "commented", comment_id=c.id)
    return {"id": c.id, "author": author, "role": role, "body": body, "parent_comment_id": parent_comment_id}


def discussion_summary(db, idea_id: str) -> dict:
    idea = _get(db, idea_id)
    ev = latest_evaluation(db, idea_id)
    overrides = db.query(ScoreOverride).filter_by(evaluation_id=ev.id).all() if ev else []
    thread = db.query(Comment).filter_by(idea_id=idea_id).order_by(Comment.created_at).all()
    out, ver = run_playbook("review-discussion", {
        "idea": _payload(idea), "status": idea.status,
        "evaluation": evaluation_view(ev) if ev else None,
        "overrides": [{"criterion": o.criterion, "old": o.old_score, "new": o.new_score, "reason": o.reason,
                       "reviewer": o.reviewer} for o in overrides],
        "comments": [{"id": c.id, "reply_to": c.parent_comment_id, "author": c.author, "role": c.role,
                      "body": c.body} for c in thread]})
    audit(db, idea_id, "ai", "discussion_summarised", comments=len(thread), playbook_version=ver)
    return {**out.model_dump(), "advisory": True}


# ---------------------------------------------------------------- 4. execution tracking

def start_execution(db, idea_id: str, owner: str, actor: str, role: str) -> dict:
    """Approved -> In Progress: set the owner, run plan-execution, create milestones and planned impact."""
    _require_role(role, {"committee", "owner"}, "start execution")
    idea = _get(db, idea_id)
    if idea.status != "Approved":
        raise WorkflowError(f"Only Approved ideas can start (now {idea.status}).")
    ev = latest_evaluation(db, idea_id)
    plan, ver = run_playbook("plan-execution", {
        "idea": _payload(idea), "owner": owner,
        "evaluation": evaluation_view(ev) if ev else None})
    idea.owner = owner
    for m in plan.milestones:
        db.add(Milestone(idea_id=idea_id, title=m.title, due_in_weeks=m.due_in_weeks, done_when=m.done_when))
    for m in plan.impact_metrics:
        db.add(ImpactMetric(idea_id=idea_id, metric=m.metric, planned=m.planned, baseline=m.baseline,
                            measurement=m.measurement, basis="estimated"))
    db.add(StatusUpdate(idea_id=idea_id, author=owner, body=plan.first_status_update))
    _move(db, idea, "In Progress", actor, f"owner {owner}")
    audit(db, idea_id, "ai", "execution_planned", playbook="plan-execution", playbook_version=ver,
          milestones=len(plan.milestones))
    return {"idea": idea_dict(idea), "plan": plan.model_dump()}


def complete_milestone(db, milestone_id: int, actor: str) -> dict:
    m = db.get(Milestone, milestone_id)
    if not m:
        raise LookupError("milestone not found")
    m.done = True
    audit(db, m.idea_id, actor, "milestone_done", milestone=m.title)
    notify(db, m.idea_id, f"{m.idea_id}: milestone '{m.title}' done ({actor}).")
    return {"id": m.id, "title": m.title, "done": True}


IMPLEMENTATION_STAGES = ("Design", "Development", "Testing", "Maintenance", "Live")


def stage_progress_view(tracking):
    if tracking is None:
        return None
    return {"stage": tracking.stage}


def progress_owner(idea):
    return idea.owner or idea.submitter


def save_implementation_progress(db, idea_id: str, actor: str, stage: str) -> dict:
    idea = _get(db, idea_id)
    if idea.status not in {"Approved", "In Progress", "Delivered"}:
        raise WorkflowError("Progress can only be updated for approved ideas.")
    editors = [progress_owner(idea)]
    if idea.id.startswith("COLLAB-"):
        editors.extend(idea.contributors or [])
    if not actor.strip() or actor.strip().casefold() not in {(person or "").strip().casefold() for person in editors}:
        raise PermissionError("Only the project owner or an approved collaboration contributor can update progress.")
    if stage not in IMPLEMENTATION_STAGES:
        raise WorkflowError("Select a valid project stage.")
    tracking = db.get(ImplementationProgress, idea_id)
    if tracking is None:
        tracking = ImplementationProgress(idea_id=idea_id, stage=stage)
        db.add(tracking)
        changed = True
    else:
        changed = tracking.stage != stage
        tracking.stage = stage
    if changed:
        audit(db, idea_id, actor, "implementation_stage_updated", stage=stage)
    return stage_progress_view(tracking)


def post_update(db, idea_id: str, author: str, body: str) -> dict:
    _get(db, idea_id)
    db.add(StatusUpdate(idea_id=idea_id, author=author, body=body))
    audit(db, idea_id, author, "status_update")
    return {"idea_id": idea_id, "author": author, "body": body}


def record_impact(db, impact_id: int, realised: float, basis: str, actor: str) -> dict:
    if basis not in ("estimated", "measured"):
        raise WorkflowError("basis must be 'estimated' or 'measured'")
    m = db.get(ImpactMetric, impact_id)
    if not m:
        raise LookupError("impact metric not found")
    m.realised, m.basis = realised, basis
    audit(db, m.idea_id, actor, "impact_recorded", metric=m.metric, realised=realised, basis=basis)
    return _impact_row(m)


def _impact_row(m: ImpactMetric) -> dict:
    var = None if m.realised is None else round(m.realised - m.planned, 2)
    pct = None if var is None or not m.planned else round(100 * var / m.planned, 1)
    return {"id": m.id, "idea_id": m.idea_id, "metric": m.metric, "planned": m.planned, "realised": m.realised,
            "variance": var, "variance_pct": pct, "basis": m.basis, "baseline": m.baseline,
            "measurement": m.measurement}


# ---------------------------------------------------------------- 5. views and dashboard

STAGE = {"Submitted": 0, "Re-submitted": 0, "Under Review": 1, "Needs Revision": 1, "Parked": 1,
         "Rejected": 1, "Merged": 1, "Collabed": 1, "Approved": 2, "In Progress": 2, "Delivered": 3,
         "Archived": 0}


def _idea_summary(db, i: Idea) -> dict:
    """List view of an idea with its latest score summary and implementation stage."""
    ev = latest_evaluation(db, i.id, i.current_version or 1)
    tracking = db.get(ImplementationProgress, i.id)
    saved_progress = stage_progress_view(tracking)
    has_override = bool(ev and db.query(ScoreOverride).filter_by(evaluation_id=ev.id).count() > 0)
    ai_overall = weighted_overall(ev.scores) if ev and ev.scores else None
    return {
        **idea_dict(i),
        "submitter": i.submitter,
        "contributors": i.contributors or [],
        "owner": i.owner,
        "created_at": i.created_at,
        "ai_status": "done" if ev else "pending",
        "ai_overall": ai_overall,
        "overall": ev.overall if ev else None,
        "recommendation": ev.recommendation if ev else None,
        "has_override": has_override,
        "progress_stage": saved_progress["stage"] if saved_progress else None,
    }


def list_ideas_summary(db, status: str = "") -> list[dict]:
    """All ideas, or one status. Archived ideas appear only when asked for (status="Archived")."""
    ideas = db.query(Idea).order_by(Idea.id).all()
    ideas = [i for i in ideas if i.status == status] if status else [i for i in ideas if i.status != "Archived"]
    return [_idea_summary(db, i) for i in ideas]


def archive_idea(db, idea_id: str, actor: str, role: str, reason: str = "") -> dict:
    """Soft delete. The idea moves to "Archived" and keeps every version, evaluation, comment, link
    and audit entry. It drops out of lists, duplicate checks and the dashboard, and can be restored."""
    idea = _get(db, idea_id)
    if idea.is_initiative:
        raise WorkflowError("Merged initiatives can't be archived; their original ideas depend on them.")
    if idea.status not in ARCHIVABLE:
        raise WorkflowError(f"{idea_id} is {idea.status}; only {sorted(ARCHIVABLE)} ideas can be archived.")
    is_owner = actor in (idea.contributors or []) or idea.submitter == actor
    if role not in DECIDER_ROLES and not (is_owner and idea.status in EDITABLE_STATUSES):
        raise PermissionError("You do not have permission to archive this idea.")
    for mp in db.query(MergeProposal).filter_by(status="proposed"):   # an archived idea can't be merged
        if idea_id in (mp.child_ids or []):
            remaining = [c for c in mp.child_ids if c != idea_id]
            if len(remaining) < 2:
                mp.status = "rejected"
            else:
                mp.child_ids = remaining
    pending = _open_proposal(db, idea_id)
    if pending:
        pending.status = "rejected"
        audit(db, idea_id, actor, "version_rejected", version=pending.version, reason="idea archived")
    frm, idea.status = idea.status, "Archived"
    audit(db, idea_id, actor, "archived", frm=frm, role=role, reason=reason, version=idea.current_version or 1)
    notify(db, idea_id, f"{idea_id} '{idea.title}' archived by {actor}" + (f" ({reason})" if reason else ""))
    return idea_dict(idea)


def restore_idea(db, idea_id: str, actor: str, role: str) -> dict:
    """Undo an archive: the idea returns to the status it had before, with all its history."""
    idea = _get(db, idea_id)
    if idea.status != "Archived":
        raise WorkflowError(f"{idea_id} is not archived (now {idea.status}).")
    is_owner = actor in (idea.contributors or []) or idea.submitter == actor
    last = (db.query(AuditEvent).filter_by(idea_id=idea_id, action="archived")
            .order_by(AuditEvent.id.desc()).first())
    back_to = (last.detail or {}).get("frm", "Submitted") if last else "Submitted"
    if role not in DECIDER_ROLES and not (is_owner and back_to in EDITABLE_STATUSES):
        raise PermissionError("You do not have permission to restore this idea.")
    idea.status = back_to
    audit(db, idea_id, actor, "restored", to=back_to, role=role, version=idea.current_version or 1)
    notify(db, idea_id, f"{idea_id} '{idea.title}' restored to {back_to} by {actor}.")
    return idea_dict(idea)


# Old name kept so existing routes keep working; it archives, it never deletes.
def delete_idea(db, idea_id: str, actor: str, role: str) -> dict:
    return archive_idea(db, idea_id, actor, role, reason="removed by user")



def chat_with_copilot(message: str) -> dict:
    if not message.strip():
        raise WorkflowError("Message cannot be empty.")
    res = run_copilot(message.strip())
    reply = str(res.content or "")
    reply = re.sub(r"[*_~`]+", "", reply)
    reply = re.sub(r"^#{1,6}\s*", "", reply, flags=re.MULTILINE)
    return {"reply": re.sub(r"\n{3,}", "\n\n", reply).strip()}


def dashboard(db) -> dict:
    ideas = db.query(Idea).all()
    subs = [i for i in ideas if not i.is_initiative and i.status != "Archived"]
    tracked = [i for i in ideas if i.status not in CLOSED_STATUSES]   # initiatives carry their children forward
    by_status = {}
    for i in ideas:
        by_status[i.status] = by_status.get(i.status, 0) + 1
    funnel = {
        "submitted": len(subs),
        "reviewed": sum(STAGE[i.status] >= 1 for i in subs),
        "approved": sum(STAGE[i.status] >= 2 for i in tracked),
        "delivered": sum(STAGE[i.status] >= 3 for i in tracked),
    }
    clusters = [{"initiative": p.id, "title": p.title, "status": p.status, "contributors": p.contributors,
                 "children": [c.id for c in ideas if c.parent_id == p.id]} for p in ideas if p.is_initiative]
    links = [{"a": l.idea_a, "b": l.idea_b, "relation": l.relation, "explanation": l.explanation}
             for l in db.query(IdeaLink).all()
             if l.relation in LINK_RELATIONS and l.source in ACTIVE_LINK_SOURCES]
    proposals = [{"id": m.id, "children": m.child_ids, "parent_title": m.parent_title}
                 for m in db.query(MergeProposal).filter_by(status="proposed")]
    impact = [_impact_row(m) for m in db.query(ImpactMetric).all()]
    totals = {}
    for r in impact:
        t = totals.setdefault(r["metric"], {"planned": 0, "realised_measured": 0, "realised_estimated": 0})
        t["planned"] += r["planned"] or 0
        if r["realised"] is not None:
            t[f"realised_{r['basis']}"] += r["realised"]
    top = []
    for i in tracked:
        ev = latest_evaluation(db, i.id, i.current_version or 1)
        if ev:
            top.append({"id": i.id, "title": i.title, "status": i.status, "overall": ev.overall})
    top.sort(key=lambda x: x["overall"], reverse=True)
    progress = []
    for i in ideas:
        ms = db.query(Milestone).filter_by(idea_id=i.id).all()
        if ms:
            progress.append({"id": i.id, "owner": i.owner, "done": sum(m.done for m in ms), "total": len(ms)})
    return {"funnel": funnel, "by_status": by_status, "top_ideas": top[:5],
            "clusters": clusters, "overlap_links": links, "open_merge_proposals": proposals,
            "impact": impact, "impact_totals": totals, "execution_progress": progress}


def notification_kind(channel: str, message: str) -> str:
    if channel == "Admin":
        return "review_alert"
    text = message.casefold()
    if text.startswith("new idea "):
        return "submission"
    if text.startswith("ai "):
        return "ai"
    if ": milestone " in text or any(f" -> {status} by " in text for status in ("in progress", "delivered")):
        return "implementation"
    if " -> " in text:
        return "status"
    return "idea"


def notification_idea_status(message: str, current_status: str | None) -> str | None:
    text = message.casefold()
    if text.startswith("new idea "):
        return "Submitted"
    # Workflow notifications record the destination status before the actor and reason.
    transition = text.rsplit("': ", 1)[-1].split(" by ", 1)[0]
    previous, arrow, destination = transition.partition(" -> ")
    if arrow:
        for status, destinations in TRANSITIONS.items():
            if status.casefold() == previous:
                return next((value for value in destinations if value.casefold() == destination), current_status)
    return current_status


def notifications(db, actor: str, role: str, limit: int = 50) -> list[dict]:
    from . import collabs

    identity = actor.strip().casefold()
    events = [{**event, "kind": "collaboration"} for event in collabs.notifications(db, actor, role)] if identity else []
    rows = db.query(Notification).order_by(Notification.id.desc()).all()
    for row in rows:
        idea = db.get(Idea, row.idea_id) if row.idea_id else None
        is_admin_notice = bool(identity and role == "committee" and row.channel == "Admin")
        is_participant = bool(idea and identity and identity in {
            (idea.submitter or "").strip().casefold(),
            (idea.owner or "").strip().casefold(),
            *(person.strip().casefold() for person in (idea.contributors or [])),
        })
        if is_admin_notice or (row.channel != "Admin" and is_participant):
            events.append({
                "idea_id": row.idea_id,
                "message": row.message,
                "kind": notification_kind(row.channel, row.message),
                "idea_status": notification_idea_status(row.message, idea.status if idea else None),
                "at": row.created_at,
            })

    unique = {}
    for event in events:
        timestamp = event["at"]
        stamp = timestamp.timestamp() if hasattr(timestamp, "timestamp") else str(timestamp)
        key = (event.get("idea_id"), event.get("collab_id"), event.get("message"), stamp)
        unique[key] = event
    ordered = sorted(
        unique.values(),
        key=lambda event: event["at"].timestamp()
        if hasattr(event["at"], "timestamp")
        else 0,
        reverse=True,
    )
    return ordered[:max(1, min(limit, 100))]


def idea_detail(db, idea_id: str) -> dict:
    idea = _get(db, idea_id)
    evs = db.query(Evaluation).filter_by(idea_id=idea_id).order_by(Evaluation.version).all()
    q = lambda model: db.query(model).filter_by(idea_id=idea_id)  # noqa: E731
    pending = _open_proposal(db, idea_id)
    tracking = db.get(ImplementationProgress, idea_id)
    decision = next((entry.detail for entry in db.query(AuditEvent).filter_by(
        idea_id=idea_id, action="status_changed"
    ).order_by(AuditEvent.id.desc()) if (entry.detail or {}).get("to") in DECISIONS), None)
    return {
        "approved_matches": next((event.detail["matches"] for event in q(AuditEvent).filter_by(
            action="approved_idea_match").order_by(AuditEvent.id.desc())), []),
        "decision": decision,
        "implementation_progress": stage_progress_view(tracking),
        "idea": {**idea_dict(idea), "submitter": idea.submitter, "contributors": idea.contributors,
                 "owner": idea.owner,
                 "children": [c.id for c in db.query(Idea).filter_by(parent_id=idea_id)]},
        "current_version": idea.current_version or 1,
        "ai_status": "done" if any(e.idea_version == (idea.current_version or 1) for e in evs) else "pending",
        "pending_proposal": _version_dict(pending) if pending else None,   # "AI suggested v2" banner
        "versions": list_versions(db, idea_id),                            # version timeline
        "evaluations": [{**evaluation_view(e), "overrides": [
            {"criterion": o.criterion, "old": o.old_score, "new": o.new_score, "reason": o.reason,
             "reviewer": o.reviewer} for o in db.query(ScoreOverride).filter_by(evaluation_id=e.id)]} for e in evs],
        "score_history": [{"version": e.version, "trigger": e.trigger, "overall": e.overall} for e in evs],
        "links": [{"other": l.idea_b if l.idea_a == idea_id else l.idea_a, "relation": l.relation,
                   "explanation": l.explanation, "source": l.source}
                  for l in db.query(IdeaLink).filter((IdeaLink.idea_a == idea_id) | (IdeaLink.idea_b == idea_id))
                  if l.source in ACTIVE_LINK_SOURCES and l.relation in LINK_RELATIONS],
        "link_history": [{"other": l.idea_b if l.idea_a == idea_id else l.idea_a, "relation": l.relation,
                          "explanation": l.explanation, "source": l.source}
                         for l in db.query(IdeaLink).filter((IdeaLink.idea_a == idea_id) | (IdeaLink.idea_b == idea_id))
                         if l.source not in ACTIVE_LINK_SOURCES or l.relation not in LINK_RELATIONS],
        "merge_proposals": [{"id": m.id, "children": m.child_ids, "parent_title": m.parent_title, "why": m.why,
                             "status": m.status} for m in db.query(MergeProposal).all() if idea_id in m.child_ids],
        "comments": [{"id": c.id, "reply_to": c.parent_comment_id, "author": c.author, "role": c.role,
                      "body": c.body, "at": c.created_at} for c in q(Comment).order_by(Comment.created_at)],
        "milestones": [{"id": m.id, "title": m.title, "due_in_weeks": m.due_in_weeks, "done_when": m.done_when,
                        "done": m.done} for m in q(Milestone).order_by(Milestone.due_in_weeks)],
        "status_updates": [{"author": u.author, "body": u.body, "at": u.created_at}
                           for u in q(StatusUpdate).order_by(StatusUpdate.created_at)],
        "impact": [_impact_row(m) for m in q(ImpactMetric)],
        "audit_trail": [{"at": a.created_at, "actor": a.actor, "action": a.action, "detail": a.detail}
                        for a in q(AuditEvent).order_by(AuditEvent.id)],
    }


# ---------------------------------------------------------------- 6. idea versions
# Every text change is a new IdeaVersion. Humans' edits are accepted at once; the AI's
# suggested_revision is only *proposed* until the author, a contributor, or an admin accepts it.

EDITABLE_STATUSES = {"Submitted", "Needs Revision"}       # same rule refine_idea already used
DECIDER_ROLES = {"committee"}
TEXT_FIELDS = ("title", "description", "expected_impact")


def _version_dict(v) -> dict:
    return {"idea_id": v.idea_id, "version": v.version, "based_on": v.based_on, "title": v.title,
            "description": v.description, "expected_impact": v.expected_impact, "source": v.source,
            "status": v.status, "change_summary": v.change_summary, "changes": v.changes or [],
            "created_by": v.created_by, "created_at": v.created_at}


def _version_row(db, idea_id: str, version: int):
    v = db.query(IdeaVersion).filter_by(idea_id=idea_id, version=version).first()
    if not v:
        raise LookupError(f"{idea_id} has no version {version}")
    return v


def _next_version(db, idea_id: str) -> int:
    return (db.query(func.max(IdeaVersion.version)).filter_by(idea_id=idea_id).scalar() or 0) + 1


def _open_proposal(db, idea_id: str):
    return db.query(IdeaVersion).filter_by(idea_id=idea_id, status="proposed").first()


def ensure_v1(db, idea, author: str | None = None):
    """v1 = the idea's text as first saved. Called by submit_idea and lazily for merged initiatives."""
    v1 = db.query(IdeaVersion).filter_by(idea_id=idea.id, version=1).first()
    if v1:
        return v1
    v1 = IdeaVersion(idea_id=idea.id, version=1, based_on=None, title=idea.title,
                     description=idea.description, expected_impact=idea.expected_impact or "",
                     source="employee", status="accepted", change_summary="Original submission",
                     changes=[], created_by=author or idea.submitter or "employee")
    db.add(v1)
    idea.current_version = 1
    db.flush()
    return v1


def propose_version(db, idea, suggestions, playbook_version: str, actor: str = "ai"):
    """Store an on-demand preview for the current version."""
    ensure_v1(db, idea)
    if _open_proposal(db, idea.id):
        return None
    current = _version_row(db, idea.id, idea.current_version or 1)
    rev = suggestions.suggested_revision
    
    if not getattr(rev, "changes", None):      # the AI said there is nothing to change
        return None
    new = {"title": rev.title, "description": rev.description, "expected_impact": rev.expected_impact}
    if all((new[f] or "").strip() == (getattr(idea, f) or "").strip() for f in TEXT_FIELDS):
        return None
    v = IdeaVersion(idea_id=idea.id, version=_next_version(db, idea.id), based_on=current.version,
                    source="ai", status="proposed",
                    change_summary=getattr(rev, "change_summary", "") or "AI-suggested improvement",
                    changes=[c.model_dump() for c in getattr(rev, "changes", [])], created_by=actor, **new)
    db.add(v)
    db.flush()
    audit(db, idea.id, actor, "version_proposed", version=v.version, based_on=current.version,
          playbook="improve-idea", playbook_version=playbook_version)
    notify(db, idea.id, f"AI suggested an improved v{v.version} of {idea.id} '{idea.title}': "
                        f"{v.change_summary}. Review it before it replaces the current text.")
    return v


def improve_and_save(db, idea_id: str, actor: str, role: str) -> dict:
    """Ask the AI for a preview on demand."""
    if role in DECIDER_ROLES:
        raise PermissionError("Only authors or contributors can request an improvement.")
    idea = _get(db, idea_id)
    _can_decide(idea, actor, role)
    if idea.status not in EDITABLE_STATUSES:
        raise WorkflowError(f"Ideas can be revised only while Submitted or Needs Revision (now {idea.status}).")
    pending = _open_proposal(db, idea_id)
    if pending:
        return {"created": False, "reason": "a proposal is already waiting for review",
                "proposal": _version_dict(pending)}
    ev = latest_evaluation(db, idea_id, idea.current_version or 1)
    sug, ver = run_playbook("improve-idea", {"idea": _payload(idea),
                                             "evaluation": ({"scores": ev.effective_scores,
                                                             "recommendation": ev.recommendation,
                                                             "risk_flags": ev.risk_flags} if ev else None)})
    v = propose_version(db, idea, sug, ver)
    return {"created": v is not None, "reason": None if v else "the AI found nothing to change",
            "proposal": _version_dict(v) if v else None,
            "suggestions": sug.model_dump(exclude={"suggested_revision"})}


def record_human_version(db, idea, fields: dict, author: str):
    """A contributor's edit becomes a new accepted version. Returns None if nothing changed."""
    ensure_v1(db, idea)
    new = {f: (fields.get(f) or getattr(idea, f) or "") for f in TEXT_FIELDS}
    changes = [{"field": f, "before": getattr(idea, f) or "", "after": new[f], "reason": f"edited by {author}"}
               for f in TEXT_FIELDS if new[f] != (getattr(idea, f) or "")]
    department = fields.get("department")
    if department is not None and department != idea.department:
        changes.append({"field": "department", "before": idea.department or "", "after": department,
                        "reason": f"edited by {author}"})
        idea.department = department
    if not changes:
        return None
    pending = _open_proposal(db, idea.id)
    if pending:                                   # a human rewrite supersedes the AI's pending one
        pending.status = "rejected"
        audit(db, idea.id, author, "version_rejected", version=pending.version, reason="superseded by a human edit")
    v = IdeaVersion(idea_id=idea.id, version=_next_version(db, idea.id), based_on=idea.current_version or 1,
                    source="employee", status="accepted", change_summary=f"Edited by {author}",
                    changes=changes, created_by=author, **new)
    db.add(v)
    for f, val in new.items():
        setattr(idea, f, val)
    idea.current_version = v.version
    db.flush()
    audit(db, idea.id, author, "revised", version=v.version, fields=[c["field"] for c in changes])
    return v


def list_versions(db, idea_id: str) -> list[dict]:
    idea = _get(db, idea_id)
    ensure_v1(db, idea)
    out = []
    for v in db.query(IdeaVersion).filter_by(idea_id=idea_id, status="accepted").order_by(IdeaVersion.version):
        ev = (db.query(Evaluation).filter_by(idea_id=idea_id, idea_version=v.version)
              .order_by(Evaluation.version.desc()).first())
        out.append({**_version_dict(v), "overall_score": ev.overall if ev else None,   # "v1 3.2 -> v2 3.9"
                    "is_current": v.version == idea.current_version})
    return out


def get_version(db, idea_id: str, version: int) -> dict:
    _get(db, idea_id)
    v = _version_row(db, idea_id, version)
    ev = (db.query(Evaluation).filter_by(idea_id=idea_id, idea_version=version)
          .order_by(Evaluation.version.desc()).first())
    return {**_version_dict(v), "evaluation": evaluation_view(ev) if ev else None}


def _can_decide(idea, actor: str, role: str) -> None:
    if role in DECIDER_ROLES or actor == idea.submitter or actor in (idea.contributors or []):
        return
    raise PermissionError("Only the author, a contributor, or an admin can decide on a version.")


def accept_version(db, idea_id: str, version: int, actor: str, role: str) -> dict:
    idea = _get(db, idea_id)
    _can_decide(idea, actor, role)
    if idea.status not in EDITABLE_STATUSES:
        raise WorkflowError(f"Ideas can be revised only while Submitted or Needs Revision (now {idea.status}).")
    v = _version_row(db, idea_id, version)
    if v.status != "proposed" or v.based_on != (idea.current_version or 1):
        raise WorkflowError("This preview is no longer available for the current idea version.")
    old = idea.current_version or 1
    before = latest_evaluation(db, idea_id)
    v.status = "accepted"
    idea.title, idea.description, idea.expected_impact = v.title, v.description, v.expected_impact
    idea.current_version = v.version
    db.flush()
    audit(db, idea_id, actor, "version_accepted", version=v.version, replaced=old, role=role)
    if idea.status == "Needs Revision":
        _move(db, idea, "Re-submitted", actor, f"resubmitted with v{v.version}")
    accepted = _version_dict(v)
    before_score = before.overall if before else None
    db.commit()
    analysis = _run_ai_analysis(db, idea_id, trigger="version_accepted")
    after = analysis["evaluation"]["overall"] if analysis["evaluation"] else None
    return {"accepted": accepted, "before": before_score, "after": after,
            "delta": round(after - before_score, 2) if after is not None and before_score is not None else None,
            **analysis}

def reject_version(db, idea_id: str, version: int, actor: str, role: str, reason: str = "") -> dict:
    idea = _get(db, idea_id)
    _can_decide(idea, actor, role)
    v = _version_row(db, idea_id, version)
    if v.status != "proposed":
        raise WorkflowError(f"v{version} is {v.status}; only proposed versions can be rejected.")
    v.status = "rejected"
    audit(db, idea_id, actor, "version_rejected", version=v.version, reason=reason, role=role)
    return {"rejected": _version_dict(v), "current_version": idea.current_version}