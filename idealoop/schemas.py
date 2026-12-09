"""Structured outputs, one per playbook. A playbook's `metadata.output_schema` names its class here."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field

Confidence = Literal["low", "medium", "high"]
RiskFlag = Literal[
    "privacy_pii", "security", "vague_scope", "unmeasurable_impact",
    "low_strategic_fit", "technical_complexity", "adoption_risk", "cost_overrun",
]
Recommendation = Literal["approve", "needs_revision", "reject", "merge"]
Relation = Literal["duplicate", "subset", "complementary", "related_distinct", "unrelated"]
LINK_RELATIONS = {"duplicate", "subset", "complementary"}
CRITERIA = ["business_impact", "technical_feasibility", "cost_effort", "strategic_alignment", "innovation", "clarity_completeness", "scalability_reusability"]

class Criterion(BaseModel):
    score: int = Field(ge=1, le=5)
    rationale: str
    confidence: Confidence = "medium"

class Scores(BaseModel):
    business_impact: Criterion
    technical_feasibility: Criterion
    cost_effort: Criterion
    strategic_alignment: Criterion      # NEW
    innovation: Criterion
    clarity_completeness: Criterion
    scalability_reusability: Criterion

class Evaluation(BaseModel):
    scores: Scores
    risk_flags: List[RiskFlag] = Field(default_factory=list)
    recommendation: Recommendation
    
class FormSuggestion(BaseModel):
    field: Literal["title", "department", "category", "problem", "solution", "impact",
                   "techStack", "cost", "effort", "timeline", "futureScope", "risks"]
    value: str


class FormSuggestions(BaseModel):
    suggestions: list[FormSuggestion]


# detect-overlaps
class PairJudgement(BaseModel):
    id: str
    relation: Relation
    explanation: str


class MergeProposal(BaseModel):
    parent_title: str
    parent_summary: str
    child_ids: List[str]
    why: str


class OverlapReport(BaseModel):
    pairs: List[PairJudgement]
    merge_proposal: Optional[MergeProposal]

class FieldChange(BaseModel):
    field: str
    before: Optional[str] = None
    after: Optional[str] = None
    reason: Optional[str] = None
    
# improve-idea
class Revision(BaseModel):
    title: str = Field(..., max_length=200)
    description: str = Field(..., max_length=1500)
    expected_impact: str = Field(..., max_length=1000)
    change_summary: str = Field(..., max_length=500)
    changes: List[FieldChange] = Field(default_factory=list)


class Suggestions(BaseModel):
    mvp_scope: str
    edge_cases: List[str]
    risks: List[str]
    success_metrics: List[str]
    suggested_revision: Revision


# review-discussion
class Position(BaseModel):
    who: str
    stance: Literal["for", "against", "neutral"]
    reason: str


class DiscussionSummary(BaseModel):
    tldr: str
    positions: List[Position]
    consensus: List[str]
    open_questions: List[str]
    concerns: List[str]
    overrides_note: str
    suggested_decision: Literal["approve", "needs_revision", "reject"]
    decision_rationale: str


# plan-execution
class MilestonePlan(BaseModel):
    title: str
    due_in_weeks: int
    done_when: str


class ImpactMetricPlan(BaseModel):
    metric: Literal["hours_saved_per_month", "cost_saved_per_month", "incidents_avoided_per_quarter"]
    planned: float
    baseline: str
    measurement: str


class ExecutionPlan(BaseModel):
    milestones: List[MilestonePlan]
    impact_metrics: List[ImpactMetricPlan]
    assumptions: List[str]
    first_status_update: str


class CombinedIdea(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=4000)
    expected_impact: str = Field(min_length=1, max_length=2000)


SCHEMAS = {c.__name__: c for c in (Evaluation, FormSuggestions, CombinedIdea, OverlapReport, Suggestions, DiscussionSummary, ExecutionPlan)}