import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GitMerge, RefreshCw } from "lucide-react";

import toast from "../../components/toast";
import { useIdeas } from "../../context/IdeaContext";
import {
  acceptMerge,
  fetchDashboard,
  formatApiError,
  getSessionActor,
  rejectMerge,
} from "../../api/idealoopApi";

function CollaborationsPage() {
  const navigate = useNavigate();
  const { refreshIdeas } = useIdeas();
  const { actor, uiRole, backendRole } = getSessionActor();
  const isAdmin = uiRole === "Admin";
  const prefix = isAdmin ? "/admin" : "/user";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const dash = await fetchDashboard();
      setData(dash);
    } catch (err) {
      setError(formatApiError(err, "Unable to load collaborations."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleMergeDecision = async (proposalId, accept) => {
    setBusy(true);
    try {
      if (accept) {
        const res = await acceptMerge(proposalId, actor, backendRole);
        toast.success(`Merged into initiative ${res?.initiative?.id || ""}!`);
      } else {
        await rejectMerge(proposalId, actor, backendRole);
        toast.info("Merge proposal rejected.");
      }
      await Promise.all([load(), refreshIdeas()]);
    } catch (err) {
      toast.error(formatApiError(err, "Unable to decide merge proposal."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Collaborations, Overlaps & Merges</h1>
          <p>View merged initiatives, duplicate/complementary links, and open merge proposals.</p>
        </div>
        <button className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <section className="content-card">
        <div className="section-header">
          <h2>Open Merge Proposals ({data?.open_merge_proposals?.length || 0})</h2>
        </div>

        {!data?.open_merge_proposals?.length ? (
          <p className="muted-text">No open merge proposals right now.</p>
        ) : (
          data.open_merge_proposals.map((mp) => (
            <div key={mp.id} className="version-item">
              <div className="section-header" style={{ marginBottom: "8px" }}>
                <strong>
                  Proposal #{mp.id}: {mp.parent_title}
                </strong>
                <div className="table-actions">
                  {(mp.children || []).map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      className="secondary-button"
                      onClick={() => navigate(`${prefix}/ideas/${encodeURIComponent(cid)}`)}
                    >
                      {cid}
                    </button>
                  ))}
                </div>
              </div>
              {isAdmin && (
                <div className="form-actions" style={{ marginTop: "10px", paddingTop: "10px" }}>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy}
                    onClick={() => handleMergeDecision(mp.id, false)}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy}
                    onClick={() => handleMergeDecision(mp.id, true)}
                  >
                    <GitMerge size={15} />
                    Accept Merge
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </section>

      <section className="content-card">
        <div className="section-header">
          <h2>Merged Initiatives ({data?.clusters?.length || 0})</h2>
        </div>
        {!data?.clusters?.length ? (
          <p className="muted-text">No merged initiatives yet.</p>
        ) : (
          data.clusters.map((cluster) => (
            <div key={cluster.initiative} className="version-item">
              <div className="section-header" style={{ marginBottom: "6px" }}>
                <button
                  type="button"
                  className="link-button"
                  onClick={() =>
                    navigate(`${prefix}/ideas/${encodeURIComponent(cluster.initiative)}`)
                  }
                >
                  {cluster.initiative}: {cluster.title}
                </button>
                <span className="status-badge">{cluster.status}</span>
              </div>
              <p>
                <strong>Child Ideas:</strong> {(cluster.children || []).join(", ")}
              </p>
              <p>
                <strong>Credited Contributors:</strong>{" "}
                {(cluster.contributors || []).join(", ") || "—"}
              </p>
            </div>
          ))
        )}
      </section>

      <section className="content-card">
        <div className="section-header">
          <h2>Detected Overlap Links ({data?.overlap_links?.length || 0})</h2>
        </div>
        {!data?.overlap_links?.length ? (
          <p className="muted-text">No overlap links recorded yet.</p>
        ) : (
          data.overlap_links.map((link, idx) => (
            <div key={idx} className="version-item">
              <div className="section-header" style={{ marginBottom: "6px" }}>
                <div>
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => navigate(`${prefix}/ideas/${encodeURIComponent(link.a)}`)}
                  >
                    {link.a}
                  </button>{" "}
                  ↔{" "}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => navigate(`${prefix}/ideas/${encodeURIComponent(link.b)}`)}
                  >
                    {link.b}
                  </button>
                </div>
                <span className="status-badge">{link.relation}</span>
              </div>
              <p>{link.explanation}</p>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export default CollaborationsPage;
