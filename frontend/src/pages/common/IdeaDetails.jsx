import { useState } from "react";
import toast from "../../components/toastService";

import {
  useParams,
  useNavigate,
  useSearchParams
} from "react-router-dom";

import {
  ArrowLeft,
  Pencil,
  Save,
  Trash2
} from "lucide-react";

import { useIdeas } from "../../context/IdeaContext";

import {
  evaluationMetrics,
  calculateOverallScore
} from "../../data/evaluationMetrics";
import { categoryOptions, departmentOptions } from "../../data/ideaOptions";

import DeleteConfirmation from "../../components/DeleteConfirmation";

import "./IdeaDetails.css";
import "../admin/OrganizationSettings.css";

const ideaFields = [
  { key: "title", label: "Idea Title" },
  {
    key: "department",
    label: "Department",
    options: departmentOptions
  },
  {
    key: "category",
    label: "Category",
    options: categoryOptions
  },
  { key: "problem", label: "Problem Statement", long: true },
  { key: "solution", label: "Proposed Solution", long: true },
  { key: "impact", label: "Expected Business Impact", long: true },
  { key: "techStack", label: "Technology Stack" },
  { key: "cost", label: "Estimated Cost" },
  { key: "effort", label: "Estimated Effort (hours)", type: "number" },
  { key: "timeline", label: "Implementation Timeline (days)", type: "number" },
  { key: "futureScope", label: "Future Expansion Scope", long: true },
  { key: "risks", label: "Risks and Dependencies", long: true }
];

function metricScore(scores, key) {
  const value = scores?.[key];
  if (value === "" || value === null || value === undefined) return null;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 && score <= 100
    ? score
    : null;
}

function IdeaDetails() {

  const { id } = useParams();
  const [searchParams] = useSearchParams();

  const { getIdeaById, canEditIdea, users } = useIdeas();

  const idea = getIdeaById(id);

  const role = sessionStorage.getItem("role");
  const email = sessionStorage.getItem("email");

  const isAdmin = role === "Admin";
  const isContributor = idea?.status === "Approved" && (idea?.contributors ?? []).includes(email);

  if (
    !idea ||
    (!isAdmin && idea.email !== email && !isContributor)
  ) {
    return (
      <div className="content-card">
        Idea not found or access denied.
      </div>
    );
  }

  return (
    <IdeaDetailsContent
      key={idea.id}
      idea={idea}
      isAdmin={isAdmin}
      isOwner={idea.email === email}
      userDirectory={users}
      initialEditing={searchParams.get("edit") === "true" && canEditIdea(idea)}
    />
  );
}

function IdeaDetailsContent({ idea, isAdmin, isOwner, userDirectory, initialEditing }) {

  const navigate = useNavigate();

  const { updateIdea, updateDraftIdea, deleteIdea, canDeleteIdea, canEditIdea, projects: organizationProjects } = useIdeas();

  const [activeTab, setActiveTab] =
    useState("Overview");

  const [editing, setEditing] = useState(initialEditing);

  const [form, setForm] = useState({ ...idea });
  const [selectedProjects, setSelectedProjects] = useState(idea.projects ?? []);
  const [selectedContributors, setSelectedContributors] = useState(idea.contributors ?? []);

  const [feedback, setFeedback] = useState(
    idea.adminFeedback || ""
  );

  const [overrideReason, setOverrideReason] =
    useState(idea.overrideReason || "");

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [error, setError] = useState("");

  const aiScores = idea.aiScores;

  const [accepted, setAccepted] = useState(() =>
    Object.fromEntries(
      evaluationMetrics.map(({ key }) => [
        key,
        idea.aiScoreAccepted?.[key] ?? true
      ])
    )
  );

  const [adminScores, setAdminScores] = useState(
    () => Object.fromEntries(
      evaluationMetrics.map(({ key }) => [
        key,
        idea.adminScores?.[key]
          ?? aiScores?.[key]
          ?? ""
      ])
    )
  );

  const hasOverride = evaluationMetrics.some(
    ({ key }) => !accepted[key]
  );

  const finalScores = Object.fromEntries(
    evaluationMetrics.map(({ key }) => [
      key,
      accepted[key]
        ? aiScores?.[key]
        : adminScores[key]
    ])
  );

  const validScores = Boolean(aiScores) &&
    Object.values(finalScores).every(
      (score) =>
        score !== "" &&
        score !== undefined &&
        score !== null &&
        Number.isFinite(Number(score)) &&
        Number(score) >= 0 &&
        Number(score) <= 100
    );

  const overallAdminScore = validScores
    ? calculateOverallScore(finalScores)
    : null;

  const tabs = [
    "Overview",
    "AI Evaluation",
    "Feedback",
    "Version History",
    "Review History"
  ];

  const handleAcceptScore = (key, checked) => {

    setAccepted((previous) => ({
      ...previous,
      [key]: checked
    }));

    if (checked) {
      setAdminScores((previous) => ({
        ...previous,
        [key]: aiScores[key]
      }));
    }

  };

  const saveIdeaDetails = () => {

    setError("");

    const missingRequired = [
      ["title", "Idea title"],
      ["department", "Department"],
      ["category", "Category"]
    ].find(([key]) => !String(form[key] || "").trim());

    if (missingRequired) {
      const message = `${missingRequired[1]} is mandatory.`;
      setError(message);
      toast.error(message);
      return;
    }

    const [major = 1, minor = 0] = String(idea.version || "1.0")
      .split(".")
      .map(Number);

    const nextVersion = `${major}.${minor + 1}`;

    const changedFields = Object.fromEntries(
      ideaFields.map(({ key }) => [
        key,
        form[key] ?? ""
      ])
    );

    const previousVersion = {
      version: idea.version,
      title: idea.title,
      savedAt: new Date().toISOString(),

      details: Object.fromEntries(
        ideaFields.map(({ key }) => [
          key,
          idea[key] ?? ""
        ])
      ),

      aiScores: idea.aiScores,
      adminScores: idea.adminScores,
      score: idea.score,
      adminScore: idea.adminScore
    };

    const saved = updateDraftIdea(idea.id, {
      ...changedFields,
      version: nextVersion,

      versionHistory: [
        ...(idea.versionHistory || []),
        previousVersion
      ],

      evaluationStale: Boolean(idea.aiScores),

      lastModifiedBy:
        sessionStorage.getItem("email"),

      lastModifiedAt:
        new Date().toISOString()
    });

    if (!saved) {
      toast.error("Only draft ideas can be edited.");
      setEditing(false);
      return;
    }

    setEditing(false);
    toast.success("Changes saved successfully!");

  };

  const saveAssignments = () => {
    if (!isOwner || idea.status !== "Approved") return;
    updateIdea(idea.id, { projects: selectedProjects, contributors: selectedContributors });
    toast.success("Project and team assignments saved.");
  };

  const saveEvaluation = (decision) => {

    setError("");
    if (!validScores) {
      setError("AI evaluation must be available and scores must be between 0 and 100.");
      toast.error("AI evaluation must be available and scores must be between 0 and 100.");
      return;
    }

    if (idea.evaluationStale) {
      setError("This idea has been modified and requires a fresh AI evaluation.");
      toast.error("This idea has been modified and requires a fresh AI evaluation.");
      return;
    }

    if (hasOverride && !overrideReason.trim()) {
      setError("Please provide an override justification.");
      toast.error("Please provide an override justification.");
      return;
    }

    if (
      ["Rejected", "On Hold", "Needs Revision"]
        .includes(decision) &&
      !feedback.trim()
    ) {
      setError("Please provide feedback for this decision.");
      toast.error("Please provide feedback for this decision.");
      return;
    }

    if (
      decision &&
      !window.confirm(`Confirm decision: ${decision}?`)
    ) {
      return;
    }

    const numericScores = Object.fromEntries(
      Object.entries(finalScores).map(
        ([key, value]) => [key, Number(value)]
      )
    );

    const review = {
      reviewedBy: sessionStorage.getItem("email"),
      reviewedAt: new Date().toISOString(),
      version: idea.version,

      originalAiScores: { ...aiScores },

      revisedAdminScores: numericScores,

      previousAdminScores: idea.adminScores,

      acceptedAiScores: { ...accepted },

      overallAiScore: idea.score,
      overallAdminScore,

      overrideReason: hasOverride
        ? overrideReason
        : "",

      feedback,

      previousStatus: idea.status,
      decision: decision || idea.status
    };

    updateIdea(idea.id, {

      // AI scores are intentionally not modified.

      adminScores: numericScores,

      adminScore: overallAdminScore,

      aiScoreAccepted: { ...accepted },

      overrideReason: review.overrideReason,

      adminFeedback: feedback,

      status: decision || idea.status,

      reviewedBy: review.reviewedBy,
      reviewedAt: review.reviewedAt,

      reviewHistory: [
        ...(idea.reviewHistory || []),
        review
      ]

    });

    const decisionMessages = {
      Approved: "Idea approved successfully!",
      Rejected: "Idea rejected successfully!",
      "On Hold": "Idea placed on hold successfully!",
      "Needs Revision": "Revision requested successfully!",
      Collaboration: "Collaboration initiated successfully!"
    };

    toast.success(
      decision
        ? decisionMessages[decision] || "Idea status updated successfully!"
        : "Admin evaluation saved successfully!"
    );

  };

  const saveFeedback = () => {

    setError("");

    if (!feedback.trim()) {
      setError("Please enter feedback.");
      toast.error("Please enter feedback.");
      return;
    }

    updateIdea(idea.id, {
      adminFeedback: feedback,

      reviewHistory: [
        ...(idea.reviewHistory || []),
        {
          reviewedBy: sessionStorage.getItem("email"),
          reviewedAt: new Date().toISOString(),
          version: idea.version,
          feedback,
          decision: idea.status
        }
      ]
    });

    setError("");
    toast.success("Feedback saved successfully!");

  };

  const handleDeleteIdea = () => {
    if (!deleteIdea(idea.id)) {
      toast.error("Unable to delete this idea.");
      setShowDeleteModal(false);
      return;
    }

    toast.success("Idea deleted successfully!");
    setShowDeleteModal(false);
    navigate(isAdmin ? "/admin/all-ideas" : "/user/my-ideas", { replace: true });
  };

  return (
    <div className="idea-details-page">

      <button
        className="secondary-button back-button"
        onClick={() =>
          navigate(
            isAdmin
              ? "/admin/all-ideas"
              : "/user/my-ideas"
          )
        }
      >
        <ArrowLeft size={16} />
        Back to Ideas
      </button>

      <div className="page-header">

        <div>
          <h1>{idea.title}</h1>

          <p>
            {idea.id} | Version {idea.version}
            {" | "}{idea.department}
          </p>
        </div>

        <span
          className={`status-badge ${
            idea.status
              .toLowerCase()
              .replaceAll(" ", "-")
          }`}
        >
          {idea.status}
        </span>

        {canDeleteIdea(idea) && (
          <button
            type="button"
            className="danger-button"
            onClick={() => setShowDeleteModal(true)}
          >
            <Trash2 size={16} />
            Delete Idea
          </button>
        )}

      </div>


      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {idea.evaluationStale && idea.aiScores && (
        <div className="evaluation-warning">
          Idea details have changed. The displayed
          scores belong to an earlier version.
          Fresh AI evaluation is required.
        </div>
      )}

      <div className="evaluation-summary">

        <div className="score-card">
          <p>Overall AI Score</p>
          <h2>{idea.score ?? "Pending"}</h2>
        </div>

        <div className="score-card">
          <p>Overall Admin Score</p>
          <h2>{idea.adminScore ?? "Pending"}</h2>
        </div>

        <div className="score-card">
          <p>Implementation Progress</p>
          <h2>{idea.progress ?? 0}%</h2>
        </div>

      </div>

      <div className="details-tabs">

        {tabs.map((tab) => (
          <button
            key={tab}
            className={
              activeTab === tab ? "active" : ""
            }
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

            {canEditIdea(idea) && !editing && (
              <button
                className="primary-button"
                onClick={() => {
                  setForm({ ...idea });
                  setEditing(true);
                }}
              >
                <Pencil size={16} />
                Edit Idea
              </button>
            )}

          </div>

          <div className="form-grid">

            {ideaFields.map((field) => (

              <div
                key={field.key}
                className={`field ${
                  field.long ? "full-width" : ""
                }`}
              >

                <label htmlFor={field.key}>
                  {field.label}
                </label>

                {editing ? (

                  field.options ? (

                    <select
                      id={field.key}
                      value={form[field.key] || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [field.key]: e.target.value
                        })
                      }
                      required
                    >
                      <option value="">Select {field.label}</option>
                      {form[field.key] && !field.options.includes(form[field.key]) && (
                        <option value={form[field.key]}>{form[field.key]}</option>
                      )}
                      {field.options.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>

                  ) : field.long ? (

                    <textarea
                      id={field.key}
                      rows={4}
                      value={form[field.key] || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [field.key]: e.target.value
                        })
                      }
                    />

                  ) : (

                    <input
                      id={field.key}
                      type={field.type || "text"}
                      min={field.type === "number" ? 1 : undefined}
                      max={field.type === "number" ? 99999 : undefined}
                      step={field.type === "number" ? 1 : undefined}
                      value={form[field.key] || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [field.key]: e.target.value
                        })
                      }
                    />

                  )

                ) : (

                  <p className="detail-value">
                    {idea[field.key] ? `${idea[field.key]}${field.key === "effort" ? " hours" : field.key === "timeline" ? " days" : ""}` : "Not provided"}
                  </p>

                )}

              </div>

            ))}

          </div>

          {editing && (

            <div className="form-actions">

              <button
                className="secondary-button"
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>

              <button
                className="primary-button"
                onClick={saveIdeaDetails}
              >
                <Save size={16} />
                Save Changes
              </button>

            </div>

          )}

          {aiScores && (
            <section className="idea-evaluation-chart" aria-labelledby="idea-metric-heading">
              <div className="idea-evaluation-chart-header">
                <div>
                  <h3 id="idea-metric-heading">Evaluation for this idea</h3>
                  <p>Compare AI and admin scores across all six metrics.</p>
                </div>
                {idea.aiScoresAreMock && (
                  <span className="mock-score-badge">AI test data</span>
                )}
              </div>

              <div className="idea-metric-table">
                <div className="idea-metric-head">
                  <span>Metric</span>
                  <span>AI score</span>
                  <span>Admin score</span>
                </div>

                {evaluationMetrics.map(({ key, label }) => {
                  const aiValue = metricScore(aiScores, key);
                  const adminValue = metricScore(idea.adminScores, key);

                  return (
                    <div className="idea-metric-row" key={key}>
                      <strong>{label}</strong>
                      {[{ name: "AI", value: aiValue, className: "ai" }, { name: "Admin", value: adminValue, className: "admin" }].map((score) => (
                        <div className="idea-metric-score" key={score.name}>
                          <span>{score.value === null ? "Pending" : `${score.value}/100`}</span>
                          <div
                            className={`idea-metric-track ${score.className}`}
                            role="img"
                            aria-label={`${label}, ${score.name} score: ${score.value ?? "pending"}`}
                          >
                            <span style={{ width: `${score.value ?? 0}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        </section>

      )}

      {activeTab === "Overview" && idea.status === "Approved" && (
        <section className="content-card idea-assignment-card">
          <div className="section-header">
            <div><h2>Project & delivery team</h2><p className="muted-text">Connect this idea to organization projects and teammates.</p></div>
            {isOwner && <span className="idea-owner-edit-badge">Owner editable</span>}
          </div>
          <div className="form-grid">
            <div className="field">
              <span className="assignment-label">Organization projects {isOwner && <small className="assignment-selection-count">{selectedProjects.length} selected</small>}</span>
              {isOwner ? organizationProjects.length ? <div className="assignment-choice-list">{organizationProjects.map(project => <label key={project}><input type="checkbox" checked={selectedProjects.includes(project)} onChange={event => setSelectedProjects(previous => event.target.checked ? [...previous, project] : previous.filter(item => item !== project))}/><span>{project}</span></label>)}</div> : <p className="muted-text">No organization projects yet. Ask an admin to add one.</p> : <p className="detail-value">{(idea.projects ?? []).join(", ") || "No projects linked yet"}</p>}
            </div>
            <div className="field">
              <span className="assignment-label">Teammates on this idea {isOwner && <small className="assignment-selection-count">{selectedContributors.length} selected</small>}</span>
              {isOwner ? <div className="assignment-choice-list">{userDirectory.filter(user => user.role === "User" && user.email !== idea.email).map(user => <label key={user.email}><input type="checkbox" checked={selectedContributors.includes(user.email)} onChange={event => setSelectedContributors(previous => event.target.checked ? [...previous, user.email] : previous.filter(item => item !== user.email))}/><span>{user.name}<small>{user.department}</small></span></label>)}</div> : <p className="detail-value">{(idea.contributors ?? []).map(email => userDirectory.find(user => user.email === email)?.name ?? email).join(", ") || "No teammates added yet"}</p>}
              <small className="muted-text">Only administrators can create app accounts.</small>
            </div>
          </div>
          {isOwner && <div className="form-actions"><button className="primary-button" type="button" onClick={saveAssignments}><Save size={16}/> Save assignments</button></div>}
        </section>
      )}

      {/* AI EVALUATION */}

      {activeTab === "AI Evaluation" && (

        <section className="content-card">

          <div className="section-header">
            <div>
              <h2>AI Evaluation and Scoring</h2>
              {idea.aiScoresAreMock && (
                <p className="muted-text">These AI scores are test data, not a live model evaluation.</p>
              )}
            </div>
          </div>

          {!aiScores ? (

            <p>AI evaluation is pending.</p>

          ) : (

            <>

              <div className="table-wrapper">

                <table className="evaluation-table">

                  <thead>
                    <tr>
                      <th>Evaluation Metric</th>
                      <th>Original AI Score</th>

                      {isAdmin && (
                        <th>Accept AI Score</th>
                      )}

                      <th>Admin Score</th>
                    </tr>
                  </thead>

                  <tbody>

                    {evaluationMetrics.map(
                      ({ key, label }) => (

                        <tr key={key}>

                          <td>{label}</td>

                          <td>
                            <span className="ai-score">
                              {aiScores[key]} / 100
                            </span>
                          </td>

                          {isAdmin && (

                            <td>

                              <input
                                type="checkbox"
                                className="score-checkbox"
                                aria-label={`Accept AI score for ${label}`}
                                checked={accepted[key]}
                                onChange={(e) =>
                                  handleAcceptScore(
                                    key,
                                    e.target.checked
                                  )
                                }
                              />

                            </td>

                          )}

                          <td>

                            {isAdmin ? (

                              <input
                                className="score-input"
                                type="number"
                                min="0"
                                max="100"
                                aria-label={`Admin score for ${label}`}
                                disabled={accepted[key]}
                                value={
                                  accepted[key]
                                    ? aiScores[key]
                                    : adminScores[key]
                                }
                                onChange={(e) =>
                                  setAdminScores({
                                    ...adminScores,
                                    [key]: e.target.value
                                  })
                                }
                              />

                            ) : (

                              idea.adminScores?.[key]
                                ?? "Pending"

                            )}

                          </td>

                        </tr>

                      )
                    )}

                  </tbody>

                  <tfoot>
                    <tr>

                      <th>Overall Score</th>

                      <th>{idea.score}</th>

                      {isAdmin && <th></th>}

                      <th>
                        {isAdmin
                          ? overallAdminScore ?? "Invalid"
                          : idea.adminScore ?? "Pending"}
                      </th>

                    </tr>
                  </tfoot>

                </table>

              </div>

              {isAdmin && hasOverride && (

                <div className="field override-section">

                  <label htmlFor="overrideReason">
                    Override Justification *
                  </label>

                  <textarea
                    id="overrideReason"
                    rows={3}
                    placeholder="Explain why you are overriding the AI scores."
                    value={overrideReason}
                    onChange={(e) =>
                      setOverrideReason(e.target.value)
                    }
                  />

                </div>

              )}

              {!isAdmin && idea.overrideReason && (

                <div className="override-section">
                  <h3>Admin Override Justification</h3>
                  <p>{idea.overrideReason}</p>
                </div>

              )}

              {isAdmin && (

                <div className="form-actions">

                  <button
                    className="primary-button"
                    onClick={() => saveEvaluation()}
                  >
                    <Save size={16} />
                    Save Evaluation
                  </button>

                </div>

              )}

            </>

          )}

          <div className="recommendations-section">

            <h3>AI Recommendations</h3>

            {idea.aiRecommendations?.length ? (

              <ul>
                {idea.aiRecommendations.map(
                  (recommendation, index) => (
                    <li key={index}>
                      {recommendation}
                    </li>
                  )
                )}
              </ul>

            ) : (

              <p>No recommendations available.</p>

            )}

          </div>

        </section>

      )}

      {/* FEEDBACK */}

      {activeTab === "Feedback" && (

        <section className="content-card">

          <h2>Admin Feedback</h2>

          {isAdmin ? (

            <div className="field override-section">

              <textarea
                rows={5}
                aria-label="Admin feedback"
                placeholder="Enter feedback and improvement suggestions..."
                value={feedback}
                onChange={(e) =>
                  setFeedback(e.target.value)
                }
              />

              <div className="form-actions">

                <button
                  className="primary-button"
                  onClick={saveFeedback}
                >
                  Save Feedback
                </button>

              </div>

            </div>

          ) : (

            <p className="detail-value">
              {idea.adminFeedback ||
                "No admin feedback available."}
            </p>

          )}

        </section>

      )}

      {/* VERSION HISTORY */}

      {activeTab === "Version History" && (

        <section className="content-card">

          <div className="section-header">
            <h2>Version History</h2>
          </div>

          <div className="version-item">
            <strong>Version {idea.version}</strong>
            <p>Current Version</p>
          </div>

          {[...(idea.versionHistory || [])]
            .reverse()
            .map((version, index) => (

              <details
                className="version-item"
                key={index}
              >

                <summary>
                  Version {version.version}
                </summary>

                <p>
                  Archived on: {
                    new Date(version.savedAt)
                      .toLocaleString()
                  }
                </p>

                {ideaFields.map(({ key, label }) => (

                  <div className="history-field" key={key}>
                    <strong>{label}</strong>
                    <p>
                      {version.details?.[key] ||
                        "Not provided"}
                    </p>
                  </div>

                ))}

                <p>
                  AI Score: {version.score ?? "Pending"}
                </p>

                <p>
                  Admin Score: {
                    version.adminScore ?? "Pending"
                  }
                </p>

              </details>

            ))}

        </section>

      )}

      {/* REVIEW HISTORY */}

      {activeTab === "Review History" && (

        <section className="content-card">

          <div className="section-header">
            <h2>Review History</h2>
          </div>

          {!idea.reviewHistory?.length && (
            <p>No review history available.</p>
          )}

          {[...(idea.reviewHistory || [])]
            .reverse()
            .map((review, index) => (

              <details
                className="version-item"
                key={index}
              >

                <summary>
                  {review.decision} | Version {review.version}
                </summary>

                <p>Reviewed By: {review.reviewedBy}</p>

                <p>
                  Date: {
                    new Date(review.reviewedAt)
                      .toLocaleString()
                  }
                </p>

                <p>
                  AI Score: {
                    review.overallAiScore ?? "N/A"
                  }
                </p>

                <p>
                  Admin Score: {
                    review.overallAdminScore ?? "N/A"
                  }
                </p>

                {review.originalAiScores && (

                  <div className="table-wrapper">

                    <table className="evaluation-table">

                      <thead>
                        <tr>
                          <th>Metric</th>
                          <th>AI Score</th>
                          <th>Admin Score</th>
                        </tr>
                      </thead>

                      <tbody>

                        {evaluationMetrics.map(
                          ({ key, label }) => (

                            <tr key={key}>
                              <td>{label}</td>
                              <td>
                                {review.originalAiScores[key]}
                              </td>
                              <td>
                                {review.revisedAdminScores[key]}
                              </td>
                            </tr>

                          )
                        )}

                      </tbody>

                    </table>

                  </div>

                )}

                <p>
                  Override Reason: {
                    review.overrideReason || "None"
                  }
                </p>

                <p>
                  Feedback: {
                    review.feedback || "None"
                  }
                </p>

              </details>

            ))}

        </section>

      )}

      {/* ADMIN DECISION */}

      {isAdmin && (

        <section className="content-card">

          <div className="section-header">
            <h2>Admin Decision</h2>
          </div>

          <div className="field">

            <label htmlFor="decisionFeedback">
              Comments and Justification
            </label>

            <textarea
              id="decisionFeedback"
              rows={4}
              value={feedback}
              placeholder="Enter comments or decision justification..."
              onChange={(e) =>
                setFeedback(e.target.value)
              }
            />

          </div>

          <div className="decision-actions">

            <button
              className="decision-button approve"
              onClick={() => saveEvaluation("Approved")}
            >
              Approve
            </button>

            <button
              className="decision-button reject"
              onClick={() => saveEvaluation("Rejected")}
            >
              Reject
            </button>

            <button
              className="decision-button hold"
              onClick={() => saveEvaluation("On Hold")}
            >
              Put On Hold
            </button>

            <button
              className="decision-button revision"
              onClick={() =>
                saveEvaluation("Needs Revision")
              }
            >
              Request Revision
            </button>

          </div>

        </section>

      )}

      {showDeleteModal && (
        <DeleteConfirmation
          idea={idea}
          onConfirm={handleDeleteIdea}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}

    </div>
  );
}

export default IdeaDetails;
