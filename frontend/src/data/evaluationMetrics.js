export const evaluationMetrics = [
  {
    key: "business_impact",
    label: "Business Impact",
    weight: 0.25,
  },
  {
    key: "technical_feasibility",
    label: "Technical Feasibility",
    weight: 0.2,
  },
  {
    key: "cost_effort",
    label: "Cost & Effort",
    weight: 0.15,
  },
  {
    key: "strategic_alignment",
    label: "Strategic Alignment",
    weight: 0.15,
  },
  {
    key: "innovation",
    label: "Innovation & Uniqueness",
    weight: 0.05,
  },
  {
    key: "clarity_completeness",
    label: "Clarity & Completeness",
    weight: 0.1,
  },
  {
    key: "scalability_reusability",
    label: "Scalability & Reusability",
    weight: 0.1,
  },
];

export function calculateOverallScore(scores, weightsOverride = null) {
  if (!scores) {
    return null;
  }

  let weightedSum = 0;
  let totalWeight = 0;

  for (const metric of evaluationMetrics) {
    const raw = scores[metric.key];
    const value =
      raw && typeof raw === "object" ? Number(raw.score) : Number(raw);
    if (!Number.isFinite(value)) {
      return null;
    }
    const weight = weightsOverride?.[metric.key] ?? metric.weight;
    weightedSum += value * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0) {
    return null;
  }

  return Number((weightedSum / totalWeight).toFixed(2));
}
