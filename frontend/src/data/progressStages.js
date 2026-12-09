export const progressStages = [
  "Design",
  "Prototype",
  "DEV",
  "Testing",
  "Deployment",
  "Live",
  "Under Maintenance"
];

export function createProgressTracking(progress = 0) {
  const bounded = Math.min(100, Math.max(0, Number(progress) || 0));
  const segmentSize = 100 / progressStages.length;
  const completedStages = Math.min(progressStages.length, Math.floor(bounded / segmentSize));
  const partialStage = ((bounded % segmentSize) / segmentSize) * 100;
  const stageProgress = Object.fromEntries(
    progressStages.map((stage, index) => [
      stage,
      index < completedStages
        ? 100
        : index === completedStages
          ? partialStage
          : 0
    ])
  );
  const firstIncomplete = progressStages.find(
    (stage) => stageProgress[stage] < 100
  );

  return {
    currentStage: firstIncomplete || progressStages.at(-1),
    stageProgress
  };
}

export function calculateOverallProgress(stageProgress = {}) {
  return Math.round(
    progressStages.reduce(
      (total, stage) => total + Math.min(100, Math.max(0, Number(stageProgress[stage]) || 0)),
      0
    ) / progressStages.length
  );
}
