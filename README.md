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

## Initial Admin access

Set `IDEALOOP_ADMIN_EMAIL` and `IDEALOOP_ADMIN_PASSWORD` in the backend `.env` file to provision the initial Admin account in SQLite. Optional display values are `IDEALOOP_ADMIN_NAME` and `IDEALOOP_ADMIN_DEPARTMENT`. All user accounts and organization projects are stored in the backend database; user passwords are stored as salted hashes. Existing browser-local account/project data is not imported, per the fresh-start choice. The application still uses caller-supplied roles for API requests; production deployments require server-managed sessions and authorization.

See [API contracts](API_CONTRACTS.md) for integration and [implementation progress](IMPLEMENTATION_PROGRESS.md) for verification and handoff.
