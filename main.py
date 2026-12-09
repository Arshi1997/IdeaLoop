"""IdeaLoop FastAPI + AgentOS application entrypoint."""
import os

from dotenv import load_dotenv

# Load .env before importing idealoop (idealoop.config reads env vars at import time).
load_dotenv()

import uvicorn
from agno.os import AgentOS
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from idealoop.agent import copilot as idealoop_agent
from idealoop.api import router as idealoop_router

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

base_app = FastAPI(title="IdeaLoop API")
base_app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
base_app.include_router(idealoop_router)

agent_os = AgentOS(
    agents=[idealoop_agent],
    base_app=base_app,
    on_route_conflict="preserve_base_app",
)
app = agent_os.get_app()


if __name__ == "__main__":
    uvicorn.run(
        app,
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
    )
