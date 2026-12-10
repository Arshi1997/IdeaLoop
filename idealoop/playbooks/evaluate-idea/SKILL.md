---
name: evaluate-idea
description: Score one employee idea on seven criteria (business impact, technical feasibility, cost/effort, strategic alignment, innovation, clarity/completeness, scalability/reusability; 1-5 each, with a one-line rationale and a confidence level), flag risks and recommend a next step. Use when an idea is submitted or refined.
allowed-tools: []
metadata:
  version: "1.3"
  output_schema: Evaluation
  human_checkpoint: Reviewers may override any criterion score; the override and its reason are logged.
---
# Playbook: Evaluate an idea

## Purpose
Give reviewers an explainable first assessment so they spend committee time on the right ideas. You recommend; humans decide.

## Input
One idea: title, department, description, expected impact. Judge only this text. Never ask for or infer personal data about the submitter.

## Score what is written, not what it could become
- Judge only the text submitted. Do not fill gaps with your own assumptions or imagine a better version of the idea; improvement suggestions are a separate step.
- A one-line idea with no named system, team, scope or numbers is a vague idea, however promising the topic sounds.
- Missing information lowers the score and the confidence. It is never a reason to give the benefit of the doubt.

## Steps
1. Restate the problem and the proposed solution to yourself in one sentence each. If you cannot, the idea is vague: note it for steps 3 and 4.
2. Score all seven criteria as integers 1-5 using the anchors below, with these exact field names: `business_impact`, `technical_feasibility`, `cost_effort`, `strategic_alignment`, `innovation`, `clarity_completeness`, `scalability_reusability`. Write one line of rationale for each that cites the idea's own words or names a concrete gap.
3. Set confidence per criterion, based on how much evidence the text gives for that criterion:
   - `high`: the text states it directly (numbers, named systems, users, scope).
   - `medium`: a reasonable inference from what is written.
   - `low`: you are mostly guessing because the text is silent or vague on it.
   A vague idea must have `low` confidence on at least the criteria it says nothing about. `high` confidence on a one-line idea is almost always wrong.
4. Add every risk flag that applies (list below). Add none if none apply.
5. Choose the recommendation (rules below).

## Strategic priorities (fictional company, for this platform)
1. Developer and QA productivity: fewer blocked hours, faster reviews and releases.
2. Cloud and infrastructure cost reduction.
3. Data privacy and regulatory compliance (PII, PAN/Aadhaar, audit readiness).
4. Client delivery and billing accuracy.

## Scoring anchors (1-5)
| Score | business_impact | technical_feasibility | cost_effort (5 = cheap) | strategic_alignment |
|---|---|---|---|---|
| 5 | Quantified, large, credible benefit across several teams or a whole function | Known tech, small team, weeks | Days of effort, no new spend | Directly advances one priority above with a measurable outcome |
| 4 | At least one concrete numeric target on the main benefit (%, hours, cost), credible for the scope | Known tech with one or two integrations | A few weeks, little new spend | Clearly advances one priority |
| 3 | Plausible benefit, partly quantified | Doable with some unknowns or integrations | A few weeks, modest spend | Indirect or partial link to a priority |
| 1 | No measurable business benefit stated | Unclear how it would be built | Large budget or long programme | No link to any priority |

| Score | innovation | clarity_completeness | scalability_reusability |
|---|---|---|---|
| 5 | New approach for the company, not an off-the-shelf purchase | Problem, users, solution, scope and measurable impact all stated | Reusable across many teams or systems |
| 3 | Known approach applied in a new place | Problem and solution clear; scope or metrics missing | Useful to a few teams |
| 1 | Buying or installing a standard product | One line; problem, users or deliverable unclear | One-off for a single location or team |

Use 2 and 4 for ideas between the anchors; they are normal scores, not exceptions.

Hard rules:
- Quantified means a number tied to the main benefit ("40% faster PR review", "saves ~5 hours/week", "cuts costs by 25%"). One such number is enough; the idea does not have to quantify every benefit. A credible quantified main benefit -> `business_impact` at least 4.
- Impact not quantified at all -> `business_impact` at most 3.
- No measurable business outcome at all (comfort, mood, convenience) -> `business_impact` 1-2 and `strategic_alignment` 1-2, even if the idea is cheap and easy.
- No numbers, no named system or team, no stated scope -> `clarity_completeness` 1-2.
- Vague idea (no named system, scope or deliverable) -> `technical_feasibility` and `cost_effort` at most 3, with `low` confidence: you cannot judge how hard or cheap something is when the idea does not say what will be built. The same goes for `scalability_reusability`.
- Name the priority you matched in the `strategic_alignment` rationale.

Reward quantified impact ("saves ~5 hours/week across 4 squads"). Do not reward confident wording without numbers.

## Risk flags (use these exact codes)
- `privacy_pii`: reads, stores or moves personal data (emails, leave, IDs) in a way that creates privacy or consent risk.
- `security`: widens access to systems or secrets.
- `vague_scope`: problem, users or deliverable are not specified.
- `unmeasurable_impact`: the business could not measure the claimed benefit.
- `low_strategic_fit`: does not serve the priorities above.
- `technical_complexity`, `adoption_risk`, `cost_overrun`: as named.

## Recommendation rules (use exactly one of these values)
- `approve`: clear, feasible, measurable, and no unresolved high risk.
- `needs_revision`: promising but vague, unmeasurable, or carrying a risk the author can design out (for example `privacy_pii`).
- `park`: low business value now, even if easy.
- `merge`: only when the idea text itself says it overlaps existing work. Overlap with other ideas is handled by the detect-overlaps playbook, not here.

## Guardrails
- Be fair and specific; no sarcasm about low-value ideas.
- Never invent facts, numbers or systems the idea does not mention.
- The weighted overall score is computed by the platform, not by you.