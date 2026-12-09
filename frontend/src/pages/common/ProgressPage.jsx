import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChartNoAxesCombined, RefreshCw } from "lucide-react";

import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";
import { fetchProgressProjects, formatApiError, getSessionActor, saveImplementationProgress } from "../../api/idealoopApi";
import "./ProgressPage.css";

const stages = ["Design", "Development", "Testing", "Maintenance", "Live"];

function ProgressPage() {
  const navigate = useNavigate();
  const { refreshIdeas } = useIdeas();
  const { uiRole, actor, backendRole } = getSessionActor();
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const prefix = uiRole === "Admin" ? "/admin" : "/user";
  const detailPath = (idea) => `${prefix}/ideas/${encodeURIComponent(idea.id)}`;

  const [executionIdeas, setExecutionIdeas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProjects = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const projects = await fetchProgressProjects(actor, backendRole, signal);
      if (!signal?.aborted) {
        setExecutionIdeas(projects.map((idea) => ({
          ...idea,
          adminScore: idea.has_override ? idea.overall : null,
        })));
      }
    } catch (err) {
      if (!signal?.aborted) setError(formatApiError(err, "Could not load progress tracking."));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [actor, backendRole]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => void loadProjects(controller.signal), 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadProjects]);

  const canEdit = (idea) => actor !== "anonymous" &&
    [idea.owner || idea.submitter, ...(idea.id.startsWith("COLLAB-") ? idea.contributors || [] : [])]
      .some((person) => (person || "").trim().toLowerCase() === actor.trim().toLowerCase());

  async function save(idea) {
    setSaving(idea.id);
    setFeedback(null);
    try {
      await saveImplementationProgress(idea.id, { actor, stage: drafts[idea.id] });
      await Promise.all([loadProjects(), refreshIdeas()]);
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[idea.id];
        return next;
      });
      setFeedback({ message: `Progress saved for ${idea.title}.` });
    } catch (err) {
      setFeedback({ message: formatApiError(err, "Could not save progress."), error: true });
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="tracking-page">
      <header className="tracking-hero">
        <span className="tracking-hero-icon"><ChartNoAxesCombined size={24} aria-hidden="true" /></span>
        <div>
          <h1>Progress Tracking</h1>
          <p>Update your projects and follow approved ideas through delivery.</p>
        </div>
        <button className="secondary-button" onClick={() => void loadProjects()} disabled={loading || saving !== null}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </button>
      </header>

      {error && <div className="error-message" role="alert">{error}</div>}

      <section className="content-card">
        <div className="section-header">
          <h2>Approved projects ({executionIdeas.length})</h2>
        </div>
        {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
        <IdeaTable ideas={executionIdeas} showUser onView={(idea) => navigate(detailPath(idea))}
          renderProgress={(idea) => canEdit(idea) ? (
            <select className="tracking-stage-dropdown" aria-label={`Progress stage for ${idea.title}`}
              value={drafts[idea.id] ?? (stages.includes(idea.progress_stage) ? idea.progress_stage : "")}
              disabled={saving === idea.id}
              onChange={(event) => setDrafts({ ...drafts, [idea.id]: event.target.value })}>
              <option value="" disabled>{idea.progress_stage || "Select stage"}</option>
              {stages.map((stage) => <option key={stage}>{stage}</option>)}
            </select>
          ) : <span>{idea.progress_stage || "Stage not set"}</span>}
          renderActions={(idea) => canEdit(idea) && (
            <button type="button" className="primary-button" disabled={!drafts[idea.id] || saving !== null}
              onClick={() => save(idea)}>{saving === idea.id ? "Saving?" : "Save"}</button>
          )} />
      </section>
    </div>
  );
}

export default ProgressPage;
