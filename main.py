"""Repository entrypoint for the IdeaPool backend."""

from idealoop.advisor_api import router as advisor_router
app.include_router(advisor_router)

from idealoop.app import app, run


if __name__ == "__main__":
    run()
