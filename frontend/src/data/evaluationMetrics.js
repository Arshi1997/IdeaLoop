export const evaluationMetrics = [
  {
    key: "businessImpact",
    label: "Business Impact"
  },
  {
    key: "technicalFeasibility",
    label: "Technical Feasibility"
  },
  {
    key: "costEffort",
    label: "Cost & Effort"
  },
  {
    key: "innovationUniqueness",
    label: "Innovation & Uniqueness"
  },
  {
    key: "clarityCompleteness",
    label: "Clarity and Completeness"
  },
  {
    key: "scalabilityReusability",
    label: "Scalability and Reusability"
  }
];

export const mockAiScores = {
  businessImpact: 78,
  technicalFeasibility: 82,
  costEffort: 74,
  innovationUniqueness: 79,
  clarityCompleteness: 76,
  scalabilityReusability: 81
};

export function calculateOverallScore(scores) {
  const values = evaluationMetrics.map(
    (metric) => Number(scores[metric.key])
  );

  return Number(
    (values.reduce((sum, score) => sum + score, 0)
      / values.length).toFixed(2)
  );
}
