from base64 import b64decode
from io import BytesIO
import unittest
from unittest.mock import patch
from xml.etree import ElementTree
from zipfile import ZipFile

from idealoop import implementation_guide as guide


class ImplementationGuideExportTests(unittest.TestCase):
    def setUp(self):
        self.idea = {"id": "IDEA-001", "title": "QA & Booking", "version": 1}
        self.request = guide.GuideRequest(
            user_id="USER-001", email="user@example.com", message="Finish", finish=True,
            history=[
                guide.GuideMessage(sender="user", text="Use a 45-day rollout."),
                guide.GuideMessage(sender="ai", text="Pilot at one site, then expand. Which site should we use?"),
            ],
        )

    def read_document(self, result):
        self.assertEqual(result["filename"], "IDEA-001-implementation-guide.docx")
        with ZipFile(BytesIO(b64decode(result["document"]))) as document:
            xml = ElementTree.fromstring(document.read("word/document.xml"))
        return " ".join(xml.itertext())

    @patch.object(guide, "run_guide_model", return_value=guide.GuideReply(reply="## Rollout\nRun a 45-day pilot."))
    def test_finish_exports_the_generated_plan(self, run_model):
        result = guide.guide_turn(self.idea, self.request)
        self.assertEqual(result["source"], "ai")
        self.assertIn("Rollout Run a 45-day pilot.", self.read_document(result))
        self.assertIs(run_model.call_args.args[-1], guide.GuideReply)

    @patch.object(guide, "run_guide_model", side_effect=RuntimeError("Provider rejected final output"))
    def test_finish_exports_the_conversation_when_final_generation_fails(self, _run_model):
        with self.assertLogs(guide.__name__, level="WARNING"):
            result = guide.guide_turn(self.idea, self.request)
        self.assertEqual(result["source"], "conversation")
        text = self.read_document(result)
        self.assertIn("QA & Booking", text)
        self.assertIn("Pilot at one site, then expand.", text)
        self.assertNotIn("Use a 45-day rollout.", text)
        self.assertNotIn("Which site should we use?", text)

    @patch.object(guide, "run_guide_model", return_value=guide.GuidePlanningReply(
        reply="Pilot at one site. Any other requirements?", question="Which site? Who owns it?",
    ))
    def test_only_three_clarifying_questions_are_shown(self, _run_model):
        self.request.finish = False
        self.request.history = []
        for index in range(4):
            reply = guide.guide_turn(self.idea, self.request)["reply"]
            self.assertEqual(reply.count("?"), 1 if index < 3 else 0)
            self.request.history.append(guide.GuideMessage(sender="ai", text=reply))
