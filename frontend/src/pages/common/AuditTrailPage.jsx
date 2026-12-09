import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RefreshCw, Search } from "lucide-react";

import { fetchAuditTrail, formatApiError } from "../../api/idealoopApi";

function AuditTrailPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAuditTrail(150);
      setRows(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(formatApiError(err, "Unable to load audit trail."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = rows.filter((entry) =>
    `${entry.idea_id} ${entry.actor} ${entry.action} ${JSON.stringify(entry.detail || {})}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Audit Trail</h1>
          <p>Chronological record of human and AI actions across IdeaLoop.</p>
        </div>
        <button className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="content-card">
        <div className="table-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              aria-label="Filter audit events"
              placeholder="Filter by idea ID, actor, or action..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="muted-text">No audit events found.</p>
        ) : (
          filtered.map((entry) => (
            <div key={entry.id} className="version-item">
              <div className="section-header" style={{ marginBottom: "6px" }}>
                <div>
                  {entry.idea_id && (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() =>
                        navigate(`/admin/ideas/${encodeURIComponent(entry.idea_id)}`)
                      }
                    >
                      {entry.idea_id}
                    </button>
                  )}{" "}
                  <strong>{entry.action}</strong>{" "}
                  <span className="muted-text">by {entry.actor}</span>
                </div>
                <small className="muted-text">
                  {entry.at ? new Date(entry.at).toLocaleString() : ""}
                </small>
              </div>
              {entry.detail && Object.keys(entry.detail).length > 0 && (
                <p>{JSON.stringify(entry.detail)}</p>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export default AuditTrailPage;
