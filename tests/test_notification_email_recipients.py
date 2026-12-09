import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from idealoop.services import notify


class FakeDatabase:
    def __init__(self, idea):
        self.idea = idea

    def add(self, _notification):
        pass

    def get(self, _model, _idea_id):
        return self.idea


class NotificationEmailRecipientTests(unittest.TestCase):
    def test_workflow_mail_goes_to_idea_participants_not_global_admin(self):
        idea = SimpleNamespace(
            submitter="user1@example.com",
            owner=None,
            contributors=[],
        )
        db = FakeDatabase(idea)

        with patch.dict(os.environ, {"IDEALOOP_ADMIN_EMAIL": "rajkumar87901311@gmail.com"}):
            with patch("idealoop.services.send_email") as send_email:
                notify(db, "test-idea", "Idea submitted.")

        self.assertEqual(
            [call.args[0] for call in send_email.call_args_list],
            ["user1@example.com"],
        )


if __name__ == "__main__":
    unittest.main()
