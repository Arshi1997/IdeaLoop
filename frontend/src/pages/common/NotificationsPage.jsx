import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, RefreshCw, Search, X } from "lucide-react";

import {
  fetchNotifications,
  formatApiError,
  getSessionActor,
} from "../../api/idealoopApi";
import { markNotificationsRead } from "../../api/notificationState";
import "./NotificationsPage.css";

function notificationStatus(item) {
  return item.collab_id ? "Collab Requests" : item.idea_status;
}

function NotificationsPage() {
  const navigate = useNavigate();
  const { uiRole } = getSessionActor();
  const prefix = uiRole === "Admin" ? "/admin" : "/user";

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const searchInput = useRef(null);
  const counts = new Map();
  for (const item of items) {
    const status = notificationStatus(item);
    if (status) counts.set(status, (counts.get(status) || 0) + 1);
  }
  const query = search.trim().toLowerCase();
  const visibleItems = items.filter((item) => {
    const matchesType = !kind || notificationStatus(item) === kind;
    return matchesType && `${item.idea_id || ""} ${item.collab_id || ""} ${item.message || ""}`.toLowerCase().includes(query);
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchNotifications(50);
      const notifications = Array.isArray(res) ? res : [];
      setItems(notifications);
      setKind((current) => notifications.some((item) => notificationStatus(item) === current) ? current : "");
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
          <RefreshCw size={16} className={loading ? "notification-refreshing" : undefined} aria-hidden="true" />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="content-card notifications-card" aria-label="Your notifications" aria-busy={loading}>
        {items.length > 0 && (
          <div className="notification-filters">
            <div className="notification-search">
              <Search size={16} aria-hidden="true" />
              <input ref={searchInput} type="search" aria-label="Search notifications" placeholder="Search messages or IDs"
                value={search} onChange={(event) => setSearch(event.target.value)} />
              {search && (
                <button type="button" aria-label="Clear search" onClick={() => {
                  setSearch("");
                  searchInput.current?.focus();
                }}><X size={16} aria-hidden="true" /></button>
              )}
            </div>
            <div className="notification-types" role="group" aria-label="Filter by status">
              {[...counts].map(([status, count]) => (
                <button key={status} type="button" aria-pressed={kind === status}
                  onClick={() => setKind((current) => current === status ? "" : status)}>
                  {status} <span>{count}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="notifications-summary">
          <div aria-live="polite"><strong>{visibleItems.length}</strong><span>{kind || search.trim() ? `of ${items.length} updates` : visibleItems.length === 1 ? "update" : "updates"}</span></div>
          <span>Most recent first</span>
        </div>
        {loading && items.length === 0 ? (
          <div className="notifications-empty" role="status"><span className="notification-empty-icon"><Bell size={22}/></span><strong>Loading your updates</strong><p>Checking for new notifications…</p></div>
        ) : items.length === 0 ? (
          <div className="notifications-empty"><span className="notification-empty-icon"><Bell size={22}/></span><strong>You’re all caught up</strong><p>Updates about your ideas and collaborations will appear here.</p></div>
        ) : visibleItems.length === 0 ? (
          <div className="notifications-empty">
            <strong>No matching notifications</strong>
            <button type="button" className="secondary-button" onClick={() => { setKind(""); setSearch(""); }}>Reset filters</button>
          </div>
        ) : (
          <ol className="notification-list">
            {visibleItems.map((n, idx) => (
              <li key={`${n.idea_id || n.collab_id || "update"}-${n.at || idx}-${idx}`} className="notification-item">
                <span className="notification-item-icon"><Bell size={17} aria-hidden="true"/></span>
                <div className="notification-item-content">
                  <div className="notification-item-heading">
                    <strong>{n.collab_id ? "Collaboration update" : n.idea_id ? `Idea ${n.idea_id}` : "IdeaPool update"}</strong>
                    <time>{n.at ? new Date(n.at).toLocaleString() : ""}</time>
                  </div>
                  <p>{String(n.message || "").replace(/Slack|Teams/gi, "IdeaPool")}</p>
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
