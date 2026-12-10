---
name: advisor-questions
description: For an approved idea, ask the 3-5 questions whose answers most change how it should be implemented (where it runs, existing systems, constraints, scale), before any plan is written.
allowed-tools: []
metadata:
  version: "1.0"
  output_schema: AdvisorQuestions
  human_checkpoint: The idea's owner answers the questions; nothing is planned until they do.
---
# Playbook: Ask before planning

## Purpose
An implementation plan is only useful if it fits where the idea will live. Ask the few questions whose answers would change the plan, so the next step can recommend the right resources, steps and tools.

## Input
- `idea`: title, department, description, expected impact.
- `evaluation`: overall score, recommendation and risk flags (may be empty).

## Steps
1. Decide `idea_type`:
   - `technical` if delivering it means building or configuring software, data pipelines, integrations or infrastructure.
   - `process` if it is a purchase, a facilities change, a policy or a way of working.
2. Ask 3 to 5 questions, most important first. Cover the gaps the idea leaves open, choosing from:
   - Where it will run: which team, department, location, environments or systems.
   - What already exists: cloud, languages, CI/CD, chat tool (Slack or Teams), ticketing, data sources.
   - Constraints: budget range, deadline, compliance (personal data, PAN/Aadhaar, audit), approvals.
   - Scale: how many users, teams or records at first, and later.
   - Ownership: who will build it and who will run it afterwards.
3. For each question give a short `id` (q1, q2, ...), the `question`, and `why` in one sentence: what in the plan depends on the answer.
4. Where the likely answers are a short list, give 2-5 `options` (for example "Slack", "Microsoft Teams"). Leave `options` empty for free-text questions.

## Guardrails
- Do not ask what the idea already states.
- Never ask for passwords, keys, personal data or names of individuals.
- One topic per question; plain language a non-engineer can answer.
- For `process` ideas, ask about budget, approvals, location and rollout, not about technology.
