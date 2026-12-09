const sampleIdeas = [
  {
    id: "IDEA-001",
    title: "Automated QA Environment Booking Bot",
    submittedBy: "User 1",
    email: "user1@example.com",
    department: "QA",
    version: "1.0",
    score: 85,
    status: "Collaboration",
    progress: 40
  },
  {
    id: "IDEA-002",
    title: "Shared Staging Server Scheduler",
    submittedBy: "User 2",
    email: "user2@example.com",
    department: "Development",
    version: "1.0",
    score: 88,
    status: "Collaboration",
    progress: 40
  },
  {
    id: "IDEA-003",
    title: "Smart Staging Lock & Auto-Teardown",
    submittedBy: "User 2",
    email: "user2@example.com",
    department: "DevOps",
    version: "1.0",
    score: 82,
    status: "On Hold",
    progress: 0
  },
  {
    id: "IDEA-004",
    title: "AI-Assisted Database Migration Reviewer",
    submittedBy: "User 1",
    email: "user1@example.com",
    department: "Development",
    version: "1.1",
    score: 91,
    status: "Approved",
    progress: 60
  },
  {
    id: "IDEA-005",
    title: "One-Click Client Holiday & Leave Sync",
    submittedBy: "User 2",
    email: "user2@example.com",
    department: "Finance",
    version: "1.0",
    score: 78,
    status: "Under Review",
    progress: 0
  },
  {
    id: "IDEA-006",
    title: "Free Coffee Machine on 3rd Floor",
    submittedBy: "User 1",
    email: "user1@example.com",
    department: "Admin",
    version: "1.0",
    score: 42,
    status: "Rejected",
    progress: 0
  },
  {
    id: "IDEA-007",
    title: "Automated PII Masking",
    submittedBy: "User 1",
    email: "user1@example.com",
    department: "QA",
    version: "1.0",
    score: 94,
    status: "Approved",
    progress: 80
  },
  {
    id: "IDEA-008",
    title: "AI-Based Unit Test Generator",
    submittedBy: "User 1",
    email: "user1@example.com",
    department: "Development",
    version: "1.0",
    score: 72,
    status: "Under Review",
    progress: 0
  }
];

const mockScores = [
  [90, 85, 75, 80, 70, 86],
  [88, 90, 82, 85, 90, 93],
  [85, 80, 78, 84, 75, 90],
  [95, 92, 85, 90, 92, 92],
  [80, 78, 75, 72, 80, 83],
  [40, 90, 45, 20, 35, 22],
  [98, 92, 90, 95, 94, 95],
  [80, 75, 70, 78, 50, 79]
];

const updatedIdeas = sampleIdeas.map((idea, index) => {

  const scores = mockScores[index];

  const aiScores = {
    businessImpact: scores[0],
    technicalFeasibility: scores[1],
    costEffort: scores[2],
    innovationUniqueness: scores[3],
    clarityCompleteness: scores[4],
    scalabilityReusability: scores[5]
  };

  const overallScore = Number(
    (scores.reduce((a, b) => a + b, 0) / 6)
      .toFixed(2)
  );

  return {
    ...idea,

    status: idea.status === "On Hold"
      ? "On Hold"
      : idea.status,

    problem: idea.problem || "",
    solution: idea.solution || "",
    impact: idea.impact || "",
    techStack: idea.techStack || "",
    cost: idea.cost || "",
    effort: idea.effort || "",
    timeline: idea.timeline || "",
    futureScope: idea.futureScope || "",
    risks: idea.risks || "",

    aiScores: aiScores,
    aiScoresAreMock: true,
    adminScores: null,

    score: overallScore,
    adminScore: null,

    aiScoreAccepted: {},
    overrideReason: "",
    adminFeedback: "",

    aiRecommendations: [
      "Define measurable success metrics.",
      "Identify implementation dependencies.",
      "Create a minimum viable product.",
      "Validate expected business benefits."
    ],

    reviewHistory: [],
    versionHistory: []
  };
});

export default updatedIdeas;
