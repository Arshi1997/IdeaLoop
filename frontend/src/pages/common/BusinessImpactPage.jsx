import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RefreshCw } from "lucide-react";

import { fetchDashboard, formatApiError } from "../../api/idealoopApi";

function BusinessImpactPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const dash = await fetchDashboard();
      setData(dash);
    } catch (err) {
      setError(formatApiError(err, "Unable to load business impact dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const funnel = data?.funnel || {};
  const totals = Object.entries(data?.impact_totals || {});
  const impactRows = data?.impact || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Business Impact & Funnel</h1>
          <p>Track planned vs realised (estimated and measured) impact metrics.</p>
        </div>
        <button className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="content-card">
        <div className="section-header">
          <h2>Innovation Funnel</h2>
        </div>
        <div className="stats-grid" style={{ marginBottom: 0 }}>
          <div className="stat-card">
            <div className="stat-info">
              <p>Submitted</p>
              <h2>{funnel.submitted ?? 0}</h2>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <p>Reviewed</p>
              <h2>{funnel.reviewed ?? 0}</h2>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <p>Approved+</p>
              <h2>{funnel.approved ?? 0}</h2>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <p>Delivered</p>
              <h2>{funnel.delivered ?? 0}</h2>
            </div>
          </div>
        </div>
      </section>

      <section className="content-card">
        <div className="section-header">
          <h2>Impact Totals by Metric</h2>
        </div>
        {totals.length === 0 ? (
          <p className="muted-text">No execution impact metrics recorded yet.</p>
        ) : (
          <div className="table-wrapper">
            <table className="idea-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Planned</th>
                  <th>Realised (Estimated)</th>
                  <th>Realised (Measured)</th>
                </tr>
              </thead>
              <tbody>
                {totals.map(([metric, val]) => (
                  <tr key={metric}>
                    <td>{metric}</td>
                    <td>{val.planned}</td>
                    <td>{val.realised_estimated}</td>
                    <td>{val.realised_measured}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="content-card">
        <div className="section-header">
          <h2>Per-Idea Impact Metrics ({impactRows.length})</h2>
        </div>
        {impactRows.length === 0 ? (
          <p className="muted-text">
            Impact targets are generated when an Approved idea starts execution.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="idea-table">
              <thead>
                <tr>
                  <th>Idea</th>
                  <th>Metric</th>
                  <th>Planned</th>
                  <th>Realised</th>
                  <th>Basis</th>
                  <th>Variance</th>
                </tr>
              </thead>
              <tbody>
                {impactRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() =>
                          navigate(`/admin/ideas/${encodeURIComponent(row.idea_id)}`)
                        }
                      >
                        {row.idea_id}
                      </button>
                    </td>
                    <td>{row.metric}</td>
                    <td>{row.planned}</td>
                    <td>{row.realised ?? "—"}</td>
                    <td>{row.basis}</td>
                    <td>{row.variance_pct !== null ? `${row.variance_pct}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default BusinessImpactPage;
