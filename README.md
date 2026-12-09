# IdeaLoop

IdeaLoop is an AI-powered ideathon platform. Employees submit and collaborate on ideas, and administrators review proposals and track delivery.

## Run locally on Windows

You need Python with the dependencies supported by the configured package index, Node.js, npm, and a model provider account. Run these commands from the repository root in Command Prompt.

```cmd
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirement.txt
copy .env.example .env
```

Set the provider and model in `.env`. For Gemini, set `IDEALOOP_PROVIDER=gemini`, `GEMINI_API_KEY`, and optionally `IDEALOOP_MODEL` to a model available to your account. The application uses a local SQLite database by default. Set `IDEALOOP_DB_URL` to use another configured database.

```cmd
python main.py
```

Open a second Command Prompt from the repository root.

```cmd
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. The development proxy targets `http://127.0.0.1:8000`. The API docs are available at [localhost:8000/docs](http://127.0.0.1:8000/docs). Restart the backend after pulling backend changes.

## Demonstration

1. Sign in as a user. Submit an idea, try **Fill empty fields with AI**, and review the generated values. Submit a near-identical idea under the same account to see the existing idea warning.
2. Submit a similar idea from a second account. Verify the match prompt appears after Submit. Choose **No, submit my own idea** to demonstrate independent submission. To demonstrate collaboration, use a different unsaved submission, select one or two matched ideas, and choose **Yes, submit collaboration request**.
3. Open **Collabs** from each account and verify that the initiator is Accepted and the invited contributors and Admin are Awaiting response. Each contributor and Admin accepts the current proposal. A proposed custom draft requires fresh approval from the others.
4. Verify that the last required approval creates one approved shared idea. Open its activity log and update its implementation stage as a contributor.
5. Submit a similar idea from another account after the first is approved. It should be saved as a separate submission. The administrator should receive a notification and see linked approved matches in the idea details.
6. From **Progress Tracking**, select a stage on an approved project you own and save the row. Refresh to confirm the stage persists.

Demo accounts are in `frontend/src/data/sampleUsers.js`. For a third employee account, use **People & Projects** as Admin. Use the same browser origin for accounts created in the demo, since they are stored locally. The demo frontend uses browser session storage, and the API uses caller-supplied roles and actors. A production deployment requires server-managed identities and authorization.

See [API contracts](API_CONTRACTS.md) for integration and [implementation progress](IMPLEMENTATION_PROGRESS.md) for verification and handoff.
