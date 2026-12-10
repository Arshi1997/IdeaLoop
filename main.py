"""Repository entrypoint for the IdeaPool backend."""

from idealoop.app import app, run
from idealoop.advisor_api import router as advisor_router

app.include_router(advisor_router)


if __name__ == "__main__":
    run()