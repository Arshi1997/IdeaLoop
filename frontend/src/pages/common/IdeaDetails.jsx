import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  GitMerge,
  MessageSquare,
  Pencil,
  RefreshCw,
  Rocket,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";

import toast from "../../components/toast";
import DeleteConfirmation from "../../components/DeleteConfirmation";
import { useIdeas } from "../../context/IdeaContext";
import {
  acceptMerge,
  acceptVersion,
  addComment,
  analyseIdea,
  assignReviewer,
  checkOverlaps,
  completeMilestone,
  evaluateIdea,
  fetchIdeaDetail,
  formatApiError,
  getDiscussionSummary,
  getSessionActor,
  improveIdea,
  joinIdea,
  overrideScore,
  postStatusUpdate,
  recordImpact,
  refineIdea,
  rejectMerge,
  rejectVersion,
  startExecution,
  transitionIdea,
} from "../../api/idealoopApi";
import {
  calculateOverallScore,
  evaluationMetrics,
} from "../../data/evaluationMetrics";
import "./IdeaDetails.css";

function formatDate(iso) {
  if (!iso) {
    return "—";
  }
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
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
  const [activeTab, setActiveTab] = useState("Overview");
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Edit / Revise state
  const [editing, setEditing] = useState(false);
  const [reviseForm, setReviseForm] = useState({
    title: "",
    description: "",
    expected_impact: "",
  });

  // Override state
  const [accepted, setAccepted] = useState({});
  const [overrideScores, setOverrideScores] = useState({});
  const [overrideReason, setOverrideReason] = useState("");

  // Decision / Reviewer state
  const [decisionReason, setDecisionReason] = useState("");
  const [reviewerInput, setReviewerInput] = useState("");

  // Discussion state
  const [commentBody, setCommentBody] = useState("");
  const [discussionSummary, setDiscussionSummary] = useState(null);

  // Execution state
  const [ownerInput, setOwnerInput] = useState("");
  const [updateBody, setUpdateBody] = useState("");
  const [impactInputs, setImpactInputs] = useState({});

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchIdeaDetail(id);
      setDetail(data);
      const idea = data.idea;
      setReviseForm({
        title: idea.title || "",
        description: idea.description || "",
        expected_impact: idea.expected_impact || "",
      });
      setReviewerInput(idea.reviewer || actor);
      setOwnerInput(idea.owner || idea.submitter || actor);

      const latestEv = data.evaluations?.[data.evaluations.length - 1];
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
  }, [id, actor]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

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
        <p>Loading idea details...</p>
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
  const latestEv = detail.evaluations?.[detail.evaluations.length - 1] || null;
  const latestAiOverall = latestEv?.ai_scores
    ? calculateOverallScore(latestEv.ai_scores, latestEv.weights)
    : null;
  const effectiveOverall = latestEv?.overall ?? null;
  const isEditable = ["Submitted", "Needs Revision"].includes(idea.status);
  const isContributor = (idea.contributors || []).some(
    (c) => String(c).toLowerCase() === email.toLowerCase()
  );
  const milestones = detail.milestones || [];
  const milestoneDone = milestones.filter((m) => m.done).length;
  const progressPct = milestones.length
    ? Math.round((100 * milestoneDone) / milestones.length)
    : idea.status === "Delivered"
    ? 100
    : 0;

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

  const tabs = [
    "Overview",
    "AI Evaluation",
    "Overlaps & Merges",
    "Discussion",
    "Execution",
    "Version History",
    "Audit Trail",
  ];

  const handleSaveRevision = async () => {
    if (!reviseForm.title.trim() || !reviseForm.description.trim()) {
      toast.error("Title and description cannot be empty.");
      return;
    }
    const res = await runAction(
      () =>
        refineIdea(idea.id, {
          author: actor,
          title: reviseForm.title.trim(),
          description: reviseForm.description.trim(),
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
    const changed = evaluationMetrics.filter(({ key }) => {
      const targetScore = Number(
        accepted[key] ? latestEv.ai_scores?.[key]?.score : overrideScores[key]
      );
      const currentEff = latestEv.scores?.[key]?.score;
      return targetScore !== currentEff;
    });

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

    if (!overrideReason.trim()) {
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
          reason: overrideReason.trim(),
          actor,
          role: backendRole,
        });
      }
    }, "Score overrides saved!");
  };

  const handleTransition = async (targetStatus) => {
    const needsReason = ["Approved", "Needs Revision", "Parked"].includes(targetStatus);
    if (needsReason && !decisionReason.trim()) {
      toast.error("Please enter a decision reason or justification.");
      return;
    }
    if (!window.confirm(`Confirm status move to "${targetStatus}"?`)) {
      return;
    }

    await runAction(async () => {
      if (idea.status === "Submitted" && needsReason) {
        await transitionIdea(idea.id, {
          to: "Under Review",
          actor,
          role: backendRole,
          reason: "Started review for decision",
        });
      }
      await transitionIdea(idea.id, {
        to: targetStatus,
        actor,
        role: backendRole,
        reason: decisionReason.trim(),
      });
    }, `Idea moved to ${targetStatus}!`);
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

  const handleGenerateSummary = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await getDiscussionSummary(idea.id);
      setDiscussionSummary(res);
      toast.success("AI discussion summary generated!");
    } catch (err) {
      const msg = formatApiError(err, "Unable to generate discussion summary.");
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="idea-details-page">
      <button
        className="secondary-button back-button"
        onClick={() => navigate(isAdmin ? "/admin/all-ideas" : "/user/my-ideas")}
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
            !["Merged", "Delivered"].includes(idea.status) && (
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={() =>
                  runAction(() => analyseIdea(idea.id), "AI analysis completed!")
                }
              >
                <Sparkles size={16} />
                Run / Retry AI Analysis
              </button>
            )}

          {!isAdmin && !isContributor && idea.status !== "Delivered" && (
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => joinIdea(idea.id, actor, ""),
                  "Joined as contributor!"
                )
              }
            >
              <Users size={16} />
              Join Idea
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

      {detail.pending_proposal && isEditable && (
        <div className="ai-proposal-banner">
          <div className="section-header" style={{ marginBottom: "10px" }}>
            <div className="hint-header">
              <Sparkles size={18} />
              <strong>
                AI Suggested Improved Version (v{detail.pending_proposal.version})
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
                        (r) =>
                          `Accepted v${detail.pending_proposal.version}! Score: ${r.before ?? "—"} -> ${r.after}`
                      )
                    }
                  >
                    <Check size={15} />
                    Accept & Rescore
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
                        "AI proposal rejected."
                      )
                    }
                  >
                    <X size={15} />
                    Reject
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

      <div className="evaluation-summary">
        <div className="score-card">
          <p>Effective Score</p>
          <h2>{effectiveOverall !== null ? `${effectiveOverall} / 5` : "Pending"}</h2>
        </div>

        <div className="score-card">
          <p>Original AI Score</p>
          <h2>{latestAiOverall !== null ? `${latestAiOverall} / 5` : "Pending"}</h2>
        </div>

        <div className="score-card">
          <p>AI Recommendation & Progress</p>
          <h2>
            {latestEv?.recommendation || "Pending"} ({progressPct}%)
          </h2>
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
      {activeTab === "Overview" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Idea Information</h2>
            {isContributor && isEditable && !editing && (
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => {
                  setReviseForm({
                    title: idea.title || "",
                    description: idea.description || "",
                    expected_impact: idea.expected_impact || "",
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
              <p className="detail-value">{idea.department || "Not specified"}</p>
            </div>

            <div className="field">
              <label>Contributors</label>
              <p className="detail-value">
                {(idea.contributors || []).join(", ") || idea.submitter || "—"}
              </p>
            </div>

            <div className="field">
              <label>Reviewer</label>
              <p className="detail-value">{idea.reviewer || "Unassigned"}</p>
            </div>

            <div className="field">
              <label>Execution Owner</label>
              <p className="detail-value">{idea.owner || "Unassigned"}</p>
            </div>

            <div className="field full-width">
              <label htmlFor="rev-desc">Description</label>
              {editing ? (
                <textarea
                  id="rev-desc"
                  rows={6}
                  value={reviseForm.description}
                  onChange={(e) =>
                    setReviseForm({ ...reviseForm, description: e.target.value })
                  }
                />
              ) : (
                <p className="detail-value">{idea.description}</p>
              )}
            </div>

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
      {activeTab === "AI Evaluation" && (
        <section className="content-card">
          <div className="section-header">
            <h2>AI Evaluation & Rubric (1–5 Scale)</h2>
            <div className="table-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={busy || ["Merged", "Delivered"].includes(idea.status)}
                onClick={() =>
                  runAction(
                    () => evaluateIdea(idea.id),
                    "Re-evaluated idea with AI!"
                  )
                }
              >
                <RefreshCw size={15} />
                Re-run Evaluation
              </button>
              {isEditable && (
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () => improveIdea(idea.id),
                      (r) =>
                        r?.created
                          ? "AI proposed an improved version!"
                          : r?.reason || "No new proposal created."
                    )
                  }
                >
                  <Sparkles size={15} />
                  Ask AI to Improve
                </button>
              )}
            </div>
          </div>

          {!latestEv ? (
            <p className="muted-text">
              AI evaluation is pending. Click "Run / Retry AI Analysis" or "Re-run Evaluation" above.
            </p>
          ) : (
            <>
              {latestEv.risk_flags?.length > 0 && (
                <div className="evaluation-warning">
                  <strong>Risk Flags:</strong> {latestEv.risk_flags.join(", ")}
                </div>
              )}

              <div className="table-wrapper">
                <table className="evaluation-table">
                  <thead>
                    <tr>
                      <th>Metric (Weight)</th>
                      <th>Original AI</th>
                      <th>Rationale & Confidence</th>
                      {isAdmin && <th>Accept AI</th>}
                      <th>Effective Score</th>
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
                          </td>
                          <td>
                            <div style={{ fontSize: "13px", lineHeight: 1.45 }}>
                              {effItem.rationale || aiItem.rationale || "—"}
                            </div>
                            <small className="muted-text">
                              Confidence: {effItem.confidence || aiItem.confidence || "—"}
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
                          <td>
                            {isAdmin ? (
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
                                    [key]: e.target.value,
                                  }))
                                }
                              />
                            ) : (
                              <span>{effItem.score ?? "—"} / 5</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Weighted Overall</th>
                      <th>{latestAiOverall ?? "—"} / 5</th>
                      <th>Recommendation: {latestEv.recommendation}</th>
                      {isAdmin && <th></th>}
                      <th>
                        {isAdmin ? previewOverall ?? effectiveOverall : effectiveOverall} / 5
                      </th>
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
                    Save Score Overrides
                  </button>
                </div>
              )}

              {latestEv.suggestions && (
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
      {activeTab === "Overlaps & Merges" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Overlaps & Merge Proposals</h2>
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() =>
                runAction(() => checkOverlaps(idea.id), "Overlap check completed!")
              }
            >
              <GitMerge size={15} />
              Run Overlap Check
            </button>
          </div>

          <h3>Related Ideas ({detail.links?.length || 0})</h3>
          {!detail.links?.length ? (
            <p className="muted-text" style={{ marginTop: "8px", marginBottom: "18px" }}>
              No overlap links detected yet.
            </p>
          ) : (
            <div style={{ marginTop: "10px", marginBottom: "22px" }}>
              {detail.links.map((link, idx) => (
                <div key={idx} className="version-item">
                  <div className="section-header" style={{ marginBottom: "6px" }}>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() =>
                        navigate(
                          `/${isAdmin ? "admin" : "user"}/ideas/${encodeURIComponent(link.other)}`
                        )
                      }
                    >
                      {link.other}
                    </button>
                    <span className="status-badge">{link.relation}</span>
                  </div>
                  <p>{link.explanation}</p>
                </div>
              ))}
            </div>
          )}

          <h3>Merge Proposals ({detail.merge_proposals?.length || 0})</h3>
          {!detail.merge_proposals?.length ? (
            <p className="muted-text" style={{ marginTop: "8px" }}>
              No merge proposals involving this idea.
            </p>
          ) : (
            <div style={{ marginTop: "10px" }}>
              {detail.merge_proposals.map((mp) => (
                <div key={mp.id} className="version-item">
                  <div className="section-header" style={{ marginBottom: "8px" }}>
                    <strong>
                      Proposal #{mp.id}: {mp.parent_title}
                    </strong>
                    <span className="status-badge">{mp.status}</span>
                  </div>
                  <p>
                    <strong>Ideas:</strong> {(mp.children || []).join(", ")}
                  </p>
                  <p>{mp.why}</p>
                  {isAdmin && mp.status === "proposed" && (
                    <div className="form-actions" style={{ marginTop: "12px", paddingTop: "10px" }}>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            () => rejectMerge(mp.id, actor, backendRole),
                            "Merge proposal rejected."
                          )
                        }
                      >
                        Reject Merge
                      </button>
                      <button
                        type="button"
                        className="primary-button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            () => acceptMerge(mp.id, actor, backendRole),
                            (r) => `Merged into initiative ${r?.initiative?.id || ""}!`
                          )
                        }
                      >
                        Accept Merge
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* DISCUSSION */}
      {activeTab === "Discussion" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Discussion Thread ({detail.comments?.length || 0})</h2>
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={handleGenerateSummary}
            >
              <Sparkles size={15} />
              AI Discussion Summary
            </button>
          </div>

          {discussionSummary && (
            <div className="recommendations-section" style={{ marginTop: 0, marginBottom: "20px" }}>
              <h3>AI Committee Summary (Advisory)</h3>
              <p style={{ marginBottom: "10px" }}>
                <strong>TL;DR:</strong> {discussionSummary.tldr}
              </p>
              <p style={{ marginBottom: "10px" }}>
                <strong>Suggested Decision:</strong> {discussionSummary.suggested_decision} —{" "}
                {discussionSummary.decision_rationale}
              </p>
              {discussionSummary.consensus?.length > 0 && (
                <>
                  <strong>Consensus:</strong>
                  <ul>
                    {discussionSummary.consensus.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </>
              )}
              {discussionSummary.open_questions?.length > 0 && (
                <>
                  <strong>Open Questions:</strong>
                  <ul>
                    {discussionSummary.open_questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {!detail.comments?.length ? (
            <p className="muted-text" style={{ marginBottom: "16px" }}>
              No comments yet. Start the discussion below.
            </p>
          ) : (
            <div style={{ marginBottom: "18px" }}>
              {detail.comments.map((c) => (
                <div key={c.id} className="version-item">
                  <div className="section-header" style={{ marginBottom: "6px" }}>
                    <strong>
                      {c.author} <span className="muted-text">({c.role})</span>
                    </strong>
                    <small className="muted-text">{formatDate(c.at)}</small>
                  </div>
                  <p style={{ color: "#1e293b" }}>{c.body}</p>
                </div>
              ))}
            </div>
          )}

          <div className="field">
            <label htmlFor="newComment">Add a Comment</label>
            <textarea
              id="newComment"
              rows={3}
              placeholder="Write feedback, questions, or review notes..."
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
            />
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="primary-button"
              disabled={busy || !commentBody.trim()}
              onClick={async () => {
                const res = await runAction(
                  () =>
                    addComment(idea.id, {
                      actor,
                      role: backendRole,
                      body: commentBody.trim(),
                    }),
                  "Comment posted!"
                );
                if (res) {
                  setCommentBody("");
                }
              }}
            >
              <MessageSquare size={15} />
              Post Comment
            </button>
          </div>
        </section>
      )}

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

      {/* VERSION HISTORY */}
      {activeTab === "Version History" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Version History</h2>
          </div>

          {[...(detail.versions || [])].reverse().map((v) => (
            <details key={v.version} className="version-item" open={v.is_current}>
              <summary>
                Version v{v.version} — {v.source} ({v.status})
                {v.is_current ? " [Current]" : ""}
                {v.overall_score !== null ? ` | Score: ${v.overall_score} / 5` : ""}
              </summary>
              <p>
                Created by {v.created_by} on {formatDate(v.created_at)}
              </p>
              <p>
                <strong>Summary:</strong> {v.change_summary}
              </p>
              <div className="history-field">
                <strong>Title</strong>
                <p>{v.title}</p>
              </div>
              <div className="history-field">
                <strong>Description</strong>
                <p>{v.description}</p>
              </div>
              <div className="history-field">
                <strong>Expected Impact</strong>
                <p>{v.expected_impact || "Not provided"}</p>
              </div>
            </details>
          ))}
        </section>
      )}

      {/* AUDIT TRAIL */}
      {activeTab === "Audit Trail" && (
        <section className="content-card">
          <div className="section-header">
            <h2>Audit Trail & Score History</h2>
          </div>

          {detail.score_history?.length > 0 && (
            <div style={{ marginBottom: "18px" }}>
              <h3 style={{ marginBottom: "8px" }}>Score Progression</h3>
              <div className="table-actions" style={{ flexWrap: "wrap" }}>
                {detail.score_history.map((s) => (
                  <span key={s.version} className="status-badge">
                    Eval #{s.version} ({s.trigger}): {s.overall} / 5
                  </span>
                ))}
              </div>
            </div>
          )}

          {[...(detail.audit_trail || [])].reverse().map((entry, idx) => (
            <div key={idx} className="version-item">
              <div className="section-header" style={{ marginBottom: "4px" }}>
                <strong>
                  {entry.action} <span className="muted-text">by {entry.actor}</span>
                </strong>
                <small className="muted-text">{formatDate(entry.at)}</small>
              </div>
              {entry.detail && Object.keys(entry.detail).length > 0 && (
                <p>{JSON.stringify(entry.detail)}</p>
              )}
            </div>
          ))}
        </section>
      )}

      {/* ADMIN DECISION PANEL */}
      {isAdmin && (
        <section className="content-card">
          <div className="section-header">
            <h2>Committee & Reviewer Actions</h2>
          </div>

          <div className="form-grid" style={{ marginBottom: "16px" }}>
            <div className="field">
              <label htmlFor="reviewerAssign">Assign Reviewer</label>
              <div className="table-actions">
                <input
                  id="reviewerAssign"
                  value={reviewerInput}
                  onChange={(e) => setReviewerInput(e.target.value)}
                  placeholder="Reviewer name or email"
                />
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy || !reviewerInput.trim()}
                  onClick={() =>
                    runAction(
                      () =>
                        assignReviewer(idea.id, {
                          reviewer: reviewerInput.trim(),
                          actor,
                          role: backendRole,
                        }),
                      "Reviewer assigned!"
                    )
                  }
                >
                  Assign
                </button>
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="decisionFeedback">Decision Reason / Justification</label>
            <textarea
              id="decisionFeedback"
              rows={3}
              value={decisionReason}
              placeholder="Required when approving, requesting revision, or parking..."
              onChange={(e) => setDecisionReason(e.target.value)}
            />
          </div>

          <div className="decision-actions">
            {idea.status === "Submitted" && (
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => handleTransition("Under Review")}
              >
                Start Review
              </button>
            )}

            {["Submitted", "Under Review"].includes(idea.status) && (
              <>
                <button
                  type="button"
                  className="decision-button approve"
                  disabled={busy}
                  onClick={() => handleTransition("Approved")}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="decision-button revision"
                  disabled={busy}
                  onClick={() => handleTransition("Needs Revision")}
                >
                  Request Revision
                </button>
              </>
            )}

            {["Submitted", "Under Review", "Needs Revision"].includes(idea.status) && (
              <button
                type="button"
                className="decision-button hold"
                disabled={busy}
                onClick={() => handleTransition("Parked")}
              >
                Put On Hold (Park)
              </button>
            )}

            {idea.status === "Parked" && (
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={() => handleTransition("Under Review")}
              >
                Reopen for Review
              </button>
            )}
          </div>
        </section>
      )}

      {showDeleteModal && (
        <DeleteConfirmation
          idea={idea}
          onConfirm={handleDelete}
          onCancel={() => !busy && setShowDeleteModal(false)}
        />
      )}
    </div>
  );
}

export default IdeaDetails;
