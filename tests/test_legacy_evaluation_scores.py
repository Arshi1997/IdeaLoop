import unittest

from idealoop.config import WEIGHTS
from idealoop.schemas import CRITERIA
from idealoop.services import weighted_overall


class WeightedOverallTests(unittest.TestCase):
    def test_legacy_scores_without_strategic_alignment_are_supported(self):
        scores = {
            criterion: {"score": 4}
            for criterion in CRITERIA
            if criterion != "strategic_alignment"
        }

        self.assertEqual(weighted_overall(scores), 4.0)

    def test_current_scores_keep_their_weighted_overall(self):
        scores = {
            criterion: {"score": 4 if criterion == "business_impact" else 2}
            for criterion in CRITERIA
        }
        expected = round(
            sum(WEIGHTS[criterion] * scores[criterion]["score"] for criterion in CRITERIA)
            / sum(WEIGHTS.values()),
            2,
        )

        self.assertEqual(weighted_overall(scores), expected)


if __name__ == "__main__":
    unittest.main()
