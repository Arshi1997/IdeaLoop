import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useIdeas } from "../../context/IdeaContext";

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

    if (!form.title.trim()) {
      setError("Please enter an idea title.");
      return;
    }

    if (
      status !== "Draft" &&
      (
        !form.department ||
        !form.problem.trim() ||
        !form.solution.trim()
      )
    ) {
      setError("Please complete all mandatory fields.");
      return;
    }

    const email = sessionStorage.getItem("email");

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
      >

        <div className="section-header">
          <h2>Idea Information</h2>
          <span className="muted-text">Version 1.0</span>
        </div>

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        <div className="form-grid">

          <div className="field full-width">
            <label htmlFor="title">Idea Title *</label>
            <input
              id="title"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Enter idea title"
              required
            />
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
              <option>Development</option>
              <option>DevOps</option>
              <option>Finance</option>
              <option>HR</option>
              <option>Admin</option>
              <option>Other</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="category">Category</label>
            <select
              id="category"
              name="category"
              value={form.category}
              onChange={handleChange}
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
            <label htmlFor="problem">
              Problem Statement *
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

          <div className="field full-width">
            <label htmlFor="impact">
              Expected Business Impact
            </label>
            <textarea
              id="impact"
              name="impact"
              rows="3"
              value={form.impact}
              onChange={handleChange}
              placeholder="Cost savings, time savings, productivity..."
            />
          </div>

          <div className="field">
            <label htmlFor="techStack">Technology Stack</label>
            <input
              id="techStack"
              name="techStack"
              value={form.techStack}
              onChange={handleChange}
              placeholder="Python, React, AI..."
            />
          </div>

          <div className="field">
            <label htmlFor="cost">Estimated Cost</label>
            <input
              id="cost"
              name="cost"
              value={form.cost}
              onChange={handleChange}
              placeholder="Example: ₹10,000"
            />
          </div>

          <div className="field">
            <label htmlFor="effort">Estimated Effort</label>
            <input
              id="effort"
              name="effort"
              value={form.effort}
              onChange={handleChange}
              placeholder="Example: 40 hours"
            />
          </div>

          <div className="field">
            <label htmlFor="timeline">
              Implementation Timeline
            </label>
            <input
              id="timeline"
              name="timeline"
              value={form.timeline}
              onChange={handleChange}
              placeholder="Example: 2 weeks"
            />
          </div>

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
            />
          </div>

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
            />
          </div>

        </div>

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