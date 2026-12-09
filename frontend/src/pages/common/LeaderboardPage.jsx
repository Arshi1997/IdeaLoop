import { Trophy } from "lucide-react";

import { useIdeas } from "../../context/IdeaContext";

function LeaderboardPage() {
  const { backendIdeas } = useIdeas();

  const byContributor = new Map();
  for (const idea of backendIdeas) {
    const people = idea.contributors?.length
      ? idea.contributors
      : [idea.submitter].filter(Boolean);
    for (const person of people) {
      const entry = byContributor.get(person) || {
        name: person,
        ideas: 0,
        approved: 0,
        scoreSum: 0,
        scoredCount: 0,
      };
      entry.ideas += 1;
      if (["Approved", "In Progress", "Delivered"].includes(idea.status)) {
        entry.approved += 1;
      }
      if (idea.effectiveScore !== null && idea.effectiveScore !== undefined) {
        entry.scoreSum += idea.effectiveScore;
        entry.scoredCount += 1;
      }
      byContributor.set(person, entry);
    }
  }

  const leaders = [...byContributor.values()]
    .map((entry) => ({
      ...entry,
      avgScore: entry.scoredCount
        ? Number((entry.scoreSum / entry.scoredCount).toFixed(2))
        : null,
    }))
    .sort((a, b) => b.approved - a.approved || b.ideas - a.ideas || (b.avgScore || 0) - (a.avgScore || 0));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Innovation Leaderboard</h1>
          <p>Contributors ranked by approved impact and idea submissions.</p>
        </div>
      </div>

      <section className="content-card">
        <div className="table-wrapper">
          <table className="idea-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Contributor</th>
                <th>Total Ideas</th>
                <th>Approved / Active</th>
                <th>Average Score</th>
              </tr>
            </thead>
            <tbody>
              {leaders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-state">
                    No contributor data available yet.
                  </td>
                </tr>
              ) : (
                leaders.map((row, index) => (
                  <tr key={row.name}>
                    <td>
                      <span className="hint-header">
                        <Trophy size={15} color={index === 0 ? "#d97706" : "#64748b"} />
                        #{index + 1}
                      </span>
                    </td>
                    <td>{row.name}</td>
                    <td>{row.ideas}</td>
                    <td>{row.approved}</td>
                    <td>{row.avgScore !== null ? `${row.avgScore} / 5` : "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default LeaderboardPage;
