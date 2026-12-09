import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Circle, CircleCheck, LockKeyhole } from "lucide-react";
import { useIdeas } from "../../context/IdeaContext";
import toast from "../../components/toastService";
import {
  calculateOverallProgress,
  createProgressTracking,
  progressStages
} from "../../data/progressStages";
import "./ProgressTracking.css";

function stageState(value) {
  if (value >= 100) return "Complete";
  if (value > 0) return "In progress";
  return "Not started";
}

function ProjectProgressCard({ idea, role, viewerEmail, updateIdeaProgress }) {
  const isOwner = role === "User" && idea.email === viewerEmail;
  const isAdmin = role === "Admin";
  const [tracking, setTracking] = useState(
    () => idea.progressTracking ?? createProgressTracking(idea.progress)
  );
  const [error, setError] = useState("");
  const overall = calculateOverallProgress(tracking.stageProgress);

  const updateStageProgress = (stage, value) => {
    const amount = Number(value);
    setTracking((previous) => ({
      ...previous,
      stageProgress: {
        ...previous.stageProgress,
        [stage]: amount
      }
    }));
    setError("");
  };

  const saveProgress = () => {
    const updated = updateIdeaProgress(idea.id, tracking);
    if (!updated) {
      const message = "Only this idea’s owner can update its progress.";
      setError(message);
      toast.error(message);
      return;
    }
    toast.success("Project progress updated.");
  };

  if (!isOwner && !isAdmin) {
    return (
      <article className="progress-project-card progress-project-brief">
        <div className="progress-project-topline">
          <span className="progress-project-category">{idea.category || "Innovation project"}</span>
          <span className="progress-overall-number">{idea.progress ?? overall}%</span>
        </div>
        <h3>{idea.title}</h3>
        <p className="progress-owner"><span>Project owner</span><strong>{idea.submittedBy || idea.email}</strong></p>
        <p className="progress-owner"><span>Projects</span><strong>{(idea.projects ?? []).join(", ") || "Not linked yet"}</strong></p>
        <p className="progress-owner"><span>Team</span><strong>{(idea.contributors ?? []).map(email => email.split("@")[0]).join(", ") || "Owner only"}</strong></p>
        <div className="overall-progress-track" role="img" aria-label={`${idea.title} progress ${idea.progress ?? overall}%`}>
          <span style={{ width: `${idea.progress ?? overall}%` }} />
        </div>
        <p className="progress-brief-note"><LockKeyhole size={14} /> Stage details are visible to the owner and admins.</p>
      </article>
    );
  }

  return (
    <article className={`progress-project-card ${isOwner ? "is-owner" : "is-admin"}`}>
      <div className="progress-project-topline">
        <span className="progress-project-category">{idea.category || "Innovation project"} · {idea.department || "Team not set"}</span>
        <span className="progress-overall-number">{overall}%</span>
      </div>
      <div className="progress-project-heading">
        <div>
          <h3>{idea.title}</h3>
          <p className="progress-owner"><span>Owner</span><strong>{idea.submittedBy || idea.email}</strong></p>
          <p className="progress-owner"><span>Projects</span><strong>{(idea.projects ?? []).join(", ") || "Not linked yet"}</strong></p>
          <p className="progress-owner"><span>Team</span><strong>{(idea.contributors ?? []).map(email => email.split("@")[0]).join(", ") || "Owner only"}</strong></p>
        </div>
        {isAdmin && (
          <Link className="progress-detail-link" to={`/admin/ideas/${idea.id}`}>
            Full idea <ArrowRight size={15} />
          </Link>
        )}
      </div>

      <div className="overall-progress-track" role="img" aria-label={`Overall project progress ${overall}%`}>
        <span style={{ width: `${overall}%` }} />
      </div>

      <div className="progress-controls-row">
        <label htmlFor={`current-stage-${idea.id}`}>Current stage</label>
        {isOwner ? (
          <select
            id={`current-stage-${idea.id}`}
            value={tracking.currentStage}
            onChange={(event) => setTracking((previous) => ({
              ...previous,
              currentStage: event.target.value
            }))}
          >
            {progressStages.map((stage) => <option key={stage}>{stage}</option>)}
          </select>
        ) : (
          <strong>{tracking.currentStage}</strong>
        )}
      </div>

      <div className="progress-board-scroll">
        <div className="progress-board-grid">
          {progressStages.map((stage, index) => {
            const value = Number(tracking.stageProgress?.[stage] ?? 0);
            const complete = value === 100;
            const active = tracking.currentStage === stage;
            const Icon = complete ? CircleCheck : Circle;

            return (
              <section className={`progress-stage-card ${active ? "active" : ""} ${complete ? "complete" : ""}`} key={stage}>
                <div className="progress-stage-head">
                  <span className="progress-stage-order">{String(index + 1).padStart(2, "0")}</span>
                  <Icon size={17} />
                </div>
                <h4>{stage}</h4>
                <p className="progress-stage-state">{stageState(value)}</p>
                <div className="progress-stage-track" role="img" aria-label={`${stage}: ${value}%`}>
                  <span style={{ width: `${value}%` }} />
                </div>
                <div className="progress-stage-value">
                  <strong>{value}%</strong>
                  {isOwner && <span>of stage</span>}
                </div>
                {isOwner && (
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={value}
                    aria-label={`${stage} completion percentage`}
                    onChange={(event) => updateStageProgress(stage, event.target.value)}
                  />
                )}
              </section>
            );
          })}
        </div>
      </div>

      {isOwner && (
        <div className="progress-save-row">
          {error && <p className="progress-save-error" role="alert">{error}</p>}
          <button className="primary-button" type="button" onClick={saveProgress}>
            <Check size={16} /> Save progress
          </button>
        </div>
      )}
    </article>
  );
}

export default function ProgressTracking({ role }) {
  const { ideas, updateIdeaProgress } = useIdeas();
  const viewerEmail = sessionStorage.getItem("email");
  const approvedIdeas = ideas
    .filter((idea) => ["Approved", "In Progress", "Delivered"].includes(idea.status))
    .sort((left, right) => left.title.localeCompare(right.title));

  return (
    <div className="progress-tracking-page">
      <div className="page-header">
        <div>
          <p className="progress-eyebrow">IDEALOOP · DELIVERY TRACKER</p>
          <h1>{role === "Admin" ? "Implementation overview" : "Project progress"}</h1>
          <p>{role === "Admin" ? "Review stage-by-stage delivery for approved ideas." : "Track approved ideas through each delivery stage."}</p>
        </div>
        <div className="progress-stage-key">
          <span><i className="stage-key-complete" /> Complete</span>
          <span><i className="stage-key-active" /> In progress</span>
        </div>
      </div>

      {approvedIdeas.length === 0 ? (
        <section className="progress-empty-state">
          <div className="progress-empty-mark"><CircleCheck size={28} /></div>
          <h2>No approved projects yet</h2>
          <p>Approved ideas will show up here when they are ready to move into delivery.</p>
        </section>
      ) : (
        <div className="progress-project-list">
          {approvedIdeas.map((idea) => (
            <ProjectProgressCard
              key={idea.id}
              idea={idea}
              role={role}
              viewerEmail={viewerEmail}
              updateIdeaProgress={updateIdeaProgress}
            />
          ))}
        </div>
      )}
    </div>
  );
}
