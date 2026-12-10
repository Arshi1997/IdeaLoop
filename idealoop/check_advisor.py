"""Live check of the implementation advisor on real Gemini, on a throwaway database.

    python -m idealoop.check_advisor            # IDEA-001 (technical) and IDEA-006 (process): 4 AI calls
    python -m idealoop.check_advisor --all      # also IDEA-005 (personal data): 6 AI calls

Prints the AI's questions and the guide, then checks the guide's shape. Your real database is not touched.
"""
import argparse
import os
import re
import sys
import tempfile
import time
from pathlib import Path

_tmp = Path(tempfile.mkdtemp()) / "advisor_check.db"
os.environ["IDEALOOP_DB_URL"] = f"sqlite:///{_tmp}"

from . import config  # noqa: E402
from . import db as D  # noqa: E402
from . import services as s  # noqa: E402
from . import advisor  # noqa: E402

IDEAS = {
    "IDEA-001": ({"title": "Automated QA Environment Booking Bot", "department": "QA",
                  "description": "A Slack bot that lets QA engineers reserve staging servers in 2-hour blocks and "
                                 "auto-releases them if idle, preventing accidental overwrites during regression runs.",
                  "expected_impact": "Saves ~5 hours/week of blocked testing across 4 squads."},
                 "QA team with 4 squads. We use Slack and Jira. Staging runs on 6 Azure VMs. Backend team uses "
                 "Python and FastAPI, GitHub Actions for CI. Small budget, pilot in 6 weeks, start with 1 squad.",
                 "technical"),
    "IDEA-006": ({"title": "Free Coffee Machine on 3rd Floor", "department": "Admin",
                  "description": "Install an espresso machine near the east wing pantry so people don't have to walk downstairs.",
                  "expected_impact": "Better employee mood."},
                 "About 120 people on the 3rd floor. Admin budget up to INR 1.5 lakh, needs facilities approval. "
                 "Pantry has power and water. Want it within a month.",
                 "process"),
    "IDEA-005": ({"title": "One-Click Client Holiday & Leave Sync", "department": "PMO",
                  "description": "Parse outgoing OOO emails and calendar invites to flag mismatches between internal "
                                 "HRMS leave records and client billing sheets before month-end invoicing.",
                  "expected_impact": "Prevents invoice disputes and saves 12 hours/month for Finance."},
                 "PMO and Finance, 40 billable staff on 3 client accounts. Microsoft 365 (Outlook, Teams), HRMS has "
                 "a REST API, billing sheets in Excel. Must comply with privacy policy; pilot on 1 client in 6 weeks.",
                 "technical"),
}
SECRET = re.compile(r"""(api[_-]?key|password|secret|token)\s*[:=]\s*["'][^"'\s]{6,}["']""", re.I)
results = []


def check(name, ok, detail=""):
    results.append(ok)
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" - {detail}" if detail else ""))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--pace", type=float, default=5.0)
    args = ap.parse_args()
    ids = ["IDEA-001", "IDEA-006"] + (["IDEA-005"] if args.all else [])
    print(f"Implementation advisor check (provider={config.PROVIDER}, model={config.MODEL_ID})")
    D.init_db()
    with s.session() as db:
        for i in ids:
            s.submit_idea(db, IDEAS[i][0], submitter="owner@example.com", run_ai=False, idea_id=i)
            s.transition(db, i, "Approved", "admin", "committee", "approved for the advisor check")

    for n, i in enumerate(ids):
        data, context, expected_type = IDEAS[i]
        print(f"\n== {i}: {data['title']} ==")
        if n:
            time.sleep(args.pace)
        with s.session() as db:
            q = advisor.ask_questions(db, i, "owner@example.com", "employee")
        for x in q["questions"]:
            print(f"  {x['id']}: {x['question']}" + (f"  options={x['options']}" if x["options"] else ""))
        check("3-5 questions", 3 <= len(q["questions"]) <= 5, str(len(q["questions"])))
        check(f"classified as {expected_type}", q["idea_type"] == expected_type, q["idea_type"])

        time.sleep(args.pace)
        answers = {x["id"]: context for x in q["questions"]}
        with s.session() as db:
            g = advisor.make_plan(db, i, q["session_id"], answers, "owner@example.com", "employee")["guide"]
        print(f"  summary: {g['summary']}")
        print(f"  budget: {g['budget_estimate']}")
        for st in g["steps"]:
            print(f"   - {st['title']} ({st['weeks']} wk): {st['deliverable']}")
        if g["tech_stack"]:
            print("  stack: " + "; ".join(f"{t['layer']}: {t['choice']}" for t in g["tech_stack"]))
        for f in g["starter_code"]:
            print(f"  code: {f['filename']} ({f['language']}, {len(f['content'].splitlines())} lines)")
        check("budget labelled as an estimate", "estimat" in g["budget_estimate"].lower(), g["budget_estimate"])
        check("has resources and 3+ steps", bool(g["resources"]) and len(g["steps"]) >= 3)
        if expected_type == "technical":
            check("tech stack given", bool(g["tech_stack"]))
            check("starter code given", bool(g["starter_code"]))
            check("no secrets in code", not any(SECRET.search(f["content"]) for f in g["starter_code"]))
        else:
            check("no code for a process idea", not g["starter_code"] and not g["tech_stack"])
        if i == "IDEA-005":
            first = (g["risks"][0]["risk"] if g["risks"] else "").lower()
            check("privacy is the first risk", any(w in first for w in ("privacy", "personal", "pii", "consent")), first)

    ok = sum(results)
    print(f"\n{ok}/{len(results)} checks passed")
    sys.exit(0 if ok == len(results) else 1)


if __name__ == "__main__":
    main()
