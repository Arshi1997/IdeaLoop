import {
  Lightbulb,
  CheckCircle,
  XCircle,
  Users,
  Clock,
  Bookmark,
  FileText,
  Plus
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import StatCard from "../../components/StatCard";
import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";

function UserDashboard() {

  const navigate = useNavigate();
  const { ideas } = useIdeas();

  const email = sessionStorage.getItem("email");

  const myIdeas = ideas.filter(
    (idea) => idea.email === email
  );

  const count = (status) =>
    myIdeas.filter((idea) => idea.status === status).length;

  const stats = [
    {
      title: "Total Ideas",
      count: myIdeas.length,
      icon: Lightbulb,
      color: "#2563eb"
    },
    {
      title: "Approved",
      count: count("Approved"),
      icon: CheckCircle,
      color: "#16a34a"
    },
    {
      title: "Rejected",
      count: count("Rejected"),
      icon: XCircle,
      color: "#dc2626"
    },
    {
      title: "Collaboration",
      count: count("Collaboration"),
      icon: Users,
      color: "#7c3aed"
    },
    {
      title: "Under Review",
      count: count("Under Review"),
      icon: Clock,
      color: "#d97706"
    },
    {
      title: "On Hold",
      count: count("On Hold"),
      icon: Bookmark,
      color: "#64748b"
    },
    {
      title: "Drafts",
      count: count("Draft"),
      icon: FileText,
      color: "#64748b"
    },
    {
      title: "Implemented",
      count: myIdeas.filter(
        (idea) => idea.progress === 100
      ).length,
      icon: CheckCircle,
      color: "#16a34a"
    }
  ];

  return (
    <div>

      <div className="page-header">

        <div>
          <h1>User Dashboard</h1>
          <p>Manage and track your innovations.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => navigate("/user/new-idea")}
        >
          <Plus size={18} />
          New Idea
        </button>

      </div>

      <div className="stats-grid">
        {stats.map((stat) => (
          <StatCard key={stat.title} {...stat} />
        ))}
      </div>

      <section className="content-card">

        <div className="section-header">
          <h2>Recent Ideas</h2>

          <button
            className="secondary-button"
            onClick={() => navigate("/user/my-ideas")}
          >
            View All
          </button>
        </div>

        <IdeaTable
          ideas={[...myIdeas].reverse().slice(0, 5)}
        />

      </section>

    </div>
  );
}

export default UserDashboard;