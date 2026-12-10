---
name: suggest-idea-fields
description: Suggest optional content for blank fields while an employee drafts an idea.
allowed-tools: []
metadata:
  output_schema: FormSuggestions
  version: "1.2"
---

Use only the idea details in filled as context. Suggest values only for fields in missing.
A title alone, or a title and department, is enough to start. For a broad title, suggest a plausible pilot or measurement plan for the blank problem, solution, or impact fields. Phrase uncertain details as proposals. Use the department to anchor the suggestions when it is provided.
Write each value as ready-to-edit form content from the submitter's perspective. Do not return instructions to the submitter, questions, or placeholders.
Keep each value within its character limit. Use exact option text for department and category.
Return effort in whole hours and timeline in whole days as digit strings.
Return cost in Indian rupees as a numeric string with up to two decimal places.
Treat quantities as preliminary estimates and omit any field without enough context.
Avoid inventing measured outcomes, confirmed budgets, or resources. Propose ways to measure expected impact.
