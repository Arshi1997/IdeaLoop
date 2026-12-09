import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, RefreshCw } from "lucide-react";

import {
  fetchNotifications,
  formatApiError,
  getSessionActor,
} from "../../api/idealoopApi";

function NotificationsPage() {
  const navigate = useNavigate();
  const { uiRole } = getSessionActor();
  const prefix = uiRole === "Admin" ? "/admin" : "/user";

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchNotifications(50);
      setItems(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(formatApiError(err, "Unable to load notifications."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Notifications</h1>
          <p>Recent Slack & Teams workflow events from IdeaLoop.</p>
        </div>
        <button className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="content-card">
        {items.length === 0 ? (
          <p className="muted-text">No notifications recorded yet.</p>
        ) : (
          items.map((n, idx) => (
            <div key={idx} className="version-item">
              <div className="section-header" style={{ marginBottom: "6px" }}>
                <div className="hint-header">
                  <Bell size={15} />
                  <span className="status-badge">{n.channel}</span>
                  {n.collab_id && (
                    <button type="button" className="link-button" onClick={() => navigate(`${prefix}/collaborations`)}>Open Collabs</button>
                  )}
                  {n.idea_id && (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() =>
                        navigate(`${prefix}/ideas/${encodeURIComponent(n.idea_id)}`)
                      }
                    >
                      {n.idea_id}
                    </button>
                  )}
                </div>
                <small className="muted-text">
                  {n.at ? new Date(n.at).toLocaleString() : ""}
                </small>
              </div>
              <p style={{ color: "#1e293b" }}>{n.message}</p>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export default NotificationsPage;
