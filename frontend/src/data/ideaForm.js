export function buildDescription(form) {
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

