import {
  Users,
  Lightbulb,
  Clock,
  CheckCircle,
  XCircle,
  Network,
  Bookmark
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import StatCard from "../../components/StatCard";
import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";

function AdminDashboard() {

  const { ideas } = useIdeas();
  const navigate = useNavigate();

  const submittedIdeas = ideas.filter(
    (idea) => idea.status !== "Draft"
  );

  const count = (status) =>
    submittedIdeas.filter(
      (idea) => idea.status === status
    ).length;

  const totalUsers = new Set(
    submittedIdeas.map((idea) => idea.email)
  ).size;

  const stats = [
    {
      title: "Total Contributors",
      count: totalUsers,
      icon: Users,
      color: "#2563eb"
    },
    {
      title: "Total Ideas",
      count: submittedIdeas.length,
      icon: Lightbulb,
      color: "#2563eb"
    },
    {
      title: "Pending Reviews",
      count: count("Under Review"),
      icon: Clock,
      color: "#d97706"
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
      icon: Network,
      color: "#7c3aed"
    },
    {
      title: "On Hold",
      count: count("On Hold"),
      icon: Bookmark,
      color: "#64748b"
    },
    {
      title: "Implemented",
      count: submittedIdeas.filter(
        (idea) => idea.progress === 100
      ).length,
      icon: CheckCircle,
      color: "#16a34a"
    }
  ];

  const pendingIdeas = submittedIdeas.filter(
    (idea) => idea.status === "Under Review"
  );

  return (
    <div>

      <div className="page-header">

        <div>
          <h1>Admin Dashboard</h1>
          <p>Monitor organizational innovation.</p>
        </div>

        <button
          className="primary-button"
          onClick={() =>
            navigate("/admin/pending-reviews")
          }
        >
          Review Ideas
        </button>

      </div>

      <div className="stats-grid">
        {stats.map((stat) => (
          <StatCard key={stat.title} {...stat} />
        ))}
      </div>

      <section className="content-card">

        <div className="section-header">
          <h2>Pending Reviews</h2>
          <button
            className="secondary-button"
            onClick={() =>
              navigate("/admin/pending-reviews")
            }
          >
            View All
          </button>
        </div>

        <IdeaTable
          ideas={pendingIdeas}
          showUser={true}
        />

      </section>

    </div>
  );
}

export default AdminDashboard;