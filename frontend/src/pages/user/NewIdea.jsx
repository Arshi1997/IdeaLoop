import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Sparkles, Users } from "lucide-react";

import { useIdeas } from "../../context/IdeaContext";
import {
  formatApiError,
  getSessionActor,
  inviteCollab,
  submitIdea,
  suggestIdeaFields,
} from "../../api/idealoopApi";
import toast from "../../components/toast";

const EMPTY_FORM = {
  title: "",
  department: "",
  category: "",
  problem: "",
  solution: "",
  impact: "",
  techStack: "",
  cost: "",
  effort: "",
  timeline: "",
  futureScope: "",
  risks: "",
};

const ideaFields = Object.keys(EMPTY_FORM);
const rupeeAmount = /^[0-9]+(?:[.][0-9]{1,2})?$/;

function buildDescription(form) {
  const parts = [];
  if (form.problem?.trim()) {
    parts.push(`Problem Statement:\n${form.problem.trim()}`);
  }
  if (form.solution?.trim()) {
    parts.push(`Proposed Solution:\n${form.solution.trim()}`);
  }
  const meta = [
    form.category?.trim() && `Category: ${form.category.trim()}`,
    form.techStack?.trim() && `Tech Stack: ${form.techStack.trim()}`,
    form.effort?.trim() && `Estimated Effort: ${form.effort.trim()} hours`,
    form.timeline?.trim() && `Timeline: ${form.timeline.trim()} days`,
  ].filter(Boolean);
  if (meta.length) {
    parts.push(meta.join(" | "));
  }
  if (form.futureScope?.trim()) {
    parts.push(`Future Scope:\n${form.futureScope.trim()}`);
  }
  if (form.risks?.trim()) {
    parts.push(`Risks & Dependencies:\n${form.risks.trim()}`);
  }
  return parts.join("\n\n");
}

function NewIdea() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get("draftId");

  const { drafts, saveDraft, removeDraft, refreshIdeas } = useIdeas();

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [inviteIds, setInviteIds] = useState([]);
  const [duplicateState, setDuplicateState] = useState(null);
  const [suggestionMessage, setSuggestionMessage] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const formRevision = useRef(0);

  const [form, setForm] = useState(() => {
    if (draftId) {
      const existing = drafts.find((d) => d.id === draftId);
      if (existing) {
        return { ...EMPTY_FORM, ...existing };
      }
    }
    return EMPTY_FORM;
  });

  const hasContext = [form.title, form.problem, form.solution].some((value) => value.trim());
  const hasBlankFields = ideaFields.some((key) => !form[key].trim());

  const loadSuggestions = async () => {
    const revision = formRevision.current;
    const fields = Object.fromEntries(ideaFields.map((key) => [key, form[key].trim()]));
    setSuggesting(true);
    setSuggestionMessage("");
    try {
      const { suggestions } = await suggestIdeaFields(fields);
      if (revision !== formRevision.current) {
        setSuggestionMessage("The form changed while AI was working. Request suggestions again for the latest details.");
        return;
      }

      const updates = Object.fromEntries(suggestions
        .filter(({ field, value }) => ideaFields.includes(field) && !fields[field] && typeof value === "string" && value.trim())
        .map(({ field, value }) => [field, value.trim()]));
      const count = Object.keys(updates).length;
      if (!count) {
        setSuggestionMessage("Add more detail to help AI fill the remaining fields.");
        return;
      }

      setForm((previous) => ({
        ...previous,
        ...Object.fromEntries(Object.entries(updates).filter(([field]) => !previous[field].trim())),
      }));
      setError("");
      setDuplicateState(null);
      setSuggestionMessage(`AI filled ${count} ${count === 1 ? "field" : "fields"}. Review and edit the suggested values before submitting.`);
    } catch (err) {
      if (revision === formRevision.current) {
        setSuggestionMessage(err.response?.status === 404
          ? "The running backend is missing the AI suggestions endpoint. Restart the updated IdeaLoop backend and try again."
          : formatApiError(err, "Could not load AI suggestions."));
      }
    } finally {
      setSuggesting(false);
    }
  };

  const handleChange = (event) => {
    formRevision.current += 1;
    setSuggestionMessage("");
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
    setDuplicateState(null);
  };

  const validateFields = (isDraft) => {
    const draftRequired = [
      { key: "title", label: "Idea Title" },
      { key: "department", label: "Department" },
      { key: "category", label: "Category" },
    ];
    const submitRequired = [
      { key: "problem", label: "Problem Statement / Description" },
      { key: "solution", label: "Proposed Solution" },
      { key: "impact", label: "Expected Business Impact" },
      { key: "techStack", label: "Technology Stack" },
      { key: "cost", label: "Estimated Cost" },
      { key: "effort", label: "Estimated Effort (hours)" },
      { key: "timeline", label: "Implementation Timeline (days)" },
    ];

    const required = isDraft ? draftRequired : [...draftRequired, ...submitRequired];
    return required.filter((field) => !form[field.key]?.trim());
  };

  const handleSaveDraft = () => {
    setError("");
    const missing = validateFields(true);
    if (missing.length > 0) {
      setError(
        `Please complete the following mandatory fields: ${missing
          .map((f) => f.label)
          .join(", ")}.`
      );
      toast.error("Please complete all mandatory fields.", { id: "idea-validation" });
      return;
    }

    const { email, actor } = getSessionActor();
    if (!email) {
      setError("Session expired. Please login again.");
      toast.error("Session expired. Please login again.");
      return;
    }

    saveDraft({
      ...form,
      id: draftId || undefined,
      email,
      submittedBy: actor,
    });
    toast.success("Draft saved locally!");
    navigate("/user/my-ideas");
  };

  const submitToBackend = async (confirmNew = false) => {
    setError("");
    const missing = validateFields(false);
    if (missing.length > 0) {
      setError(
        `Please complete the following mandatory fields: ${missing
          .map((f) => f.label)
          .join(", ")}.`
      );
      toast.error("Please complete all mandatory fields.", { id: "idea-validation" });
      return;
    }

    if (!rupeeAmount.test(form.cost.trim())) {
      setError("Enter the estimated cost in rupees using digits and up to two decimal places.");
      return;
    }

    const invalidQuantity = ["effort", "timeline"].find((key) =>
      !Number.isInteger(Number(form[key])) || Number(form[key]) < 1 || Number(form[key]) > 99999
    );
    if (invalidQuantity) {
      const message = invalidQuantity === "effort"
        ? "Estimated effort must be a whole number of hours between 1 and 99,999."
        : "Implementation timeline must be a whole number of days between 1 and 99,999.";
      setError(message);
      toast.error(message);
      return;
    }

    const { email, actor } = getSessionActor();
    if (!email) {
      setError("Session expired. Please login again.");
      toast.error("Session expired. Please login again.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitIdea({
        title: form.title.trim(),
        department: form.department.trim(),
        description: buildDescription(form),
        expected_impact: form.impact.trim(),
        estimated_cost_inr: form.cost.trim(),
        submitter: actor,
        run_ai: true,
        confirm_new: confirmNew,
      });

      if (["own_duplicate", "possible_duplicate"].includes(result.status)) {
        setDuplicateState(result);
        setInviteIds(result.status === "possible_duplicate" && result.matches?.length === 1 ? [result.matches[0].id] : []);
        toast.info(result.message || "Similar ideas already exist.");
        return;
      }

      if (draftId) {
        removeDraft(draftId);
      }
      await refreshIdeas();

      if (result.approved_matches?.length) toast.info("Admin was notified about the matching approved idea.");

      if (result.ai_status === "pending") {
        toast.info(
          "Idea saved, but AI analysis is currently pending. You can retry it from the idea page."
        );
      } else {
        toast.success("Idea submitted and evaluated by IdeaLoop AI!");
      }

      navigate(`/user/ideas/${encodeURIComponent(result.idea.id)}`);
    } catch (err) {
      const msg = formatApiError(err, "Failed to submit idea.");
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleInvite = async (targetIdeaId, additionalTargetIds = []) => {
    const { actor } = getSessionActor();
    setSubmitting(true);
    try {
      await inviteCollab(targetIdeaId, {
        actor,
        additional_target_ids: additionalTargetIds,
        department: form.department.trim(),
        source: { title: form.title.trim(), description: `${buildDescription(form)}\n\nEstimated Cost: INR ${form.cost.trim()}`, expected_impact: form.impact.trim() },
      });
      toast.success("Collaboration invite sent.");
      navigate("/user/collaborations");
    } catch (err) {
      const msg = formatApiError(err, "Could not invite the other user.");
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    submitToBackend(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{draftId ? "Edit Idea" : "Submit New Idea"}</h1>
          <p>
            Share your innovation with the organization. IdeaLoop checks for duplicates
            and scores your idea automatically.
          </p>
        </div>
      </div>

      <form className="content-card idea-form" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        {submitting && <div className="submission-freeze" role="status">Submitting and evaluating...</div>}
        <div className="section-header">
          <h2>Idea Information</h2>
          <span className="muted-text">Version 1</span>
        </div>

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        {duplicateState && (
          <div className="duplicate-warning-box" role="region" aria-label="Duplicate ideas detected">
            <div className="hint-header">
              <AlertTriangle size={18} />
              <strong>{duplicateState.status === "own_duplicate" ? "Similar idea in your account" : "Similar pending ideas"}</strong>
            </div>
            <p>{duplicateState.message}</p>
            {duplicateState.status === "possible_duplicate" && (
              <p>Would you like to collaborate? Select up to two matching ideas to invite their authors.</p>
            )}

            <div className="duplicate-match-list">
              {(duplicateState.matches || []).map((m) => (
                <div key={m.id} className="duplicate-match-card">
                  <div>
                    <strong>
                      {m.id}: {m.title}
                    </strong>{" "}
                    <span className="status-badge">{m.relation}</span>{" "}
                    <span className="muted-text">
                      ({m.status}{m.relation === "related_distinct" ? ", related scope" : ""})
                    </span>
                    <p className="muted-text" style={{ marginTop: "6px" }}>
                      {m.explanation}
                    </p>
                  </div>
                  <div className="table-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        const { email, actor } = getSessionActor();
                        const draft = saveDraft({ ...form, id: draftId || undefined, email, submittedBy: actor });
                        sessionStorage.setItem("idealoop-similar-draft", draft.id);
                        navigate(`/user/ideas/${encodeURIComponent(m.id)}`);
                      }}
                    >
                      View
                    </button>
                    {duplicateState.status !== "own_duplicate" && (
                      <label>
                        <input type="checkbox" checked={inviteIds.includes(m.id)}
                          disabled={submitting || (!inviteIds.includes(m.id) && inviteIds.length >= 2)}
                          onChange={(event) => setInviteIds(event.target.checked
                            ? [...inviteIds, m.id] : inviteIds.filter((id) => id !== m.id))} />
                        Invite this author
                      </label>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="form-actions" style={{ marginTop: "14px", paddingTop: "12px" }}>
              <button
                type="button"
                className="secondary-button"
                disabled={submitting}
                onClick={() => setDuplicateState(null)}
              >
                Keep Editing
              </button>
              {duplicateState.status !== "own_duplicate" && (
                <>
                  <button type="button" className="secondary-button" disabled={submitting || !inviteIds.length}
                    onClick={() => handleInvite(inviteIds[0], inviteIds.slice(1))}>
                    <Users size={15} /> Yes, submit collaboration request
                  </button>
              <button
                type="button"
                className="primary-button"
                disabled={submitting}
                onClick={() => submitToBackend(true)}
              >
                {submitting ? "Submitting..." : "No, submit my own idea"}
              </button>
                </>
              )}
            </div>
          </div>
        )}

        <section className="similar-hint-box">
          <div className="section-header">
            <div>
              <h3>AI form suggestions</h3>
              <p className="muted-text">Add a title, problem, or solution. AI can fill blank fields for you to review and edit.</p>
            </div>
            <button type="button" className="secondary-button" onClick={loadSuggestions}
              disabled={!hasContext || !hasBlankFields || suggesting || submitting}>
              <Sparkles size={16} /> {suggesting ? "Getting suggestions..." : "Fill empty fields with AI"}
            </button>
          </div>
          {suggestionMessage && <p role="status">{suggestionMessage}</p>}
        </section>

        <div className="form-grid">
          <div className="field full-width">
            <label htmlFor="title">Idea Title *</label>
            <input
              id="title"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Enter idea title"
              maxLength={120}
              required
            />
            <small className="char-limit">{form.title.length}/120 characters</small>
          </div>

          <div className="field">
            <label htmlFor="department">Department *</label>
            <select
              id="department"
              name="department"
              value={form.department}
              onChange={handleChange}
              required
            >
              <option value="">Select Department</option>
              <option>QA</option>
              <option>Dev</option>
              <option>Development</option>
              <option>DevOps</option>
              <option>DBA</option>
              <option>PMO</option>
              <option>Finance</option>
              <option>HR</option>
              <option>Admin</option>
              <option>Other</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="category">Category *</label>
            <select
              id="category"
              name="category"
              value={form.category}
              onChange={handleChange}
              required
            >
              <option value="">Select Category</option>
              <option>Automation</option>
              <option>Artificial Intelligence</option>
              <option>Process Improvement</option>
              <option>Cost Optimization</option>
              <option>Security</option>
              <option>Other</option>
            </select>
          </div>

          <div className="field full-width">
            <label htmlFor="problem">Problem Statement / Description *</label>
            <textarea
              id="problem"
              name="problem"
              rows="4"
              value={form.problem}
              onChange={handleChange}
              placeholder="Describe the existing problem"
              maxLength={1200}
              required
            />
            <small className="char-limit">{form.problem.length}/1200 characters</small>
          </div>

          <div className="field full-width">
            <label htmlFor="solution">Proposed Solution *</label>
            <textarea
              id="solution"
              name="solution"
              rows="4"
              value={form.solution}
              onChange={handleChange}
              placeholder="Describe your proposed solution"
              maxLength={1200}
              required
            />
            <small className="char-limit">{form.solution.length}/1200 characters</small>
          </div>

          <div className="field full-width">
            <label htmlFor="impact">Expected Business Impact *</label>
            <textarea
              id="impact"
              name="impact"
              rows="3"
              value={form.impact}
              onChange={handleChange}
              placeholder="Cost savings, time savings, productivity..."
              maxLength={1000}
              required
            />
            <small className="char-limit">{form.impact.length}/1000 characters</small>
          </div>

          <div className="field">
            <label htmlFor="techStack">Technology Stack *</label>
            <input
              id="techStack"
              name="techStack"
              value={form.techStack}
              onChange={handleChange}
              placeholder="Python, React, AI..."
              maxLength={200}
              required
            />
            <small className="char-limit">{form.techStack.length}/200 characters</small>
          </div>

          <div className="field">
            <label htmlFor="cost">Estimated Cost (₹) *</label>
            <input
              id="cost"
              inputMode="decimal"
              name="cost"
              value={form.cost}
              onChange={handleChange}
              placeholder="Example: 5000.00"
              maxLength={60}
              required
            />
            <small className="char-limit">{form.cost.length}/60 characters</small>
          </div>

          <div className="field">
            <label htmlFor="effort">Estimated Effort (hours) *</label>
            <input
              id="effort"
              type="number"
              name="effort"
              min="1"
              max="99999"
              step="1"
              value={form.effort}
              onChange={handleChange}
              placeholder="Example: 40"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="timeline">Implementation Timeline (days) *</label>
            <input
              id="timeline"
              type="number"
              name="timeline"
              min="1"
              max="99999"
              step="1"
              value={form.timeline}
              onChange={handleChange}
              placeholder="Example: 14"
              required
            />
          </div>

          <div className="field full-width">
            <label htmlFor="futureScope">Future Expansion Scope</label>
            <textarea
              id="futureScope"
              name="futureScope"
              rows="3"
              value={form.futureScope}
              onChange={handleChange}
              placeholder="Describe possible future enhancements (optional)"
              maxLength={1000}
            />
            <small className="char-limit">{form.futureScope.length}/1000 characters</small>
          </div>

          <div className="field full-width">
            <label htmlFor="risks">Risks and Dependencies</label>
            <textarea
              id="risks"
              name="risks"
              rows="3"
              value={form.risks}
              onChange={handleChange}
              placeholder="Describe potential risks and dependencies (optional)"
              maxLength={1000}
            />
            <small className="char-limit">{form.risks.length}/1000 characters</small>
          </div>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={submitting}
            onClick={() => navigate("/user/my-ideas")}
          >
            Cancel
          </button>

          <button
            type="button"
            className="secondary-button"
            disabled={submitting}
            onClick={handleSaveDraft}
          >
            Save Draft
          </button>

          <button type="submit" className="primary-button" disabled={submitting}>
            {submitting ? "Submitting & Analysing..." : "Submit Idea"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default NewIdea;
