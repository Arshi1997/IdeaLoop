import {
  Lightbulb,
  CheckCircle,
  Clock,
  Bookmark,
  FileText,
  Plus,
  Rocket,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import StatCard from "../../components/StatCard";
import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";
import { isUserIdea } from "../../api/idealoopApi";

function UserDashboard() {
  const navigate = useNavigate();
  const { ideas, loading, error, refreshIdeas } = useIdeas();

  const email = sessionStorage.getItem("email") || "";
  const myIdeas = ideas.filter((idea) => isUserIdea(idea, email));

  const count = (status) =>
    myIdeas.filter((idea) => idea.status === status).length;

  const stats = [
    {
      title: "My Ideas",
      count: myIdeas.length,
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
      title: "Needs Revision",
      count: count("Needs Revision"),
      icon: AlertCircle,
      color: "#ea580c",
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
      title: "On Hold (Parked)",
      count: count("Parked"),
      icon: Bookmark,
      color: "#64748b",
    },
    {
      title: "Local Drafts",
      count: count("Draft"),
      icon: FileText,
      color: "#64748b",
    },
  ];

  const orgIdeas = ideas.filter((idea) => !idea.isDraft);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>User Dashboard</h1>
          <p>Manage your innovations and explore organization ideas.</p>
        </div>

        <div className="table-actions">
          <button className="secondary-button" onClick={refreshIdeas} disabled={loading}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button className="primary-button" onClick={() => navigate("/user/new-idea")}>
            <Plus size={18} />
            New Idea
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

      <section className="content-card">
        <div className="section-header">
          <h2>My Recent Ideas</h2>
          <button
            className="secondary-button"
            onClick={() => navigate("/user/my-ideas")}
          >
            View All
          </button>
        </div>

        <IdeaTable ideas={[...myIdeas].reverse().slice(0, 5)} />
      </section>

      <section className="content-card">
        <div className="section-header">
          <h2>Recent Organization Ideas ({orgIdeas.length})</h2>
          <button
            className="secondary-button"
            onClick={() => navigate("/user/collaborations")}
          >
            Collaborations & Overlaps
          </button>
        </div>

        <IdeaTable ideas={[...orgIdeas].reverse().slice(0, 5)} showUser={true} />
      </section>
    </div>
  );
}

export default UserDashboard;
