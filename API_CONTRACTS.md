# IdeaPool API contracts

The React development server proxies requests to FastAPI. All paths below use the `/api/idealoop` prefix. JSON request and response bodies are used unless indicated. FastAPI publishes the full route schema at `/docs`.

## Accounts and organization data

| Method and path | Contract |
| --- | --- |
| `POST /auth/login` | Accepts `email` and `password`; returns a public user profile after verifying a database password hash. The environment-configured initial Admin is provisioned into the user table during startup. |
| `GET /admin/users?actor={email}&role=committee` | Lists accounts without returning password hashes. |
| `POST /admin/users` | Creates an employee account from `name`, `email`, `department`, `password`, `actor`, and `role`. The password is hashed before persistence. |
| `PUT /admin/users/{id}` | Updates an employee's name and department. Email is immutable because idea and collaboration history currently refers to accounts by email. |
| `DELETE /admin/users/{id}?actor={email}&role=committee` | Deletes an employee account. The environment-managed Admin cannot be deleted. |
| `GET /admin/projects?actor={email}&role=committee` | Lists organization projects from the database. |
| `POST /admin/projects` | Creates a project from `name`, `actor`, and `role`. |
| `PUT /admin/projects/{id}` | Renames a project. |
| `DELETE /admin/projects/{id}?actor={email}&role=committee` | Deletes a project. |

## Database schema

The application stores data in the following SQLite tables (the `il_` prefix is part of each table name). `PK` marks a primary key; `FK` identifies a foreign key. JSON columns store structured values.

| Table | Columns |
| --- | --- |
| `il_user` | `id` (PK), `name`, `email` (unique), `department`, `password_hash`, `role`, `is_bootstrap`, `created_at` |
| `il_project` | `id` (PK), `name` (unique), `created_at` |
| `il_idea` | `id` (PK), `title`, `department`, `description`, `expected_impact`, `submitter`, `status`, `is_initiative`, `parent_id` (FK to `il_idea.id`), `contributors`, `owner`, `created_at`, `current_version` |
| `il_implementation_progress` | `idea_id` (PK, FK to `il_idea.id`), `stage` (Design, Development, Testing, Maintenance, or Live) |
| `il_collaboration` | `id` (PK), `target_id`, `requester`, `recipient`, `source`, `ai_draft`, `custom_draft`, `status`, `revision`, `idea_id`, `created_at` |
| `il_evaluation` | `id` (PK), `idea_id` (FK to `il_idea.id`), `version`, `trigger`, `idea_snapshot`, `scores`, `effective_scores`, `overall`, `recommendation`, `risk_flags`, `suggestions`, `playbook_version`, `created_at`, `idea_version` |
| `il_idea_version` | `id` (PK), `idea_id` (FK to `il_idea.id`), `version`, `based_on`, `title`, `description`, `expected_impact`, `change_summary`, `changes`, `created_by`, `created_at`, `status`, `source` (unique with `idea_id` and `version`) |
| `il_score_override` | `id` (PK), `evaluation_id` (FK to `il_evaluation.id`), `criterion`, `old_score`, `new_score`, `reason`, `reviewer`, `created_at` |
| `il_link` | `id` (PK), `idea_a` and `idea_b` (FK to `il_idea.id`), `relation`, `explanation`, `source` |
| `il_merge_proposal` | `id` (PK), `child_ids`, `parent_title`, `parent_summary`, `why`, `status`, `created_at` |
| `il_comment` | `id` (PK), `idea_id` (FK to `il_idea.id`), `parent_comment_id` (FK to `il_comment.id`), `author`, `role`, `body`, `created_at` |
| `il_milestone` | `id` (PK), `idea_id` (FK to `il_idea.id`), `title`, `due_in_weeks`, `done_when`, `done` |
| `il_status_update` | `id` (PK), `idea_id` (FK to `il_idea.id`), `author`, `body`, `created_at` |
| `il_impact` | `id` (PK), `idea_id` (FK to `il_idea.id`), `metric`, `planned`, `realised`, `basis`, `baseline`, `measurement` |
| `il_audit` | `id` (PK), `idea_id`, `actor`, `action`, `detail`, `created_at` |
| `il_notification` | `id` (PK), `channel`, `message`, `idea_id`, `created_at` |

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
| `GET /collabs?actor={actor}&role={role}` | Returns invitations for the participant, or the Admin queue for the committee role. Each row has a `reference`, `target_ids`, `source_ideas` (title, author, optional ID), and `invitations` with `actor`, `role`, and `status`. Roles are initiator, contributor, and admin. Statuses are accepted, awaiting_response, and declined. |
| `POST /collabs/{id}/respond` | Accepts `actor`, `role`, current `revision`, and `action` of `suggest`, `approve`, or `decline`. Suggesting a custom `draft` records acceptance by its author and resets all other approvals. |
| `GET /notifications` | Participants and the committee role receive their Collabs alerts with the invitation ID. |

Matching runs when the user submits. Collaboration matching can offer distinct ideas with related scope, while ordinary duplicate checks use the stricter rule. The invitation endpoint reuses the same eligibility check. The pending-match prompt allows independent submission or a collaboration request. The initiator starts as Accepted. The collaboration remains pending until all contributors and Admin accept the same revision. The final acceptance creates one `COLLAB-...` idea in Approved state with all participants credited. The pending source records become Collabed and link to the shared idea. The initiator proposal stays inside Collabs. At startup, eligible pending originals from older finalized collaborations are reconciled when the saved shared idea is already approved or in execution. An earlier legacy collaboration can retain its Submitted state. Shared idea progress is editable by its contributors, and the detail page displays its shared audit activity.

## Implementation progress

`PUT /ideas/{id}/progress` accepts `actor` and `stage`. The stage must be one of Design, Development, Testing, Maintenance, or Live. Only the current stage is stored; no progress percentages are calculated or returned.

## Errors and identity

Errors use `detail`. Typical statuses are 400 for a rejected workflow action or stale revision, 401 for invalid credentials, 403 for a disallowed participant, 404 for a missing record, 422 for invalid input, and 502 when AI generation fails. Actors and roles remain caller-supplied and are not production authorization.

## Notification filters

`GET /api/idealoop/notifications` returns a `kind` for each event: `review_alert`, `submission`, `status`, `collaboration`, `implementation`, `ai`, or `idea`. The frontend filters the returned inbox by kind and searches messages and idea or collaboration IDs. The existing actor and role visibility rules apply.

Notification events also include `idea_status` for idea-linked notices. Submission and workflow events use the status recorded by the event. Other idea notices use the current idea status. The Notifications page groups collaboration notices separately using `collab_id`.
