import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, RefreshCw } from "lucide-react";

import {
  fetchNotifications,
  formatApiError,
  getSessionActor,
} from "../../api/idealoopApi";
import { markNotificationsRead } from "../../api/notificationState";
import "./NotificationsPage.css";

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
      const notifications = Array.isArray(res) ? res : [];
      setItems(notifications);
      markNotificationsRead(notifications);
    } catch (err) {
      setError(formatApiError(err, "Unable to load notifications."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="notifications-page">
      <div className="page-header">
        <div>
          <p className="notification-eyebrow">{uiRole === "Admin" ? "ADMIN INBOX" : "YOUR UPDATES"}</p>
          <h1>Notifications</h1>
          <p>Updates about ideas and collaborations connected to your account.</p>
        </div>
        <button className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16} />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="content-card notifications-card" aria-label="Your notifications" aria-busy={loading}>
        <div className="notifications-summary">
          <div><strong>{items.length}</strong><span>{items.length === 1 ? "update" : "updates"}</span></div>
          <span>Most recent first</span>
        </div>
        {loading && items.length === 0 ? (
          <div className="notifications-empty" role="status"><span className="notification-empty-icon"><Bell size={22}/></span><strong>Loading your updates</strong><p>Checking for new notifications…</p></div>
        ) : items.length === 0 ? (
          <div className="notifications-empty"><span className="notification-empty-icon"><Bell size={22}/></span><strong>You’re all caught up</strong><p>Updates about your ideas and collaborations will appear here.</p></div>
        ) : (
          <ol className="notification-list">
            {items.map((n, idx) => (
              <li key={`${n.idea_id || n.collab_id || "update"}-${n.at || idx}-${idx}`} className="notification-item">
                <span className="notification-item-icon"><Bell size={17} aria-hidden="true"/></span>
                <div className="notification-item-content">
                  <div className="notification-item-heading">
                    <strong>{n.collab_id ? "Collaboration update" : n.idea_id ? `Idea ${n.idea_id}` : "IdeaLoop update"}</strong>
                    <time>{n.at ? new Date(n.at).toLocaleString() : ""}</time>
                  </div>
                  <p>{String(n.message || "").replace(/Slack|Teams/gi, "IdeaLoop")}</p>
                  <div className="notification-item-links">
                    {n.collab_id && <button type="button" className="link-button" onClick={() => navigate(`${prefix}/collaborations`)}>Open collaboration</button>}
                    {n.idea_id && <button type="button" className="link-button" onClick={() => navigate(`${prefix}/ideas/${encodeURIComponent(n.idea_id)}`)}>View idea <span aria-hidden="true">→</span></button>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export default NotificationsPage;
