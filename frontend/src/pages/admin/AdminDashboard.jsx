import { useEffect, useState } from "react";
import {
  Users,
  Lightbulb,
  Clock,
  CheckCircle,
  GitMerge,
  Bookmark,
  Rocket,
  RefreshCw,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import StatCard from "../../components/StatCard";
import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";
import { fetchDashboard } from "../../api/idealoopApi";

function AdminDashboard() {
  const { backendIdeas, loading, error, refreshIdeas } = useIdeas();
  const navigate = useNavigate();
  const [dashboardData, setDashboardData] = useState(null);

  const loadAll = async () => {
    await refreshIdeas();
    try {
      const dash = await fetchDashboard();
      setDashboardData(dash);
    } catch {
      // Handled via IdeaContext error banner if backend is down
    }
  };

  useEffect(() => {
    fetchDashboard()
      .then(setDashboardData)
      .catch(() => {});
  }, [backendIdeas.length]);

  const count = (status) =>
    backendIdeas.filter((idea) => idea.status === status).length;

  const totalContributors = new Set(
    backendIdeas.flatMap((idea) =>
      idea.contributors?.length ? idea.contributors : [idea.submitter].filter(Boolean)
    )
  ).size;

  const stats = [
    {
      title: "Contributors",
      count: totalContributors,
      icon: Users,
      color: "#2563eb",
    },
    {
      title: "Total Ideas",
      count: backendIdeas.length,
      icon: Lightbulb,
      color: "#2563eb",
    },
    {
      title: "Pending Review",
      count: count("Submitted") + count("Under Review"),
      icon: Clock,
      color: "#d97706",
    },
    {
      title: "Approved",
      count: count("Approved"),
      icon: CheckCircle,
      color: "#16a34a",
    },
    {
      title: "In Progress",
      count: count("In Progress"),
      icon: Rocket,
      color: "#7c3aed",
    },
    {
      title: "Delivered",
      count: count("Delivered"),
      icon: CheckCircle,
      color: "#15803d",
    },
    {
      title: "Parked / On Hold",
      count: count("Parked"),
      icon: Bookmark,
      color: "#64748b",
    },
    {
      title: "Open Merges",
      count: dashboardData?.open_merge_proposals?.length ?? 0,
      icon: GitMerge,
      color: "#6d28d9",
    },
  ];

  const pendingIdeas = backendIdeas.filter((idea) =>
    ["Submitted", "Under Review", "Needs Revision"].includes(idea.status)
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Monitor organizational innovation, reviews, merges, and impact.</p>
        </div>

        <div className="table-actions">
          <button className="secondary-button" onClick={loadAll} disabled={loading}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            className="primary-button"
            onClick={() => navigate("/admin/pending-reviews")}
          >
            Review Ideas
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      <div className="stats-grid">
        {stats.map((stat) => (
          <StatCard key={stat.title} {...stat} />
        ))}
      </div>

      {(dashboardData?.open_merge_proposals?.length || 0) > 0 && (
        <div className="evaluation-warning" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <span>
            <strong>{dashboardData.open_merge_proposals.length}</strong> AI merge
            proposal(s) awaiting committee review.
          </span>
          <button
            className="primary-button"
            onClick={() => navigate("/admin/collaborations")}
          >
            Review Merge Proposals
          </button>
        </div>
      )}

      <section className="content-card">
        <div className="section-header">
          <h2>Ideas Awaiting Review</h2>
          <button
            className="secondary-button"
            onClick={() => navigate("/admin/pending-reviews")}
          >
            View All
          </button>
        </div>

        <IdeaTable ideas={pendingIdeas} showUser={true} />
      </section>
    </div>
  );
}

export default AdminDashboard;
