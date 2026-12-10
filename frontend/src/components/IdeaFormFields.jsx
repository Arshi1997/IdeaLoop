import { useId } from "react";
import { categoryOptions, departmentOptions } from "../data/ideaOptions";

export default function IdeaFormFields({ form, onChange: handleChange, readOnly = false }) {
  const prefix = useId();
  return (
    <fieldset className="form-grid idea-form-fields" disabled={readOnly}>
      <div className="field full-width">
        <label htmlFor={`${prefix}-title`}>Idea Title *</label>
        <input
          id={`${prefix}-title`}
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
        <label htmlFor={`${prefix}-department`}>Department *</label>
        <select
          id={`${prefix}-department`}
          name="department"
          value={form.department}
          onChange={handleChange}
          required
        >
          <option value="">Select Department</option>
          {form.department && !departmentOptions.includes(form.department) && <option>{form.department}</option>}
          {departmentOptions.map((option) => <option key={option}>{option}</option>)}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${prefix}-category`}>Category *</label>
        <select
          id={`${prefix}-category`}
          name="category"
          value={form.category}
          onChange={handleChange}
          required
        >
          <option value="">Select Category</option>
          {form.category && !categoryOptions.includes(form.category) && <option>{form.category}</option>}
          {categoryOptions.map((option) => <option key={option}>{option}</option>)}
        </select>
      </div>

      <div className="field full-width">
        <label htmlFor={`${prefix}-problem`}>Problem Statement / Description *</label>
        <textarea
          id={`${prefix}-problem`}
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
        <label htmlFor={`${prefix}-solution`}>Proposed Solution *</label>
        <textarea
          id={`${prefix}-solution`}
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
        <label htmlFor={`${prefix}-impact`}>Expected Business Impact *</label>
        <textarea
          id={`${prefix}-impact`}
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
        <label htmlFor={`${prefix}-techStack`}>Technology Stack *</label>
        <input
          id={`${prefix}-techStack`}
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
        <label htmlFor={`${prefix}-cost`}>Estimated Cost (₹) *</label>
        <input
          id={`${prefix}-cost`}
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
        <label htmlFor={`${prefix}-effort`}>Estimated Effort (hours) *</label>
        <input
          id={`${prefix}-effort`}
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
        <label htmlFor={`${prefix}-timeline`}>Implementation Timeline (days) *</label>
        <input
          id={`${prefix}-timeline`}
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
        <label htmlFor={`${prefix}-futureScope`}>Future Expansion Scope</label>
        <textarea
          id={`${prefix}-futureScope`}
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
        <label htmlFor={`${prefix}-risks`}>Risks and Dependencies</label>
        <textarea
          id={`${prefix}-risks`}
          name="risks"
          rows="3"
          value={form.risks}
          onChange={handleChange}
          placeholder="Describe potential risks and dependencies (optional)"
          maxLength={1000}
        />
        <small className="char-limit">{form.risks.length}/1000 characters</small>
      </div>
    </fieldset>
  );
}
