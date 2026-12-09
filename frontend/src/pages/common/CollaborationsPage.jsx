import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, CheckCircle2, ClipboardList, Clock3, FileText, RefreshCw, Sparkles, Target, Users, XCircle } from "lucide-react";
import { fetchCollabs, formatApiError, getSessionActor, respondToCollab } from "../../api/idealoopApi";
import { useIdeas } from "../../context/IdeaContext";
import "./CollaborationsPage.css";

const fields = [["title", "Title", 200], ["description", "Description", 4000], ["expected_impact", "Expected impact", 2000]];

const statusLabels = { pending: "Awaiting Approval", approved: "Approved", submitted: "Sent to Admin", declined: "Declined" };

const invitationLabels = {
  accepted: "Accepted", awaiting_response: "Awaiting response", declined: "Declined",
};

function Draft({ draft }) {
  return (
    <>
      <p className="collab-proposal-description">{draft.description}</p>
      {draft.expected_impact && (
        <div className="collab-impact">
          <h3><Target size={17} aria-hidden="true" /> Expected impact</h3>
          <p>{draft.expected_impact}</p>
        </div>
      )}
    </>
  );
}

function CollaborationCard({ item, actor, role, onUpdate }) {
  const isAdmin = role === "committee";
  const prefix = isAdmin ? "/admin" : "/user";
  const myInvitation = item.invitations.find((entry) => isAdmin ? entry.role === "admin" : entry.actor === actor);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);

  function confirmResponse(action) {
    setConfirmAction(action);
  }

  async function respond(action) {
    setBusy(true);
    setError("");
    try {
      const updated = await respondToCollab(item.id, {
        actor, role, revision: item.revision, action,
        ...(action === "suggest" && { draft }),
      });
      setDraft(null);
      onUpdate(updated);
    } catch (err) {
      setError(formatApiError(err, "Could not update the collaboration."));
    } finally {
      setBusy(false);
    }
  }

  const proposal = item.custom_draft || item.ai_draft;
  const acceptedCount = item.invitations.filter((entry) => entry.status === "accepted").length;

  return (
    <article className="collab-detail" aria-labelledby="collab-title">
      <header className="collab-detail-hero">
        <div className="collab-detail-meta">
          <span className="collab-reference"><Users size={17} aria-hidden="true" /> {item.reference}</span>
          <span className="collab-status" data-status={item.status}>{statusLabels[item.status]}</span>
        </div>
        <h2 id="collab-title">{proposal.title}</h2>
        {item.idea_id && (
          <nav className="collab-detail-links" aria-label="Shared project">
            <Link to={`${prefix}/ideas/${encodeURIComponent(item.idea_id)}`} className="primary-button">
              View shared idea and activity <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
            <Link to={`${prefix}/progress`} className="secondary-button">
              <ClipboardList size={16} aria-hidden="true" /> Track implementation
            </Link>
          </nav>
        )}
      </header>
      {error && <p className="error-message" role="alert">{error}</p>}
      {busy && <p role="status">Updating collaboration?</p>}
      {confirmAction && (
        <dialog open className="signout-dialog" aria-labelledby="collab-confirm-title">
          <h2 id="collab-confirm-title">{confirmAction === "approve" ? "Accept collaboration?" : "Decline collaboration?"}</h2>
          <p>{confirmAction === "approve" ? "This will record your approval and continue the shared idea workflow." : "This will decline the collaboration request."}</p>
          <div className="signout-dialog-actions">
            <button type="button" className="secondary-button" onClick={() => setConfirmAction(null)}>Cancel</button>
            <button type="button" className="primary-button" onClick={() => { const action = confirmAction; setConfirmAction(null); void respond(action); }}>{confirmAction === "approve" ? "Accept" : "Decline"}</button>
          </div>
        </dialog>
      )}
      <div className="collab-detail-grid">
        <section className="collab-panel" aria-labelledby="collab-proposal">
          <h2 id="collab-proposal"><Sparkles size={19} aria-hidden="true" />
            {item.custom_draft ? "Combined proposal" : "AI-generated proposal"}
          </h2>
          <Draft draft={proposal} />
          {item.custom_draft && (
            <details className="collab-draft-history">
              <summary>View original AI draft</summary>
              <h3>{item.ai_draft.title}</h3>
              <Draft draft={item.ai_draft} />
            </details>
          )}
        </section>
        <section className="collab-panel" aria-labelledby="collab-approvals">
          <h2 id="collab-approvals"><CheckCircle2 size={19} aria-hidden="true" /> Invitation tracking</h2>
          <p className="collab-approval-count">{acceptedCount} of {item.invitations.length} accepted</p>
          {item.invitations.length > 0 && (
            <progress className="collab-approval-progress" aria-label="Accepted invitations"
              value={acceptedCount} max={item.invitations.length} />
          )}
          <ul className="collab-approval-list">
            {item.invitations.map((entry) => {
              const StatusIcon = entry.status === "accepted" ? CheckCircle2 : entry.status === "declined" ? XCircle : Clock3;
              return (
                <li key={entry.actor || "admin"} className="collab-approval-row">
                  <div className="collab-approval-person">
                    <strong>{entry.role === "admin" ? "Admin" : entry.actor}</strong>
                    {entry.role !== "admin" && <small>{entry.role === "initiator" ? "Initiator" : "Contributor"}</small>}
                  </div>
                  <span className="collab-status" data-status={entry.status}>
                    <StatusIcon size={14} aria-hidden="true" /> {invitationLabels[entry.status]}
                  </span>
                  {item.status === "pending" && entry === myInvitation && (
                    <div className="collab-decision-actions">
                      <button type="button" className="collab-approve" disabled={busy || entry.status !== "awaiting_response"}
                        onClick={() => confirmResponse("approve")}>Approve</button>
                      <button type="button" className="collab-reject" disabled={busy}
                        onClick={() => confirmResponse("decline")}>Reject</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {item.status === "pending" && myInvitation && (
            <p className="collab-approval-note">The shared idea is created once all participants and Admin accept.</p>
          )}
        </section>
      </div>
      <section className="collab-panel" aria-labelledby="collab-sources">
        <h2 id="collab-sources"><FileText size={19} aria-hidden="true" /> Source ideas</h2>
        <ul className="collab-source-grid">
          {(item.source_ideas || []).map((idea) => (
            <li key={idea.id || idea.author}>
              <small>{idea.id || "Initiator proposal"}</small>
              <strong>{idea.title}</strong>
              <span>{idea.author}</span>
            </li>
          ))}
        </ul>
      </section>
      {item.status === "pending" && myInvitation && !isAdmin && (
        <section className="collab-panel">
          <button type="button" className="secondary-button" disabled={busy}
            onClick={() => setDraft({ ...(item.custom_draft || item.ai_draft) })}>Propose custom draft</button>
          {draft && (
            <form className="idea-form" onSubmit={(event) => { event.preventDefault(); respond("suggest"); }}>
              {fields.map(([key, label, limit]) => (
                <label className="field" key={key}>{label}
                  <textarea required maxLength={limit} rows={key === "title" ? 1 : 4} value={draft[key]}
                    disabled={busy} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
                </label>
              ))}
              <button className="primary-button" disabled={busy} type="submit">Share custom draft</button>
            </form>
          )}
        </section>
      )}
    </article>
  );
}

export default function CollaborationsPage() {
  const { actor: sessionActor, backendRole } = getSessionActor();
  const actor = sessionActor.trim().toLowerCase();
  const { refreshIdeas } = useIdeas();
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const selected = items.find((item) => item.id === selectedId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchCollabs(actor, backendRole));
    } catch (err) {
      setError(formatApiError(err, "Could not load collaborations."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchCollabs(actor, backendRole).then((rows) => { if (active) setItems(rows); })
      .catch((err) => { if (active) setError(formatApiError(err, "Could not load collaborations.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [actor, backendRole]);

  return (
    <div className="tracking-page">
      <div className="page-header">
        <div><h1><Users size={23} aria-hidden="true" /> Collabs</h1><p>Review invitations and agree on a combined idea.</p></div>
        <button type="button" className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </button>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {loading && <p role="status">Loading collaborations…</p>}
      {!loading && !error && !items.length && <p className="content-card">No collaboration invitations yet.</p>}
      {selected ? (
        <>
          <button type="button" className="secondary-button collab-back" onClick={() => setSelectedId(null)}><ArrowLeft size={16} aria-hidden="true" /> Back to Collabs</button>
          <CollaborationCard key={selected.id} item={selected} actor={actor} role={backendRole}
            onUpdate={(updated) => {
              setItems((previous) => previous.map((entry) => entry.id === updated.id ? updated : entry));
              if (updated.idea_id) void refreshIdeas();
            }} />
        </>
      ) : items.length > 0 && (
        <section className="content-card">
          <div className="table-wrapper">
            <table className="idea-table collab-list">
              <thead>
                <tr>
                  <th scope="col">Collaborated Idea</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{(item.custom_draft || item.ai_draft).title}</strong><small>{item.reference}</small></td>
                    <td><span className="status-badge">{statusLabels[item.status]}</span></td>
                    <td><button type="button" className="secondary-button" onClick={() => setSelectedId(item.id)}
                      aria-label={`View ${item.reference}`}>View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
