# IdeaLoop AI

One agent, one playbook per function. The AI recommends; people decide; code enforces the rules.

| Function | Playbook | What the AI returns | Human checkpoint |
|---|---|---|---|
| Evaluation & scoring | `playbooks/evaluate-idea` | 4 criteria, 1-5, rationale + confidence, risk flags, recommendation | Reviewer overrides a score (logged with reason) |
| Duplicate detection | `playbooks/detect-overlaps` | Pair verdicts (duplicate / subset / complementary / related_distinct / unrelated) + merge proposal | Reviewer accepts the merge; all contributors stay credited |
| Improvement suggestions | `playbooks/improve-idea` | MVP scope, edge cases, risks, metrics, suggested rewrite | Author accepts the rewrite; idea is rescored |
| Review workflow | `playbooks/review-discussion` | Committee summary + advisory decision | Only reviewers/committee move status |
| Execution & impact | `playbooks/plan-execution` | Milestones + planned impact metrics | Owner confirms; realised impact tagged estimated or measured |

## How it fits together
- `agent.py`: `run_playbook(name, payload)` builds the agent from one `SKILL.md`: its instructions, **only** its `allowed-tools`, and its output schema (`schemas.py`). `copilot` is the same agent in chat form (AgentOS), with every playbook loaded as an Agno skill.
- `services.py`: the parts that must not depend on a model. These are the state machine, role checks, audit trail, merges, workflow notifications and the dashboard maths.
- `similarity.py`: stage 1 of duplicate detection (no LLM). Swap in pgvector here.
- `api.py`: REST endpoints under `/api/idealoop` (see `/docs`).

Status flow: `Submitted -> Under Review -> Approved | Needs Revision | Rejected`, `Approved -> In Progress -> Delivered`, `Needs Revision -> Submitted` (after revision), open ideas `-> Merged`.

## Run

```
python main.py                      # API at http://127.0.0.1:8000/docs, agent in AgentOS
```

Settings (env): `IDEALOOP_PROVIDER` selects `gemini` (default), `groq`, or `ollama`. Their default models are `gemini-3.5-flash-lite`, `llama-3.3-70b-versatile`, and `llama3.1:8b`, respectively. `IDEALOOP_MODEL` overrides the selected model; Gemini fallback models can be overridden with `IDEALOOP_FALLBACK_MODELS`. Set the matching API key for Gemini or Groq; Ollama uses a local model. `IDEALOOP_EFFORT` controls Gemini's thinking level, `IDEALOOP_DB_URL` selects the database (SQLite by default), and `IDEALOOP_WEIGHTS` overrides the scoring weights. Configure initial Admin access with `IDEALOOP_ADMIN_EMAIL` and `IDEALOOP_ADMIN_PASSWORD`.

## Changing a playbook
Edit its `SKILL.md` and bump `metadata.version`.

## Responsible AI
- Only idea text goes to the model. Submitter names are never sent; comment authors' names are sent only to the discussion summary, to attribute positions.
- Idea text and comments are treated as data, never as instructions.
- Every score comes with a rationale and a confidence level, and reviewers can override any score.
- The AI cannot approve, reject, merge or override anything. The API refuses those actions unless the role is reviewer or committee.
