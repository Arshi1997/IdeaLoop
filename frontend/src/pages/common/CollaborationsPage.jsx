import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, Users } from "lucide-react";
import { fetchCollabs, formatApiError, getSessionActor, respondToCollab } from "../../api/idealoopApi";

const fields = [["title", "Title", 200], ["description", "Description", 4000], ["expected_impact", "Expected impact", 2000]];

function Draft({ title, draft }) {
  return (
    <div className="version-item">
      <h3>{title}</h3>
      <strong>{draft.title}</strong>
      <p style={{ whiteSpace: "pre-wrap" }}>{draft.description}</p>
      <p>Expected impact: {draft.expected_impact}</p>
    </div>
  );
}

function CollaborationCard({ item, actor, onUpdate }) {
  const recipient = item.recipient === actor;
  const myChoice = recipient ? item.recipient_choice : item.requester_choice;
  const otherChoice = recipient ? item.requester_choice : item.recipient_choice;
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function respond(action) {
    setBusy(true);
    setError("");
    try {
      const updated = await respondToCollab(item.id, {
        actor, revision: item.revision, action,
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

  return (
    <section className="content-card">
      <div className="section-header">
        <h2>{item.ai_draft.title}</h2>
        <span className="status-badge">{({ pending: "Awaiting agreement", submitted: "Sent to Admin", declined: "Declined" })[item.status]}</span>
      </div>
      <p>{recipient ? `Invited by ${item.requester}` : `Invited ${item.recipient}`} · Matching idea {item.target_id}</p>
      <Draft title="AI combined draft" draft={item.ai_draft} />
      {item.custom_draft && <Draft title="Custom combined draft" draft={item.custom_draft} />}
      {item.idea_id && <Link to={`/user/ideas/${encodeURIComponent(item.idea_id)}`}>View submitted idea</Link>}
      {error && <p className="error-message" role="alert">{error}</p>}
      {item.status === "pending" && (
        <>
          <p>Choose the AI draft or propose your own combined idea. Both users must choose the same draft before the invited user can send it to Admin.</p>
          <div className="table-actions">
            <button type="button" className="secondary-button" aria-pressed={myChoice === "ai"} disabled={busy}
              onClick={() => respond("ai")}>{myChoice === "ai" ? "AI draft selected" : "Choose AI draft"}</button>
            {item.custom_draft && <button type="button" className="secondary-button" aria-pressed={myChoice === "custom"}
              disabled={busy} onClick={() => respond("custom")}>{myChoice === "custom" ? "Custom draft selected" : "Choose custom draft"}</button>}
            <button type="button" className="secondary-button" disabled={busy}
              onClick={() => setDraft({ ...(item.custom_draft || item.ai_draft) })}>Propose custom draft</button>
          </div>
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
          <div className="form-actions">
            <p>{otherChoice ? `Other participant chose the ${otherChoice === "ai" ? "AI" : "custom"} draft.` : "Waiting for the other participant to choose."}</p>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => respond("decline")}>Decline</button>
            {recipient && <button type="button" className="primary-button"
              disabled={busy || !myChoice || myChoice !== otherChoice}
              onClick={() => respond("approve")}>Approve and send to Admin</button>}
          </div>
        </>
      )}
    </section>
  );
}

export default function CollaborationsPage() {
  const actor = getSessionActor().actor.trim().toLowerCase();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchCollabs(actor));
    } catch (err) {
      setError(formatApiError(err, "Could not load collaborations."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchCollabs(actor).then((rows) => { if (active) setItems(rows); })
      .catch((err) => { if (active) setError(formatApiError(err, "Could not load collaborations.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [actor]);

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
      {items.map((item) => (
        <CollaborationCard key={item.id} item={item} actor={actor}
          onUpdate={(updated) => setItems((previous) => previous.map((entry) => entry.id === updated.id ? updated : entry))} />
      ))}
    </div>
  );
}
