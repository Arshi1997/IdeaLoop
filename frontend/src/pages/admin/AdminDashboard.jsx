import { Link } from "react-router-dom";
import { ArrowUpRight, CheckCircle2, ClipboardList, FilePenLine, Lightbulb, RefreshCw, XCircle } from "lucide-react";

import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";
import "./AdminDashboard.css";

const cards = [
  { label: "All ideas", icon: Lightbulb, tone: "all" },
  { label: "Pending review", icon: ClipboardList, tone: "pending", filter: "Pending", statuses: ["Submitted", "Re-submitted", "Under Review"] },
  { label: "Approved & active", icon: CheckCircle2, tone: "active", filter: "Active", statuses: ["Approved", "In Progress", "Delivered"] },
  { label: "Needs revision", icon: FilePenLine, tone: "revision", filter: "Needs Revision", statuses: ["Needs Revision"] },
  { label: "Rejected", icon: XCircle, tone: "rejected", filter: "Rejected", statuses: ["Rejected"] },
];

function AdminDashboard() {
  const { backendIdeas, loading, error, refreshIdeas } = useIdeas();
  const pendingIdeas = backendIdeas
    .filter((idea) => cards[1].statuses.includes(idea.status))
    .sort((first, second) => new Date(second.created_at) - new Date(first.created_at));

  return (
    <div className="admin-dashboard">
      <header className="admin-dashboard-hero">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Review submissions and track decisions across your organization.</p>
        </div>
        <button className="secondary-button" onClick={refreshIdeas} disabled={loading}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </button>
      </header>

      {error && <div className="error-message" role="alert">{error}</div>}
      <nav className="admin-dashboard-cards" aria-label="Idea status shortcuts">
        {cards.map(({ label, icon: Icon, tone, filter, statuses }) => {
          const count = statuses ? backendIdeas.filter((idea) => statuses.includes(idea.status)).length : backendIdeas.length;
          return (
            <Link key={label} className="admin-dashboard-card" data-tone={tone}
              to={filter ? `/admin/all-ideas?status=${encodeURIComponent(filter)}` : "/admin/all-ideas"}>
              <span className="admin-dashboard-card-icon"><Icon size={19} aria-hidden="true" /></span>
              <ArrowUpRight size={16} className="admin-dashboard-arrow" aria-hidden="true" />
              <strong>{loading || (error && !backendIdeas.length) ? "—" : count}</strong>
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <section className="content-card">
        <div className="section-header">
          <h2>Review queue</h2>
          <Link className="secondary-button" to="/admin/all-ideas?status=Pending">View pending ideas</Link>
        </div>
        {loading && !pendingIdeas.length ? <p role="status">Loading ideas…</p> :
          error && !backendIdeas.length ? <p>Refresh to try loading the review queue again.</p> :
          <IdeaTable ideas={pendingIdeas.slice(0, 5)} showUser />}
      </section>
    </div>
  );
}

export default AdminDashboard;
