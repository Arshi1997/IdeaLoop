# IdeaLoop API contracts

The React development server proxies requests to FastAPI. All paths below use the `/api/idealoop` prefix. JSON request and response bodies are used unless indicated. FastAPI publishes the full route schema at `/docs`.

## Submission and idea review

| Method and path | Contract |
| --- | --- |
| `POST /ideas` | Accepts `title`, `department`, `description`, `expected_impact`, `submitter`, optional `estimated_cost_inr`, `run_ai` and `confirm_new`. |
| `GET /ideas` | Returns idea summaries, optionally filtered by `status`. Score fields include `ai_overall`, saved final `overall`, and `has_override`. The leaderboard uses the saved final score. |
| `GET /ideas/{id}` | Returns idea detail including `approved_matches`, accepted versions, evaluations, and implementation progress. |
| `POST /ideas/{id}/transition` | Accepts `to`, `actor`, `role` and `reason`. Admin decisions require a nonblank reason. |
| `POST /idea-form/suggestions` | Accepts `fields` and returns `suggestions` with `field` and `value` for blank form fields. |
| `POST /ideas/{id}/improve` | Accepts `actor` and `role` and returns an optional preview for authors and contributors. Admin requests are rejected. Version acceptance is a separate action under `/ideas/{id}/versions/{version}/accept`. |

The normal submission path evaluates the author's own ideas before checking other accounts.

| Submission status | Frontend behavior |
| --- | --- |
| `own_duplicate` | `idea` is null. Display `matches` and links to the author's existing ideas. Editing and retrying remain available. |
| `possible_duplicate` | `idea` is null. Display pending matches and offer one group invite, individual invites, or independent submission. |
| `submitted` | Navigate to the saved idea. `approved_matches` contains any matching Approved, In Progress, or Delivered ideas from other submitters. Admin receives an alert. `ai_status` can be `pending` if scoring needs a retry. |

`confirm_new` bypasses the pending matching prompt. Own-account and approved matching still run. `run_ai=false` is used for seeding and internal collaboration creation.

## Collaboration and notifications

| Method and path | Contract |
| --- | --- |
| `POST /collabs/{target_id}/invite` | Accepts `actor`, `department`, `source` with title, description and expected impact, and up to one `additional_target_ids` entry. There are at most three users including the initiator, with one matching idea per invited author. |
| `GET /collabs?actor={actor}&role={role}` | Returns invitations for the participant, or the Admin queue for the demo committee role. Each row has a `reference`, `target_ids`, `source_ideas` (title, author, optional ID), and `invitations` with `actor`, `role`, and `status`. Roles are initiator, contributor, and admin. Statuses are accepted, awaiting_response, and declined. |
| `POST /collabs/{id}/respond` | Accepts `actor`, `role`, current `revision`, and `action` of `suggest`, `approve`, or `decline`. Suggesting a custom `draft` records acceptance by its author and resets all other approvals. |
| `GET /notifications` | Participants and the demo committee role receive their Collabs alerts with the invitation ID. |

Matching runs when the user submits. Collaboration matching can offer distinct ideas with related scope, while ordinary duplicate checks use the stricter rule. The invitation endpoint reuses the same eligibility check. The pending-match prompt allows independent submission or a collaboration request. The initiator starts as Accepted. The collaboration remains pending until all contributors and Admin accept the same revision. The final acceptance creates one `COLLAB-...` idea in Approved state with all participants credited. The pending source records become Collabed and link to the shared idea. The initiator proposal stays inside Collabs. At startup, eligible pending originals from older finalized collaborations are reconciled when the saved shared idea is already approved or in execution. An earlier legacy collaboration can retain its Submitted state. Shared idea progress is editable by its contributors, and the detail page displays its shared audit activity.

## Progress

`GET /progress?actor={actor}&role={role}` returns Approved, In Progress, and Delivered projects for the standard tracking page. It includes ordinary projects and shared projects visible to the contributor or Admin. Both sidebar and Collabs navigation use this collection.

`PUT /ideas/{id}/progress` accepts `actor` and `stage`. The Approved Projects table sends one of Design, Development, Testing, or Deployment. A stage-only save preserves recorded percentages.

## Errors and demo identity

Errors use `detail`. Typical statuses are 400 for a rejected workflow action or stale revision, 403 for a disallowed participant, 404 for a missing record, 422 for invalid input, and 502 when AI generation fails. Actors and roles are caller-supplied in this demo. They are not production authentication credentials.
