
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useIdeas } from "../../context/IdeaContext";
import toast from "../../components/toastService";
import AIAnalysisModal from "../../components/AIAnalysisModal";
import { calculateOverallScore, mockAiScores } from "../../data/evaluationMetrics";
import { categoryOptions, departmentOptions } from "../../data/ideaOptions";

function NewIdea() {

  const navigate = useNavigate();
  const { addIdea } = useIdeas();
  const [analysisIdea, setAnalysisIdea] = useState(null);

  const [error, setError] = useState("");
  const email = sessionStorage.getItem("email");
  const userName = sessionStorage.getItem("name") ||
    (email ? email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Innovator");

  const closeAnalysis = useCallback(() => {
    setAnalysisIdea(null);
    navigate("/user/my-ideas");
  }, [navigate]);

  const [form, setForm] = useState({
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
    risks: ""
  });

  const handleChange = (event) => {

    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value
    }));

    setError("");
  };

const saveIdea = (status) => {

  setError("");

  const draftRequiredFields = [
    { key: "title", label: "Idea Title" },
    { key: "department", label: "Department" },
    { key: "category", label: "Category" }
  ];

  const submissionRequiredFields = [
    {
      key: "problem",
      label: "Problem Statement / Description"
    },
    {
      key: "solution",
      label: "Proposed Solution"
    },
    {
      key: "impact",
      label: "Expected Business Impact"
    },
    {
      key: "techStack",
      label: "Technology Stack"
    },
    {
      key: "cost",
      label: "Estimated Cost"
    },
    {
      key: "effort",
      label: "Estimated Effort (hours)"
    },
    {
      key: "timeline",
      label: "Implementation Timeline (days)"
    }
  ];

  const requiredFields =
    status === "Draft"
      ? draftRequiredFields
      : [
          ...draftRequiredFields,
          ...submissionRequiredFields
        ];

  const missingFields = requiredFields.filter(
    (field) => !form[field.key]?.trim()
  );

  if (status !== "Draft") {
    const invalidQuantity = ["effort", "timeline"].find((key) => !Number.isInteger(Number(form[key])) || Number(form[key]) < 1 || Number(form[key]) > 99999);
    if (invalidQuantity) {
      const label = invalidQuantity === "effort" ? "Estimated effort must be a whole number of hours between 1 and 99,999." : "Implementation timeline must be a whole number of days between 1 and 99,999.";
      setError(label);
      toast.error(label);
      return;
    }
  }

  if (missingFields.length > 0) {

    setError(
      `Please complete the following mandatory fields: ${
        missingFields
          .map((field) => field.label)
          .join(", ")
      }.`
    );

    toast.error(
      "Please complete all mandatory fields.",
      { id: "idea-validation" }
    );

    return;
  }

  const currentEmail = sessionStorage.getItem("email");

  if (!currentEmail) {

    setError("Session expired. Please login again.");

    toast.error("Session expired. Please login again.");

    return;
  }

  const newIdea = {
    ...form,

    id: `IDEA-${globalThis.crypto?.randomUUID?.()?.slice(0, 8) ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`}`,

    email: currentEmail,

    submittedBy: currentEmail.split("@")[0],

    version: "1.0",

    score: status === "Draft" ? null : calculateOverallScore(mockAiScores),

    aiScores: status === "Draft" ? null : { ...mockAiScores },
    aiScoresAreMock: status !== "Draft",

    status: status,

    progress: 0,

    submittedDate: new Date().toISOString()
  };

  try {
    addIdea(newIdea);
  } catch (saveError) {
    console.error("Idea submission failed", saveError);
    setError("Your idea could not be saved. Please try again.");
    toast.error("Unable to save your idea. Please try again.");
    return;
  }

  // Display success toast

  if (status === "Draft") {
    toast.success("Draft saved successfully!");
    navigate("/user/my-ideas");
  } else {
    setAnalysisIdea(newIdea);
  }
};

  const handleSubmit = (event) => {

    event.preventDefault();

    saveIdea("Under Review");
  };

  return (
    <div>

      <div className="page-header">
        <div>
          <h1>Submit New Idea</h1>
          <p>Share your innovation with the organization.</p>
        </div>
      </div>

      <form
        className="content-card idea-form"
        onSubmit={handleSubmit}
        noValidate
      >

        <div className="section-header">
          <h2>Idea Information</h2>
          <span className="muted-text">Version 1.0</span>
        </div>

        {/* Mandatory field information */}

        <div className="form-validation-info">

        </div>

        {/* Validation error message */}

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        <div className="form-grid">

          {/* Idea Title */}

          <div className="field full-width">

            <label htmlFor="title">
              Idea Title *
            </label>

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

          {/* Department */}

          <div className="field">

            <label htmlFor="department">
              Department *
            </label>

            <select
              id="department"
              name="department"
              value={form.department}
              onChange={handleChange}
              required
            >

              <option value="">Select Department</option>
              {departmentOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}

            </select>

          </div>

          {/* Category */}

          <div className="field">

            <label htmlFor="category">
              Category *
            </label>

            <select
              id="category"
              name="category"
              value={form.category}
              onChange={handleChange}
              required
            >

              <option value="">Select Category</option>
              {categoryOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}

            </select>

          </div>

          {/* Problem Statement / Description */}

          <div className="field full-width">

            <label htmlFor="problem">
              Problem Statement / Description *
            </label>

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

          {/* Proposed Solution */}

          <div className="field full-width">

            <label htmlFor="solution">
              Proposed Solution *
            </label>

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

          {/* Expected Business Impact */}

          <div className="field full-width">

            <label htmlFor="impact">
              Expected Business Impact *
            </label>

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

          {/* Technology Stack */}

          <div className="field">

            <label htmlFor="techStack">
              Technology Stack *
            </label>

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

          {/* Estimated Cost */}

          <div className="field">

            <label htmlFor="cost">
              Estimated Cost *
            </label>

            <input
              id="cost"
              name="cost"
              value={form.cost}
              onChange={handleChange}
              placeholder="Example: ₹10,000"
              maxLength={60}
              required
            />
            <small className="char-limit">{form.cost.length}/60 characters</small>

          </div>

          {/* Estimated Effort */}

          <div className="field">

            <label htmlFor="effort">
              Estimated Effort (hours) *
            </label>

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

          {/* Implementation Timeline */}

          <div className="field">

            <label htmlFor="timeline">
              Implementation Timeline (days) *
            </label>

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

          {/* Future Expansion Scope - Optional */}

          <div className="field full-width">

            <label htmlFor="futureScope">
              Future Expansion Scope
            </label>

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

          {/* Risks and Dependencies - Optional */}

          <div className="field full-width">

            <label htmlFor="risks">
              Risks and Dependencies
            </label>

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

        {/* Form Actions */}

        <div className="form-actions">

          <button
            type="button"
            className="secondary-button"
            onClick={() => navigate("/user/my-ideas")}
          >
            Cancel
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => saveIdea("Draft")}
          >
            Save Draft
          </button>

          <button
            type="submit"
            className="primary-button"
          >
            Submit Idea
          </button>

        </div>

      </form>

      {analysisIdea && (
        <AIAnalysisModal
          idea={analysisIdea}
          userName={userName}
          onClose={closeAnalysis}
        />
      )}

    </div>
  );
}

export default NewIdea;
