# IdeaPool

IdeaPool is an AI-powered ideathon platform. Employees submit and collaborate on ideas, and administrators review proposals and track delivery.

## Local setup and run (Windows)

You need Python, Node.js with npm, and an API key for the selected AI provider. The commands below use Command Prompt and start both the FastAPI backend and Vite frontend.

```cmd
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirement.txt
if not exist .env copy .env.example .env
```

Edit `.env` and set `GEMINI_API_KEY`. Gemini is the default provider; `IDEALOOP_MODEL` is optional. Alternatively, set `IDEALOOP_PROVIDER=groq` with `GROQ_API_KEY`, or use `IDEALOOP_PROVIDER=ollama` with a locally running Ollama model. Set `IDEALOOP_ADMIN_EMAIL` and `IDEALOOP_ADMIN_PASSWORD` to provision the initial Admin account. SMTP settings are optional and only needed for email delivery. Do not commit `.env` or API keys.

Start the backend from the repository root:

```cmd
python main.py
```

The backend uses `idealoop\idealoop.db` by default. On a fresh setup, it creates the database schema without seeding demo ideas. To use another database, set `IDEALOOP_DB_URL` in `.env`.

Open a second Command Prompt at the repository root and start the frontend:

```cmd
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. The development proxy targets `http://127.0.0.1:8000`. The API docs are available at [localhost:8000/docs](http://127.0.0.1:8000/docs). Restart the backend after pulling backend changes.

## Initial Admin access

Optional display values are `IDEALOOP_ADMIN_NAME` and `IDEALOOP_ADMIN_DEPARTMENT`. All user accounts and organization projects are stored in the backend database; user passwords are stored as salted hashes. Existing browser-local account/project data is not imported, per the fresh-start choice. The application still uses caller-supplied roles for API requests; production deployments require server-managed sessions and authorization.

See [API contracts](API_CONTRACTS.md) for integration and [implementation progress](IMPLEMENTATION_PROGRESS.md) for verification and handoff.

### Demonstrate notification filters

Open Notifications as an admin or user with recent activity. Select an idea status or Collab Requests, or search by message text, idea ID, or collaboration ID. Select the active filter again to clear it. The count shows how many updates match.
