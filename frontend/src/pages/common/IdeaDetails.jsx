import { useEffect, useEffectEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Pencil,
  Rocket,
  Save,
  Sparkles,
  Trash2,
  X,
  BadgeCheck,
} from "lucide-react";

import toast from "../../components/toast";
import DeleteConfirmation from "../../components/DeleteConfirmation";
import { useIdeas } from "../../context/IdeaContext";
import {
  acceptVersion,
  analyseIdea,
  completeMilestone,
  fetchIdeaDetail,
  formatApiError,
  getSessionActor,
  improveIdea,
  overrideScore,
  postStatusUpdate,
  recordImpact,
  refineIdea,
  rejectVersion,
  startExecution,
  transitionIdea,
} from "../../api/idealoopApi";
import {
  calculateOverallScore,
  evaluationMetrics,
} from "../../data/evaluationMetrics";
import "./IdeaDetails.css";
import "./CollaborationsPage.css";

function formatDate(iso) {
  if (!iso) {
    return "—";
  }
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
}

function parseIdeaDescription(description = "") {
  const read = (label) =>
    description.match(new RegExp(`(?:^|\\n)${label}:\\s*([^\\n]+)`, "i"))?.[1]?.trim() || "";
  const meta = description.match(/Category:\s*([^|\n]+).*?Tech Stack:\s*([^|\n]+).*?Estimated Effort:\s*([^|\n]+).*?Timeline:\s*([^|\n]+)/i);
  const section = (label) =>
    description.match(new RegExp(`${label}:\\s*([\\s\\S]*?)(?=\\n\\n[A-Z][^:\\n]+:|$)`, "i"))?.[1]?.trim() || "";
  return {
    category: meta?.[1]?.trim() || read("Category"),
    techStack: meta?.[2]?.trim() || read("Tech Stack"),
    effort: meta?.[3]?.replace(/\D/g, "") || read("Estimated Effort").replace(/\D/g, ""),
    timeline: meta?.[4]?.replace(/\D/g, "") || read("Timeline").replace(/\D/g, ""),
    problem: section("Problem Statement"),
    solution: section("Proposed Solution"),
    futureScope: section("Future Scope"),
    risks: section("Risks & Dependencies"),
  };
}

function buildRevisionDescription(form) {
  const sections = [];
  if (form.problem.trim()) sections.push(`Problem Statement:\n${form.problem.trim()}`);
  if (form.solution.trim()) sections.push(`Proposed Solution:\n${form.solution.trim()}`);
  const meta = [
    form.category.trim() && `Category: ${form.category.trim()}`,
    form.techStack.trim() && `Tech Stack: ${form.techStack.trim()}`,
    form.effort.trim() && `Estimated Effort: ${form.effort.trim()} hours`,
    form.timeline.trim() && `Timeline: ${form.timeline.trim()} days`,
  ].filter(Boolean);
  if (meta.length) sections.push(meta.join(" | "));
  if (form.futureScope.trim()) sections.push(`Future Scope:\n${form.futureScope.trim()}`);
  if (form.risks.trim()) sections.push(`Risks & Dependencies:\n${form.risks.trim()}`);
  return sections.join("\n\n");
}

function IdeaDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { deleteIdea, canDeleteIdea, refreshIdeas } = useIdeas();

  const { actor, email, uiRole, backendRole } = getSessionActor();
  const isAdmin = uiRole === "Admin";

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("Review");
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Edit / Revise state
  const [editing, setEditing] = useState(false);
  const [reviseForm, setReviseForm] = useState({
    title: "",
    description: "",
    expected_impact: "",
    department: "",
    category: "",
    problem: "",
    solution: "",
    techStack: "",
    effort: "",
    timeline: "",
    futureScope: "",
    risks: "",
  });

  // Override state
  const [accepted, setAccepted] = useState({});
  const [overrideScores, setOverrideScores] = useState({});
  const [overrideReason, setOverrideReason] = useState("");

  // Admin decision state
  const [decisionReason, setDecisionReason] = useState("");
  const [previewId, setPreviewId] = useState(null);
  const [confirmStatus, setConfirmStatus] = useState("");

  // Execution state
  const [ownerInput, setOwnerInput] = useState("");
  const [updateBody, setUpdateBody] = useState("");
  const [impactInputs, setImpactInputs] = useState({});

  const loadDetail = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchIdeaDetail(id);
      setDetail(data);
      const idea = data.idea;
      if (isAdmin && ["Submitted", "Re-submitted", "Under Review"].includes(idea.status)) {
        setActiveTab("Review");
      }
      const parsed = parseIdeaDescription(idea.description);
      setReviseForm({
        title: idea.title || "",
        description: parsed.problem || idea.description || "",
        expected_impact: idea.expected_impact || "",
        department: idea.department || "",
        category: parsed.category,
        problem: parsed.problem,
        solution: parsed.solution,
        techStack: parsed.techStack,
        effort: parsed.effort,
        timeline: parsed.timeline,
        futureScope: parsed.futureScope,
        risks: parsed.risks,
      });
      setOwnerInput(idea.owner || idea.submitter || actor);

      const latestEv = data.ai_status === "done" ? data.evaluations?.at(-1) : null;
      if (latestEv?.scores) {
        const nextAccepted = {};
        const nextScores = {};
        for (const { key } of evaluationMetrics) {
          const effVal = latestEv.scores?.[key]?.score;
          const aiVal = latestEv.ai_scores?.[key]?.score;
          nextAccepted[key] = effVal === aiVal;
          nextScores[key] = effVal ?? aiVal ?? 3;
        }
        setAccepted(nextAccepted);
        setOverrideScores(nextScores);
      }

      const nextImpact = {};
      for (const m of data.impact || []) {
        nextImpact[m.id] = {
          realised: m.realised ?? m.planned ?? "",
          basis: m.basis || "estimated",
        };
      }
      setImpactInputs(nextImpact);
    } catch (err) {
      setError(formatApiError(err, "Unable to load idea details."));
    } finally {
      setLoading(false);
    }
  };
  const loadRouteIdea = useEffectEvent(loadDetail);

  useEffect(() => {
    const timer = setTimeout(() => loadRouteIdea(), 0);
    return () => clearTimeout(timer);
  }, [id]);

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    setError("");
    try {
      const result = await fn();
      await Promise.all([loadDetail(), refreshIdeas()]);
      if (successMsg) {
        toast.success(typeof successMsg === "function" ? successMsg(result) : successMsg);
      }
      return result;
    } catch (err) {
      const msg = formatApiError(err, "Action failed.");
      setError(msg);
      toast.error(msg);
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="content-card">
        <p role="status">Loading idea details?</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="content-card">
        <p className="error-message">{error || "Idea not found."}</p>
        <button
          className="secondary-button"
          onClick={() => navigate(isAdmin ? "/admin/all-ideas" : "/user/my-ideas")}
        >
          <ArrowLeft size={16} />
          Back to Ideas
        </button>
      </div>
    );
  }

  const idea = detail.idea;
  const latestEv = detail.ai_status === "done" ? detail.evaluations?.at(-1) : null;
  const scoredCriteria = Object.keys(latestEv?.ai_scores || {});
  const reviewedCriteria = new Set((latestEv?.overrides || []).map(({ criterion }) => criterion));
  const reviewedCriteriaCount = scoredCriteria.filter((criterion) => reviewedCriteria.has(criterion)).length;
  const hasReviewedEvaluation = scoredCriteria.length > 0
    && scoredCriteria.every((criterion) => reviewedCriteria.has(criterion));
  const latestAiOverall = latestEv?.ai_scores
    ? calculateOverallScore(latestEv.ai_scores, latestEv.weights)
    : null;
  const isEditable = ["Submitted", "Needs Revision"].includes(idea.status);
  const isContributor = (idea.contributors || []).some(
    (c) => String(c).toLowerCase() === email.toLowerCase()
  );
  const milestones = detail.milestones || [];
  const milestoneDone = milestones.filter((m) => m.done).length;

  const hasScoreOverride = evaluationMetrics.some(
    ({ key }) => accepted[key] === false
  );
  const draftEffectiveScores = Object.fromEntries(
    evaluationMetrics.map(({ key }) => [
      key,
      accepted[key]
        ? latestEv?.ai_scores?.[key]?.score
        : Number(overrideScores[key]),
    ])
  );
  const previewOverall = latestEv
    ? calculateOverallScore(draftEffectiveScores, latestEv.weights)
    : null;

  const tabs = ["Review", "Execution"];

  const handleSaveRevision = async () => {
    if (!reviseForm.title.trim() || !reviseForm.problem.trim() || !reviseForm.solution.trim()) {
      toast.error("Title, problem statement and proposed solution are required.");
      return;
    }
    const description = buildRevisionDescription(reviseForm);
    const res = await runAction(
      () =>
        refineIdea(idea.id, {
          author: actor,
          title: reviseForm.title.trim(),
          description,
          expected_impact: reviseForm.expected_impact.trim(),
        }),
      (r) =>
        r?.delta !== null && r?.delta !== undefined
          ? `Revision saved and rescored! Score change: ${r.delta >= 0 ? "+" : ""}${r.delta}`
          : "Revision saved and rescored!"
    );
    if (res) {
      setEditing(false);
    }
  };

  const handleSaveOverrides = async () => {
    if (!latestEv) {
      return;
    }
    const changed = evaluationMetrics.filter(({ key }) => latestEv.ai_scores?.[key]?.score != null);

    if (changed.length === 0) {
      toast.info("No score changes to save.");
      return;
    }

    for (const { key, label } of changed) {
      const val = Number(
        accepted[key] ? latestEv.ai_scores?.[key]?.score : overrideScores[key]
      );
      if (!Number.isInteger(val) || val < 1 || val > 5) {
        toast.error(`Score for ${label} must be an integer between 1 and 5.`);
        return;
      }
    }

    const hasManualOverride = changed.some(({ key }) => accepted[key] === false);
    const justification = hasManualOverride
      ? overrideReason.trim()
      : "Accepted AI score as the final admin score.";
    if (hasManualOverride && !justification) {
      toast.error("Please provide an override justification.");
      return;
    }

    await runAction(async () => {
      for (const { key } of changed) {
        const val = Number(
          accepted[key] ? latestEv.ai_scores?.[key]?.score : overrideScores[key]
        );
        await overrideScore(idea.id, {
          criterion: key,
          score: val,
          reason: justification,
          actor,
          role: backendRole,
        });
      }
    }, "Score overrides saved!");
  };

  const handleTransition = async (targetStatus) => {
    const needsReason = ["Approved", "Needs Revision", "Rejected"].includes(targetStatus);
    if (needsReason && !decisionReason.trim()) {
      document.getElementById("decisionFeedback")?.focus();
      toast.error("Please enter a decision reason or justification.");
      return;
    }
    setConfirmStatus(targetStatus);
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      const ok = await deleteIdea(idea.id);
      if (ok) {
        toast.success("Idea deleted successfully!");
        navigate(isAdmin ? "/admin/all-ideas" : "/user/my-ideas", { replace: true });
      } else {
        toast.error("Unable to delete this idea.");
      }
    } catch (err) {
      toast.error(formatApiError(err, "Unable to delete this idea."));
    } finally {
      setBusy(false);
      setShowDeleteModal(false);
    }
  };

  return (
    <div className="idea-details-page" aria-busy={busy || loading}>
      {confirmStatus && (
        <dialog open className="signout-dialog" aria-labelledby="status-confirm-title">
          <h2 id="status-confirm-title">Confirm decision: {confirmStatus}</h2>
          <p>This decision will be recorded and the submitter will be notified.</p>
          <div className="signout-dialog-actions">
            <button type="button" className="secondary-button" onClick={() => setConfirmStatus("")}>Cancel</button>
            <button type="button" className="primary-button" onClick={async () => {
              const targetStatus = confirmStatus;
              setConfirmStatus("");
              await runAction(async () => {
                await transitionIdea(idea.id, {
                  to: targetStatus,
                  actor,
                  role: backendRole,
                  reason: decisionReason.trim(),
                });
              }, `Idea moved to ${targetStatus}!`);
            }}>Confirm decision</button>
          </div>
        </dialog>
      )}
      <button
        className="secondary-button back-button"
        onClick={() => {
          const draftId = sessionStorage.getItem("idealoop-similar-draft");
          if (!isAdmin && draftId) {
            sessionStorage.removeItem("idealoop-similar-draft");
            navigate(`/user/new-idea?draftId=${encodeURIComponent(draftId)}`);
            return;
          }
          navigate(isAdmin ? "/admin/all-ideas" : "/user/my-ideas");
        }}
      >
        <ArrowLeft size={16} />
        Back to Ideas
      </button>

      <div className="page-header">
        <div>
          <h1>{idea.title}</h1>
          <p>
            {idea.id} | Version v{detail.current_version} |{" "}
            {idea.department || "General"} | Submitter: {idea.submitter || "—"}
          </p>
        </div>

        <div className="table-actions">
          <span
            className={`status-badge ${(idea.status || "")
              .toLowerCase()
              .replaceAll(" ", "-")}`}
          >
            {idea.status}
          </span>

          {detail.ai_status === "pending" &&
            !["Merged", "Collabed", "Delivered", "Rejected"].includes(idea.status) && (
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={() =>
                  runAction(() => analyseIdea(idea.id), "AI analysis completed!")
                }
              >
                <Sparkles size={16} />
                Retry AI Analysis
              </button>
            )}

          {isEditable && !isAdmin && isContributor && (
            <button type="button" className="secondary-button" disabled={busy} onClick={async () => {
              await runAction(async () => {
                const result = await improveIdea(idea.id, actor, backendRole);
                if (result.proposal) setPreviewId(idea.id);
                return result;
              }, (result) => result.proposal ? "Improvement preview ready." : result.reason);
            }}>
              <Sparkles size={16} /> Improve with AI
            </button>
          )}

          {canDeleteIdea(idea) && (
            <button
              type="button"
              className="danger-button"
              disabled={busy}
              onClick={() => setShowDeleteModal(true)}
            >
              <Trash2 size={16} />
              Delete
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {detail.pending_proposal && isEditable && !isAdmin && isContributor && previewId === idea.id && (
        <div className="ai-proposal-banner">
          <div className="section-header" style={{ marginBottom: "10px" }}>
            <div className="hint-header">
              <Sparkles size={18} />
              <strong>
                AI improvement preview
              </strong>
            </div>
            <div className="table-actions">
              {(isAdmin || isContributor) && (
                <>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          acceptVersion(
                            idea.id,
                            detail.pending_proposal.version,
                            actor,
                            backendRole
                          ),
                        (r) => r.ai_status === "pending"
                          ? "New version saved. AI scoring is pending."
                          : "New version accepted and scored."
                      )
                    }
                  >
                    <Check size={15} />
                    Accept and create version
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          rejectVersion(
                            idea.id,
                            detail.pending_proposal.version,
                            actor,
                            backendRole,
                            "Rejected in UI"
                          ),
                        "Preview discarded."
                      )
                    }
                  >
                    <X size={15} />
                    Discard preview
                  </button>
                </>
              )}
            </div>
          </div>

          <p className="muted-text" style={{ marginBottom: "10px" }}>
            {detail.pending_proposal.change_summary}
          </p>

          <div className="proposal-diff-grid">
            <div>
              <strong>Proposed Title:</strong>
              <p className="detail-value">{detail.pending_proposal.title}</p>
            </div>
            <div>
              <strong>Proposed Expected Impact:</strong>
              <p className="detail-value">
                {detail.pending_proposal.expected_impact}
              </p>
            </div>
            <div className="full-width">
              <strong>Proposed Description:</strong>
              <p className="detail-value">{detail.pending_proposal.description}</p>
            </div>
          </div>
        </div>
      )}

      {isAdmin && detail.approved_matches?.length > 0 && (
        <section className="content-card">
          <h2>Matches approved ideas</h2>
          <ul>
            {detail.approved_matches.map((match) => (
              <li key={match.id}>
                <Link to={`/admin/ideas/${encodeURIComponent(match.id)}`}>{match.id} ? {match.title}</Link>
                <p>{match.explanation}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {idea.status === "Collabed" && (
        <section className="content-card">
          <p>This original idea was combined into {idea.parent_id}.</p>
          <Link to={isAdmin ? "/admin/collaborations" : "/user/collaborations"}>Open Collabs</Link>
        </section>
      )}

      {detail.decision?.reason && (
        <section className="content-card">
          <h2>Decision: {detail.decision.to}</h2>
          <p>{detail.decision.reason}</p>
        </section>
      )}

      <div className="evaluation-summary">
        <div className="score-card">
          <p>AI Score</p>
          <h2>{latestAiOverall != null ? `${latestAiOverall} / 5` : "Pending"}</h2>
        </div>
        <div className="score-card">
          <p>Final Score</p>
          <h2>{latestEv?.overrides?.length ? `${latestEv.overall} / 5` : latestAiOverall != null ? `${latestAiOverall} / 5` : "Pending"}</h2>
        </div>
      </div>

      <div className="details-tabs">
        {tabs.map((tab) => (
          <button
            key={tab}
            className={activeTab === tab ? "active" : ""}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {activeTab === "Review" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Idea Information</h2>
            {isContributor && isEditable && !editing && (
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => {
                  const parsed = parseIdeaDescription(idea.description);
                  setReviseForm({
                    title: idea.title || "",
                    description: parsed.problem || idea.description || "",
                    expected_impact: idea.expected_impact || "",
                    department: idea.department || "",
                    category: parsed.category,
                    problem: parsed.problem,
                    solution: parsed.solution,
                    techStack: parsed.techStack,
                    effort: parsed.effort,
                    timeline: parsed.timeline,
                    futureScope: parsed.futureScope,
                    risks: parsed.risks,
                  });
                  setEditing(true);
                }}
              >
                <Pencil size={16} />
                Revise Idea
              </button>
            )}
          </div>

          <div className="form-grid">
            <div className="field full-width">
              <label htmlFor="rev-title">Title</label>
              {editing ? (
                <input
                  id="rev-title"
                  value={reviseForm.title}
                  onChange={(e) =>
                    setReviseForm({ ...reviseForm, title: e.target.value })
                  }
                />
              ) : (
                <p className="detail-value">{idea.title}</p>
              )}
            </div>

            <div className="field">
              <label>Department</label>
              {editing ? (
                <input value={reviseForm.department} maxLength={30} onChange={(e)=>setReviseForm({...reviseForm,department:e.target.value})}/>
              ) : <p className="detail-value">{idea.department || "Not specified"}</p>}
            </div>

            {editing && (
              <div className="field">
                <label htmlFor="rev-category">Category</label>
                <input id="rev-category" value={reviseForm.category} maxLength={40} onChange={(e)=>setReviseForm({...reviseForm,category:e.target.value})}/>
              </div>
            )}

            <div className="field">
              <label>Contributors</label>
              <p className="detail-value">
                {(idea.contributors || []).join(", ") || idea.submitter || "—"}
              </p>
            </div>


            {!editing && (
              <div className="field">
                <label>Execution Owner</label>
                <p className="detail-value">{idea.owner || "Unassigned"}</p>
              </div>
            )}

            <div className="field full-width">
              <label htmlFor="rev-desc">Description</label>
              {editing ? (
                <textarea
                  id="rev-desc"
                  rows={6}
                  value={reviseForm.problem}
                  onChange={(e) =>
                    setReviseForm({ ...reviseForm, problem: e.target.value })
                  }
                  maxLength={1200}
                />
              ) : (
                <p className="detail-value">{idea.description}</p>
              )}
            </div>

            {editing && (
              <div className="field full-width">
                <label htmlFor="rev-solution">Proposed Solution</label>
                <textarea id="rev-solution" rows={5} value={reviseForm.solution} maxLength={1200} onChange={(e)=>setReviseForm({...reviseForm,solution:e.target.value})}/>
                <small className="char-limit">{reviseForm.solution.length}/1200 characters</small>
              </div>
            )}

            {editing && (
              <>
                <div className="field"><label>Technology Stack</label><input value={reviseForm.techStack} maxLength={200} onChange={(e)=>setReviseForm({...reviseForm,techStack:e.target.value})}/><small className="char-limit">{reviseForm.techStack.length}/200 characters</small></div>
                <div className="field"><label>Estimated Effort (hours)</label><input type="number" min="1" max="99999" value={reviseForm.effort} onChange={(e)=>setReviseForm({...reviseForm,effort:e.target.value})}/></div>
                <div className="field"><label>Implementation Timeline (days)</label><input type="number" min="1" max="99999" value={reviseForm.timeline} onChange={(e)=>setReviseForm({...reviseForm,timeline:e.target.value})}/></div>
                <div className="field full-width"><label>Future Expansion Scope</label><textarea rows={3} maxLength={1000} value={reviseForm.futureScope} onChange={(e)=>setReviseForm({...reviseForm,futureScope:e.target.value})}/><small className="char-limit">{reviseForm.futureScope.length}/1000 characters</small></div>
                <div className="field full-width"><label>Risks and Dependencies</label><textarea rows={3} maxLength={1000} value={reviseForm.risks} onChange={(e)=>setReviseForm({...reviseForm,risks:e.target.value})}/><small className="char-limit">{reviseForm.risks.length}/1000 characters</small></div>
              </>
            )}

            <div className="field full-width">
              <label htmlFor="rev-impact">Expected Impact</label>
              {editing ? (
                <textarea
                  id="rev-impact"
                  rows={3}
                  value={reviseForm.expected_impact}
                  onChange={(e) =>
                    setReviseForm({
                      ...reviseForm,
                      expected_impact: e.target.value,
                    })
                  }
                />
              ) : (
                <p className="detail-value">
                  {idea.expected_impact || "Not provided"}
                </p>
              )}
            </div>
          </div>

          {editing && (
            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={handleSaveRevision}
              >
                <Save size={16} />
                {busy ? "Saving & Rescoring..." : "Save Revision & Rescore"}
              </button>
            </div>
          )}
        </section>
      )}

      {/* AI EVALUATION */}
      {activeTab === "Review" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Evaluation & Rubric (1–5 Scale)</h2>
          </div>

          {!latestEv ? (
            <p className="muted-text">
              AI evaluation is pending. Use "Retry AI Analysis" to finish the initial evaluation.
            </p>
          ) : (
            <>
              <div className="table-wrapper">
                <table className="evaluation-table">
                  <thead>
                    <tr>
                      <th>Metric (Weight)</th>
                      <th>Score</th>
                      <th>Rationale & Confidence</th>
                      {isAdmin && <th>Accept AI</th>}
                      {isAdmin && <th>Admin score</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {evaluationMetrics.map(({ key, label, weight }) => {
                      const aiItem = latestEv.ai_scores?.[key] || {};
                      const effItem = latestEv.scores?.[key] || {};
                      const isAccepted = accepted[key] ?? true;

                      return (
                        <tr key={key}>
                          <td>
                            <strong>{label}</strong>
                            <div className="muted-text">
                              {Math.round((latestEv.weights?.[key] ?? weight) * 100)}%
                            </div>
                          </td>
                          <td>
                            <span className="ai-score">{aiItem.score ?? "—"} / 5</span>
                            {effItem.score != null && aiItem.score != null && effItem.score !== aiItem.score && (
                              <BadgeCheck size={15} aria-label="Admin override" title="Admin override" style={{ marginLeft: "6px", verticalAlign: "middle", color: "#9a3412" }} />
                            )}
                          </td>
                          <td>
                            <div style={{ fontSize: "13px", lineHeight: 1.45 }}>
                              {aiItem.rationale || "—"}
                            </div>
                            <small className="muted-text">
                              Confidence: {aiItem.confidence || "—"}
                            </small>
                          </td>
                          {isAdmin && (
                            <td>
                              <input
                                type="checkbox"
                                className="score-checkbox"
                                aria-label={`Accept AI score for ${label}`}
                                checked={isAccepted}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setAccepted((prev) => ({ ...prev, [key]: checked }));
                                  if (checked) {
                                    setOverrideScores((prev) => ({
                                      ...prev,
                                      [key]: aiItem.score ?? 3,
                                    }));
                                  }
                                }}
                              />
                            </td>
                          )}
                          {isAdmin && (
                            <td>
                              <input
                                className="score-input"
                                type="number"
                                min="1"
                                max="5"
                                step="1"
                                disabled={isAccepted}
                                aria-label={`Override score for ${label}`}
                                value={
                                  isAccepted
                                    ? aiItem.score ?? ""
                                    : overrideScores[key] ?? ""
                                }
                                onChange={(e) =>
                                  setOverrideScores((prev) => ({
                                    ...prev,
                                    [key]: String(Math.max(1, Math.min(5, Number(e.target.value) || 1))),
                                  }))
                                }
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Weighted Overall</th>
                      <th>{latestAiOverall ?? "—"} / 5</th>
                      <th></th>
                      {isAdmin && <th></th>}
                      {isAdmin && <th>{previewOverall ?? latestEv.overall} / 5</th>}
                    </tr>
                  </tfoot>
                </table>
              </div>

              {isAdmin && hasScoreOverride && (
                <div className="field override-section">
                  <label htmlFor="overrideReason">Override Justification *</label>
                  <textarea
                    id="overrideReason"
                    rows={3}
                    placeholder="Explain why you are overriding the AI score(s)..."
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                  />
                </div>
              )}

              {isAdmin && (
                <div className="form-actions">
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy}
                    onClick={handleSaveOverrides}
                  >
                    <Save size={16} />
                    Save Final Scores
                  </button>
                </div>
              )}

              {Object.keys(latestEv.suggestions || {}).length > 0 && (
                <div className="recommendations-section">
                  <h3>AI Improvement Insights</h3>
                  {latestEv.suggestions.mvp_scope && (
                    <p style={{ marginBottom: "10px" }}>
                      <strong>MVP Scope:</strong> {latestEv.suggestions.mvp_scope}
                    </p>
                  )}
                  {latestEv.suggestions.success_metrics?.length > 0 && (
                    <>
                      <strong>Success Metrics:</strong>
                      <ul>
                        {latestEv.suggestions.success_metrics.map((m, idx) => (
                          <li key={idx}>{m}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {latestEv.suggestions.edge_cases?.length > 0 && (
                    <>
                      <strong>Edge Cases:</strong>
                      <ul>
                        {latestEv.suggestions.edge_cases.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {latestEv.suggestions.risks?.length > 0 && (
                    <>
                      <strong>Risks:</strong>
                      <ul>
                        {latestEv.suggestions.risks.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* OVERLAPS & MERGES */}
      {/* EXECUTION */}
      {activeTab === "Execution" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Execution & Impact Tracking</h2>
            {isAdmin && idea.status === "In Progress" && (
              <button
                type="button"
                className="decision-button approve"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () =>
                      transitionIdea(idea.id, {
                        to: "Delivered",
                        actor,
                        role: backendRole,
                        reason: "Execution completed",
                      }),
                    "Idea marked Delivered!"
                  )
                }
              >
                Mark Delivered
              </button>
            )}
          </div>

          {["Approved", "In Progress", "Delivered"].includes(idea.status) && (
            <p>Current stage: {detail.implementation_progress?.stage || "Not set"}</p>
          )}


          {idea.status === "Approved" && isAdmin && (
            <div className="version-item" style={{ marginBottom: "20px" }}>
              <h3>Start Execution (AI Execution Plan)</h3>
              <div className="field" style={{ marginTop: "10px" }}>
                <label htmlFor="execOwner">Implementation Owner</label>
                <input
                  id="execOwner"
                  value={ownerInput}
                  onChange={(e) => setOwnerInput(e.target.value)}
                  placeholder="Enter owner email or name"
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy || !ownerInput.trim()}
                  onClick={() =>
                    runAction(
                      () =>
                        startExecution(idea.id, {
                          owner: ownerInput.trim(),
                          actor,
                          role: backendRole,
                        }),
                      "Execution started with AI milestones & impact targets!"
                    )
                  }
                >
                  <Rocket size={15} />
                  Start Execution
                </button>
              </div>
            </div>
          )}

          {!["Approved", "In Progress", "Delivered"].includes(idea.status) && (
            <p className="muted-text">
              Execution planning becomes available once an idea is Approved.
            </p>
          )}

          {milestones.length > 0 && (
            <>
              <h3 style={{ marginBottom: "10px" }}>
                Milestones ({milestoneDone}/{milestones.length})
              </h3>
              {milestones.map((m) => (
                <div key={m.id} className="version-item">
                  <div className="section-header" style={{ marginBottom: "6px" }}>
                    <strong>
                      {m.title} (Week {m.due_in_weeks})
                    </strong>
                    {m.done ? (
                      <span className="status-badge approved">Done</span>
                    ) : (
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={busy || idea.status !== "In Progress"}
                        onClick={() =>
                          runAction(
                            () => completeMilestone(m.id, actor),
                            `Milestone "${m.title}" completed!`
                          )
                        }
                      >
                        <Check size={14} />
                        Mark Done
                      </button>
                    )}
                  </div>
                  <p>Done when: {m.done_when}</p>
                </div>
              ))}
            </>
          )}

          {(detail.impact || []).length > 0 && (
            <div style={{ marginTop: "22px" }}>
              <h3 style={{ marginBottom: "10px" }}>Impact Metrics</h3>
              {detail.impact.map((m) => {
                const draft = impactInputs[m.id] || {
                  realised: m.realised ?? m.planned ?? "",
                  basis: m.basis || "estimated",
                };
                return (
                  <div key={m.id} className="version-item">
                    <strong>{m.metric}</strong>
                    <p>
                      Planned: {m.planned} | Realised: {m.realised ?? "—"} ({m.basis})
                      {m.variance_pct !== null && ` | Variance: ${m.variance_pct}%`}
                    </p>
                    <p>
                      Baseline: {m.baseline} | Measurement: {m.measurement}
                    </p>
                    <div className="table-toolbar" style={{ marginTop: "10px", marginBottom: 0 }}>
                      <input
                        type="number"
                        aria-label={`Realised impact for ${m.metric}`}
                        value={draft.realised}
                        onChange={(e) =>
                          setImpactInputs((prev) => ({
                            ...prev,
                            [m.id]: { ...draft, realised: e.target.value },
                          }))
                        }
                        style={{
                          padding: "8px 10px",
                          border: "1px solid #cbd5e1",
                          borderRadius: "6px",
                          width: "140px",
                        }}
                      />
                      <select
                        value={draft.basis}
                        onChange={(e) =>
                          setImpactInputs((prev) => ({
                            ...prev,
                            [m.id]: { ...draft, basis: e.target.value },
                          }))
                        }
                      >
                        <option value="estimated">estimated</option>
                        <option value="measured">measured</option>
                      </select>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={busy || draft.realised === ""}
                        onClick={() =>
                          runAction(
                            () =>
                              recordImpact(m.id, {
                                realised: Number(draft.realised),
                                basis: draft.basis,
                                actor,
                              }),
                            "Impact metric updated!"
                          )
                        }
                      >
                        Record Impact
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(idea.status === "In Progress" || idea.status === "Delivered") && (
            <div style={{ marginTop: "22px" }}>
              <h3 style={{ marginBottom: "10px" }}>Status Updates</h3>
              {(detail.status_updates || []).map((u, idx) => (
                <div key={idx} className="version-item">
                  <div className="section-header" style={{ marginBottom: "4px" }}>
                    <strong>{u.author}</strong>
                    <small className="muted-text">{formatDate(u.at)}</small>
                  </div>
                  <p style={{ color: "#1e293b" }}>{u.body}</p>
                </div>
              ))}
              <div className="field" style={{ marginTop: "12px" }}>
                <label htmlFor="statusUpdateBody">Post Progress Update</label>
                <textarea
                  id="statusUpdateBody"
                  rows={2}
                  value={updateBody}
                  onChange={(e) => setUpdateBody(e.target.value)}
                  placeholder="Share progress, blockers, or release notes..."
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy || !updateBody.trim()}
                  onClick={async () => {
                    const res = await runAction(
                      () => postStatusUpdate(idea.id, actor, updateBody.trim()),
                      "Status update posted!"
                    );
                    if (res) {
                      setUpdateBody("");
                    }
                  }}
                >
                  Post Update
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {idea.id.startsWith("COLLAB-") && (isAdmin || isContributor) && (
        <section className="content-card">
          <div className="section-header"><h2>Shared Activity Log</h2></div>
          <ul className="collab-invitations">
            {[...(detail.audit_trail || [])].reverse().map((event, index) => (
              <li key={`${event.at}-${index}`}>
                <strong>{event.action.replaceAll("_", " ")}</strong>
                <span>{event.actor} ? {formatDate(event.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ADMIN DECISION PANEL */}
      {activeTab === "Review" && isAdmin && ["Submitted", "Re-submitted", "Under Review", "Needs Revision"].includes(idea.status) && (
        <section className="content-card">
          <div className="section-header">
            <h2>Admin Decision</h2>
          </div>

          <div className="field">
            <label htmlFor="decisionFeedback">Decision Reason / Justification *</label>
            <textarea
              id="decisionFeedback"
              rows={3}
              required
              value={decisionReason}
              placeholder="Required when approving, requesting revision, or rejecting..."
              onChange={(e) => setDecisionReason(e.target.value)}
            />
          </div>

          <div className="decision-actions">

            {["Submitted", "Re-submitted", "Under Review"].includes(idea.status) && (
              <>
                <button
                  type="button"
                  className="decision-button approve"
                  disabled={busy || !hasReviewedEvaluation}
                  onClick={() => handleTransition("Approved")}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="decision-button revision"
                  disabled={busy || !hasReviewedEvaluation}
                  onClick={() => handleTransition("Needs Revision")}
                >
                  Request Revision
                </button>
              </>
            )}

            {["Submitted", "Re-submitted", "Under Review", "Needs Revision"].includes(idea.status) && (
              <button
                type="button"
                className="decision-button reject"
                disabled={busy || !hasReviewedEvaluation}
                onClick={() => handleTransition("Rejected")}
              >
                Reject Idea
              </button>
            )}

            {!hasReviewedEvaluation && (
              <p className="muted-text review-score-required">
                Final scores saved for {reviewedCriteriaCount} of {scoredCriteria.length} criteria. Save all final scores before making a decision.
              </p>
            )}

          </div>
        </section>
      )}

      {showDeleteModal && (
        <DeleteConfirmation
          busy={busy}
          idea={idea}
          onConfirm={handleDelete}
          onCancel={() => !busy && setShowDeleteModal(false)}
        />
      )}
    </div>
  );
}

export default IdeaDetails;
