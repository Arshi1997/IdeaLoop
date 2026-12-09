import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLAYBOOK_DIR = HERE / "playbooks"

# Model provider: gemini (default) | ollama
# Model provider: gemini (default) | groq | ollama
PROVIDER = os.getenv("IDEALOOP_PROVIDER", "gemini").lower()

_DEFAULT_MODELS = {
    "gemini": "gemini-3.5-flash-lite",
    "groq": "llama-3.3-70b-versatile",
    "ollama": "llama3.1:8b",
}
if PROVIDER not in _DEFAULT_MODELS:
    raise ValueError(f"Unknown IDEALOOP_PROVIDER={PROVIDER!r}; use one of {list(_DEFAULT_MODELS)}")

MODEL_ID = os.getenv("IDEALOOP_MODEL", _DEFAULT_MODELS[PROVIDER])
EFFORT = os.getenv("IDEALOOP_EFFORT", "medium")

# API keys (only the active provider's key is required)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

if PROVIDER == "gemini" and not GEMINI_API_KEY:
    raise RuntimeError("Set GEMINI_API_KEY to use IDEALOOP_PROVIDER=gemini")
if PROVIDER == "groq" and not GROQ_API_KEY:
    raise RuntimeError("Set GROQ_API_KEY to use IDEALOOP_PROVIDER=groq")

# Map EFFORT to Gemini's thinking_level
GEMINI_THINKING_LEVEL = {"low": "low", "medium": "medium", "high": "high"}.get(EFFORT, "medium")

# SQLite file by default so the demo runs anywhere; point at Postgres with
# IDEALOOP_DB_URL=postgresql://user:pass@localhost:5432/postgres
DB_URL = os.getenv("IDEALOOP_DB_URL", f"sqlite:///{HERE / 'idealoop.db'}")

# Rubric weights (configurable). Keep in sync with evals/eval_set.json when you change them.
WEIGHTS = json.loads(os.getenv("IDEALOOP_WEIGHTS", "null")) or {
    "business_impact": 0.25,
    "technical_feasibility": 0.20,
    "cost_effort": 0.15,
    "innovation": 0.10,
    "clarity_completeness": 0.15,
    "scalability_reusability": 0.15,
}

SIMILAR_TOP_K = 3