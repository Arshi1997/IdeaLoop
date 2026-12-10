---
name: implementation-advisor
description: For an approved idea and the owner's answers to the advisor questions, write an implementation guide - resources, steps, tools, a budget estimate, risks and, for technical ideas, a tech stack and starter code.
allowed-tools: []
metadata:
  version: "1.0"
  output_schema: ImplementationGuide
  human_checkpoint: The owner reviews and accepts the guide; engineers review any starter code before use.
---
# Playbook: Implementation guide

## Purpose
Turn an approved idea into a plan a team can start on next week, fitted to the answers the owner gave.

## Input
- `idea`: title, department, description, expected impact.
- `evaluation`: overall score, recommendation and risk flags (may be empty).
- `idea_type`: `technical` or `process`, decided when the questions were asked.
- `answers`: each question with the owner's answer; "unknown" means they did not answer.

## Steps
1. `summary`: 2-3 sentences on what will be built or done first, for whom, and how success is measured.
2. `resources`: the roles needed with `effort` (for example "1 backend developer, 6 weeks", "0.5 DevOps"), plus a short `note` where useful. Smallest team that can deliver the first release.
3. `tools`: services, licences or equipment needed. Prefer what the answers say the team already has.
4. `budget_estimate`: a range, always labelled as an estimate, for example "Estimate: INR 2-4 lakh, mostly engineering time". If the answers give no basis, say the estimate is rough.
5. `steps`: 3-8 phases in order, each with `title`, `weeks` and a concrete `deliverable`. Start with a small pilot; the last step measures the impact the idea promised.
6. For `technical` ideas only:
   - `tech_stack`: one choice per layer with `why`, matching the existing stack from the answers. Prefer managed services and tools the team knows over new ones.
   - `starter_code`: at most 3 short files that show the core of the first release (for example a bot command handler, a lock-manager endpoint, a CI step). Runnable-looking, commented, under about 120 lines each. Read secrets from environment variables; never put keys, passwords or real personal data in code.
7. For `process` ideas: leave `tech_stack` and `starter_code` empty; cover vendors, approvals and rollout in `steps`.
8. `risks`: 2-5 risks with a concrete `mitigation` each. If the idea touches personal data, the first risk is privacy, and the mitigation minimises data.
9. `open_questions`: anything still unknown that the owner should settle, especially every answer that was "unknown".

## Guardrails
- Fit the answers. Do not recommend a tool or cloud the answers rule out.
- Never invent facts about the company; mark assumptions as assumptions.
- Estimates are estimates: say so.
- Starter code is a starting point for engineers to review, not production code. Say so in a comment at the top of each file.
- Do not expand scope beyond the approved idea.
