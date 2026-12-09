import { Link } from "react-router-dom";
import {
  CheckCircle,
  Clock,
  FileText,
  Pencil,
  Users,
  XCircle,
  RefreshCw
} from "lucide-react";

const statuses = [
  { label: "Draft", color: "#64748b", icon: FileText },
  { label: "Submitted", color: "#cb7e42", icon: FileText },
  { label: "Re-submitted", color: "#b45309", icon: RefreshCw },
  { label: "Under Review", color: "#d97706", icon: Clock },
  { label: "Approved", color: "#16a34a", icon: CheckCircle },
  { label: "Rejected", color: "#dc2626", icon: XCircle },
  { label: "Needs Revision", color: "#ea580c", icon: Pencil },
  { label: "In Progress", color: "#7c3aed", icon: Users },
  { label: "Delivered", color: "#15803d", icon: CheckCircle },
  { label: "Merged", color: "#6d28d9", icon: Users },
  { label: "Collabed", color: "#7e22ce", icon: Users }
];

export default function StatusOverview({ ideas, role }) {
  const total = ideas.length;
  const basePath = role === "Admin" ? "/admin/all-ideas" : "/user/my-ideas";
  const counts = statuses.map((status) => ({
    ...status,
    count: ideas.filter((idea) => idea.status === status.label).length
  }));

  const { slices } = counts
    .filter(({ count }) => count > 0)
    .reduce((chart, { count, color }) => {
      const end = chart.position + (count / (total || 1)) * 100;
      return {
        position: end,
        slices: [...chart.slices, `${color} ${chart.position}% ${end}%`]
      };
    }, { position: 0, slices: [] });

  return (
    <section className="content-card status-overview">
      <div className="section-header">
        <div>
          <h2>Ideas by Status</h2>
          <p className="muted-text">Status distribution and counts</p>
        </div>
      </div>

      <div className="status-chart-layout">
        <div
          className="status-pie"
          role="img"
          aria-label={`${total} ideas distributed across statuses`}
          style={{
            background: slices.length
              ? `conic-gradient(${slices.join(", ")})`
              : "conic-gradient(#e2e8f0 0% 100%)"
          }}
        >
          <div className="status-pie-center">
            <strong>{total}</strong>
            <span>Total ideas</span>
          </div>
        </div>

        <div className="status-bars" aria-label="Idea count bar chart">
          {counts.map(({ label, count, color, icon: Icon }) => (
            <Link
              key={label}
              to={`${basePath}?status=${encodeURIComponent(label)}`}
              className="status-bar-row"
              aria-label={`${label}: ${count} ideas. Open filtered list.`}
            >
              <span className="status-bar-label">
                <span className="status-row-icon" style={{ color, backgroundColor: `${color}16` }}>
                  <Icon size={16} strokeWidth={2.1} aria-hidden="true" />
                </span>
                {label}
              </span>
              <span className="status-bar-track">
                <span
                  className="status-bar-fill"
                  style={{
                    width: `${total ? (count / total) * 100 : 0}%`,
                    backgroundColor: color
                  }}
                />
              </span>
              <strong>{count}</strong>
              <small>{total ? `${Math.round((count / total) * 100)}%` : "0%"}</small>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
