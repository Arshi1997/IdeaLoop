# IdeaLoop implementation progress

## Current phase

Frontend and backend changes for the submission and collaboration flows are implemented. The production frontend build and isolated backend workflow checks passed. Live API, database, browser, and model-provider testing remains the next phase.

| Requirement | Status | Evidence or next step |
| --- | --- | --- |
| Inventory existing frontend and backend flows | Verified | Inspected the submission, Collabs, notifications, and admin review entry points. Preserved existing UI edits. |
| Check the author's ideas before searching other accounts | Verified | Isolated backend check confirmed `own_duplicate` also blocks `confirm_new`. |
| Save submissions that match another author's approved idea | Verified | Isolated backend check confirmed the new idea is saved and an Admin alert is queued. |
| Offer collaboration for similar pending ideas | Verified | Isolated backend check confirmed the pending-match response saves no idea. |
| Generate a combined AI draft and notify invited authors and Admin | Implemented | Invite route assembles all selected idea texts, calls the combine playbook, and exposes alerts. Needs live provider and database testing. |
| Offer AI and custom combined drafts | Implemented | Both options are present in Collabs. Editing the custom draft clears earlier choices and approvals. Needs browser validation. |
| Require every invited author and Admin to approve before activation | Verified | Isolated three-user check confirmed the first approval saves no idea, the final approval credits all three users, and repeated approval creates no second idea. |
| Use Admin's approve/reject workflow for ordinary ideas | Implemented | Admin details link approved matches for ordinary ideas. Collabs has its own Admin approval. Needs live review test. |
| Connect the frontend submission, Collabs, and Notifications views | Implemented | Production build passed. Full browser workflow is pending. |
| Maintain API contracts and setup/demo instructions | Implemented | API_CONTRACTS.md, README.md, and .env.example cover the current flows and provider setup. |
| Live end-to-end verification | Blocked | This environment has no FastAPI, SQLAlchemy, or Agno. Requirements install could not resolve agent-detector==2.0.0. |

## Score display and action feedback

| Requirement | Status | Evidence or next step |
| --- | --- | --- |
| Remove the manual Re-run Evaluation action | Implemented | Button and manual API route removed. Failed initial analysis retains Retry AI Analysis. Frontend build and Python compilation passed. |
| Show AI and Admin scores separately | Implemented | Idea details and lists display each score independently. Admin Score shows Pending until an override is saved. Browser check pending. |
| Rank by the final saved score | Verified | Isolated JavaScript check covered saved-score precedence, zero, AI fallback, and unscored entries. |
| Remove AI improvement from Admin | Implemented | Admin UI and API request guard updated. Browser and live authorization checks pending. |
| Remove the Version History tab | Implemented | Tab and panel removed. Existing versions are retained for the idea workflow. |
| Show asynchronous action feedback | Verified | Isolated request-tracker check covered concurrent requests, failure cleanup, and silent typing checks. Frontend built successfully. Browser check pending. |

## Resume here

1. Preserve the current working tree. The UI edits in App.css, Header.jsx, index.css, MainLayout.css, and the login files predate this change.
2. Use an environment with the project requirements and an active provider configuration. Start both services using README.md.
3. Run the demonstrations in README.md with three employee accounts and one admin account. Confirm real persistence, per-user inbox visibility, group draft selection and approval, and separate Admin decisions.
4. Update this file with concrete evidence for each end-to-end check. Keep any untested subflows at Implemented or Blocked.

## Collaboration invitation approvals

| Requirement | Status | Evidence |
| --- | --- | --- |
| Submit-only matching and independent submission | Implemented | Removed typing-time match requests. Submit offers collaboration or independent submission. Build passed. |
| Separate participant and Admin invitations, maximum three users | Verified | Isolated backend check covered the limit, separate responses, and custom revision reset. Live inbox and browser tests are pending. |
| Create one central approved idea after all approvals | Verified | Isolated backend check covered Admin approval, contributor credit, and rejection of a repeat approval. |
| Shared implementation tracking and activity | Implemented | Added contributor access to stage editing and a shared activity log. Needs live persistence and browser testing. |

## Pending collaboration matching regression

| Requirement | Status | Evidence |
| --- | --- | --- |
| Offer collaboration for distinct but related pending ideas | Verified | Isolated regression check surfaced the three reported database titles with a stubbed AI classification and with AI unavailable. Strict duplicate checking remained separate. |
| Show the prompt only on submission and reuse eligibility for invitations | Implemented | Submit and invite use the collaboration matcher. No typing-time prompt is wired. Browser and live model checks pending. |

## Collabs list and source idea lifecycle

| Requirement | Status | Evidence |
| --- | --- | --- |
| Open Collabs as a list with the combined proposal and up to three source columns | Implemented | List-first layout with View and back navigation. Browser check pending. |
| Mark pending originals Collabed after final approval | Verified | Isolated backend test confirmed the original is unchanged before Admin approval and then linked to the shared idea. |
| List the combined idea in Collabs and keep implementation accessible from its details | Implemented | Normal idea lists exclude Collabs records. The Collabs card opens the shared tracking route. Browser check pending. |

## Existing Collabed source repair

| Requirement | Status | Evidence |
| --- | --- | --- |
| Display Collabed for legacy pending originals linked to an approved collaboration | Implemented | Startup reconciliation updates eligible originals using persisted source IDs and owners. My Ideas refreshes on entry. Live database verification pending. |
| Simplify the Collabs list to idea, status, and View | Implemented | Source ideas remain available inside the collaboration detail. |

- **Implemented:** Track implementation opens the standard unfiltered Progress Tracking route. The list includes ordinary projects and eligible collaborations for the viewer.

- **Verified in isolation:** The Progress Tracking backend collection includes all eligible ordinary projects, restricts shared projects to contributors or Admin, and excludes ideas outside implementation. Both frontend links use the same list and API. Live API and browser verification remain pending.
