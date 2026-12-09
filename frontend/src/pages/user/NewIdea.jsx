
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useIdeas } from "../../context/IdeaContext";
import toast from "../../components/toast";

function NewIdea() {

  const navigate = useNavigate();
  const { addIdea } = useIdeas();

  const [error, setError] = useState("");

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
      label: "Estimated Effort"
    },
    {
      key: "timeline",
      label: "Implementation Timeline"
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

  const email = sessionStorage.getItem("email");

  if (!email) {

    setError("Session expired. Please login again.");

    toast.error("Session expired. Please login again.");

    return;
  }

  const newIdea = {
    ...form,

    id: `IDEA-${crypto.randomUUID().slice(0, 8)}`,

    email: email,

    submittedBy: email.split("@")[0],

    version: "1.0",

    score: null,

    status: status,

    progress: 0,

    submittedDate: new Date().toISOString()
  };

  addIdea(newIdea);

  // Display success toast

  if (status === "Draft") {

    toast.success("Draft saved successfully!");

  } else {

    toast.success("Idea submitted successfully!");

  }

  navigate("/user/my-ideas");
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
              required
            />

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
              <option>QA</option>
              <option>Development</option>
              <option>DevOps</option>
              <option>Finance</option>
              <option>HR</option>
              <option>Admin</option>
              <option>Other</option>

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
              <option>Automation</option>
              <option>Artificial Intelligence</option>
              <option>Process Improvement</option>
              <option>Cost Optimization</option>
              <option>Security</option>
              <option>Other</option>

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
              required
            />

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
              required
            />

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
              required
            />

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
              required
            />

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
              required
            />

          </div>

          {/* Estimated Effort */}

          <div className="field">

            <label htmlFor="effort">
              Estimated Effort *
            </label>

            <input
              id="effort"
              name="effort"
              value={form.effort}
              onChange={handleChange}
              placeholder="Example: 40 hours"
              required
            />

          </div>

          {/* Implementation Timeline */}

          <div className="field">

            <label htmlFor="timeline">
              Implementation Timeline *
            </label>

            <input
              id="timeline"
              name="timeline"
              value={form.timeline}
              onChange={handleChange}
              placeholder="Example: 2 weeks"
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
            />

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
            />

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

    </div>
  );
}

export default NewIdea;
