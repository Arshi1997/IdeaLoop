"""End-to-end test of the duplicate-first submit flow, through the real API and the real AI.

Uses a throwaway SQLite database, so your real data is never touched.

Run from the folder that contains your package:
    python check-duplicate-flow.py

Needs: pip install httpx   (for FastAPI's TestClient)
Uses about 6-8 AI calls in total.
"""
import os
import sys
import tempfile
from pathlib import Path

# Point the app at a temporary database BEFORE anything imports config / db.
_tmp = Path(tempfile.mkdtemp()) / "dupcheck.db"
os.environ["IDEALOOP_DB_URL"] = f"sqlite:///{_tmp}"

import importlib  # noqa: E402

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

# Name of your routes module (the file with `router = APIRouter(prefix="/api/idealoop")`).
API_MODULE = "api"

api = importlib.import_module(f"idealoop.{API_MODULE}")
from idealoop import config  # noqa: E402
from idealoop.schemas import LINK_RELATIONS  # noqa: E402

app = FastAPI()
app.include_router(api.router)
client = TestClient(app)
BASE = "/api/idealoop"

EXISTING = {
    "title": "Automated invoice matching with OCR",
    "department": "Finance",
    "description": "Use OCR to read supplier invoices and automatically match them to purchase orders "
                   "and goods receipts, so the AP team stops matching thousands of invoices by hand each month.",
    "expected_impact": "Cut manual invoice processing time by 60%.",
}
DUPLICATE = {
    "title": "Auto-match supplier invoices to POs using OCR",
    "department": "Finance",
    "description": "Scan incoming supplier invoices with OCR and match them against purchase orders and "
                   "receipts automatically. Today accounts payable does this matching manually.",
    "expected_impact": "Save most of the time AP spends on manual invoice matching.",
}
UNRELATED = {
    "title": "Bike-to-work shower facilities",
    "department": "Facilities",
    "description": "Add two showers and secure bike racks at the Pune office so more staff can cycle to work.",
    "expected_impact": "Encourage 50+ employees to cycle; supports wellbeing goals.",
}

results = []


def check(name, ok, detail=""):
    results.append(ok)
    print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f" - {detail}" if detail else ""))
    return ok


def post(path, body):
    r = client.post(BASE + path, json=body)
    if r.status_code != 200:
        print(f"       HTTP {r.status_code}: {r.text[:300]}")
    return r


def idea_count():
    return len(client.get(BASE + "/ideas").json())


def main():
    print(f"Duplicate-flow test  (provider={config.PROVIDER}, model={config.MODEL_ID}, db={_tmp})")
    print(f"LINK_RELATIONS (what counts as 'already exists'): {sorted(LINK_RELATIONS)}\n")

    # 1. Seed an existing idea without AI (cheap).
    r = post("/ideas", {**EXISTING, "submitter": "ravi", "run_ai": False})
    if not check("Seed existing idea", r.status_code == 200 and r.json().get("status") == "submitted"):
        sys.exit(1)
    existing_id = r.json()["idea"]["id"]
    before = idea_count()

    # 2. Submit a near-duplicate: should be flagged, nothing saved.
    r = post("/ideas", {**DUPLICATE, "submitter": "asha"})
    body = r.json() if r.status_code == 200 else {}
    flagged = body.get("status") == "possible_duplicate"
    check("Near-duplicate is flagged", flagged, f"status={body.get('status')!r}")
    if flagged:
        m = body["matches"]
        check("Match points to the existing idea", any(x["id"] == existing_id for x in m),
              "; ".join(f"{x['id']} {x['relation']} sim={x['similarity']}" for x in m))
        check("Message shown to user", bool(body.get("message")), body.get("message", ""))
        check("Response says nothing was saved", body.get("idea") is None)
    else:
        print("       Detect-overlaps did not judge it a duplicate. Check LINK_RELATIONS and the "
              "detect-overlaps playbook; the pairs it returned are in the audit trail if it was saved.")
    check("No idea saved while flagged", idea_count() == before, f"ideas: {before} -> {idea_count()}")

    # 3. Both users choose a draft before only the recipient can submit it.
    invite = post(f"/collabs/{existing_id}/invite", {"actor": "asha", "department": "Finance",
                  "source": {key: DUPLICATE[key] for key in ("title", "description", "expected_impact")}})
    if check("Collaboration invitation created", invite.status_code == 200):
        collab = invite.json()
        path = f"/collabs/{collab['id']}/respond"
        check("Invite creates no idea", idea_count() == before)
        for actor in ("asha", "ravi"):
            collab = post(path, {"actor": actor, "revision": collab["revision"], "action": "ai"}).json()
        approve = {"revision": collab["revision"], "action": "approve"}
        challenge = client.post(BASE + path, json={**approve, "actor": "asha"})
        check("Requester cannot submit the combined idea", challenge.status_code == 403)
        check("Votes alone create no idea", idea_count() == before)
        final = post(path, {**approve, "actor": "ravi"})
        if check("Recipient approves", final.status_code == 200):
            idea = client.get(f"{BASE}/ideas/{final.json()['idea_id']}").json()["idea"]
            check("New idea is submitted and credits both users",
                  idea["status"] == "Submitted" and set(idea["contributors"]) == {"asha", "ravi"})

    # 4. Submit anyway: saved and override audited.
    r = post("/ideas", {**DUPLICATE, "submitter": "asha", "confirm_new": True})
    body = r.json() if r.status_code == 200 else {}
    check("Submit anyway saves the idea", body.get("status") == "submitted", f"status={body.get('status')!r}")
    if body.get("status") == "submitted":
        new_id = body["idea"]["id"]
        check("Saved as v1 / Submitted", body["idea"].get("status") == "Submitted")
        d = client.get(f"{BASE}/ideas/{new_id}").json()
        sub = [a for a in d["audit_trail"] if a["action"] == "submitted"]
        check("Override recorded in audit trail",
              bool(sub) and sub[0]["detail"].get("duplicate_warning_overridden") is True)
        if body.get("ai_status") == "done":
            check("Evaluation ran", bool(body["evaluation"].get("overall")), f"overall={body['evaluation'].get('overall')}")
        else:
            print(f"       (AI unavailable this run, idea kept with ai_status=pending: {body.get('ai_error')})")

    # 5. A genuinely new idea goes straight through.
    r = post("/ideas", {**UNRELATED, "submitter": "meera"})
    body = r.json() if r.status_code == 200 else {}
    check("Unrelated idea is not flagged", body.get("status") == "submitted",
          f"status={body.get('status')!r}" + (f", matches={body.get('matches')}" if body.get("matches") else ""))

    # 6. Simulated AI outage: the idea must still be saved, and a retry must complete the analysis.
    print("\n-- Simulated AI outage (no real AI calls until the retry) --")
    services = api.s
    real_run_playbook = services.run_playbook

    def ai_down(*a, **kw):
        raise RuntimeError("simulated Gemini 503: high demand")

    services.run_playbook = ai_down
    down_id = None
    try:
        r = post("/ideas", {**DUPLICATE, "title": "OCR invoice-to-PO matching for AP", "submitter": "kiran"})
        body = r.json() if r.status_code == 200 else {}
        check("Duplicate still flagged when AI is down (similarity fallback)",
              body.get("status") == "possible_duplicate",
              f"status={body.get('status')!r}; lower FALLBACK_DUPLICATE_SIMILARITY if this fails")

        before = idea_count()
        # Must not resemble any idea saved earlier in this test, or the similarity fallback
        # will (correctly) flag it as a duplicate instead of saving it.
        r = post("/ideas", {"title": "Paperless visitor sign-in kiosk",
                            "department": "Administration",
                            "description": "Replace the paper visitor register at reception with a tablet kiosk "
                                           "that prints badges and emails the host when their guest arrives.",
                            "expected_impact": "Faster check-in and a searchable visitor log for security audits.",
                            "submitter": "kiran"})
        body = r.json() if r.status_code == 200 else {}
        check("Submission succeeds while AI is down", r.status_code == 200 and body.get("status") == "submitted",
              f"HTTP {r.status_code}, status={body.get('status')!r}"
              + (f", matches={[(m['id'], m['similarity']) for m in body.get('matches', [])]}"
                 if body.get("matches") else ""))
        check("Idea is actually saved", idea_count() == before + 1)
        check("Response says AI is pending", body.get("ai_status") == "pending", f"ai_status={body.get('ai_status')!r}")
        down_id = (body.get("idea") or {}).get("id")
        if down_id:
            d = client.get(f"{BASE}/ideas/{down_id}").json()
            check("Detail view shows ai_status pending", d.get("ai_status") == "pending")
            check("Failure is audited", any(a["action"] == "ai_analysis_failed" for a in d["audit_trail"]))
            pending = [p["id"] for p in client.get(BASE + "/ai-pending").json()]
            check("Idea listed in /ai-pending", down_id in pending, f"pending={pending}")
    finally:
        services.run_playbook = real_run_playbook

    if down_id:
        r = post(f"/ideas/{down_id}/analyse", {})
        body = r.json() if r.status_code == 200 else {}
        check("Retry with AI back completes the analysis", body.get("ai_status") == "done",
              f"ai_status={body.get('ai_status')!r} {body.get('ai_error') or ''}")
        pending = [p["id"] for p in client.get(BASE + "/ai-pending").json()]
        check("Idea no longer pending after retry", down_id not in pending)

    passed = sum(results)
    print(f"\n{passed}/{len(results)} passed")
    sys.exit(0 if passed == len(results) else 1)


if __name__ == "__main__":
    main()