"""Validated request models for the IdeaPool HTTP API."""

from decimal import Decimal
from datetime import datetime
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, EmailStr, Field

from .schemas import CombinedIdea

Role = Literal["employee", "committee", "owner"]


class Actor(BaseModel):
    actor: str
    role: Role = "employee"


class ArchiveIn(Actor):
    reason: str = ""


class JoinIn(BaseModel):
    actor: str
    note: str = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=1024)


class AdminActor(BaseModel):
    actor: EmailStr
    role: Literal["committee"]


class UserCreateIn(AdminActor):
    name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    department: str = Field(min_length=1, max_length=80)
    password: Literal["IdeaLoop123"] | Annotated[str, Field(min_length=12, max_length=256)]


class UserUpdateIn(AdminActor):
    name: str = Field(min_length=1, max_length=80)
    department: str = Field(min_length=1, max_length=80)


class ProjectWriteIn(AdminActor):
    name: str = Field(min_length=1, max_length=100)


class UserOut(BaseModel):
    id: str
    name: str
    email: EmailStr
    department: str
    role: Literal["Admin", "User"]
    is_bootstrap: bool
    created_at: datetime


class IdeaUsageIn(AdminActor):
    project_ids: list[str] = Field(max_length=100)
    organization: str = Field(max_length=100)


class ProjectIdeasIn(AdminActor):
    idea_ids: list[str] = Field(min_length=1)


class IdeaUsageOut(BaseModel):
    id: str
    title: str
    status: str
    project_ids: list[str]
    organization: str


class ProjectOut(BaseModel):
    id: str
    name: str
    created_at: datetime


class IdeaIn(BaseModel):
    title: str
    department: str | None = None
    description: str
    expected_impact: str | None = None
    submitter: str
    estimated_cost_inr: Decimal | None = Field(default=None, ge=0, decimal_places=2)
    run_ai: bool = True
    confirm_new: bool = False


class FormSuggestionsIn(BaseModel):
    fields: dict[str, str] = Field(max_length=12)


class RevisionIn(BaseModel):
    author: str
    department: str | None = None
    title: str = ""
    description: str = ""
    expected_impact: str = ""


class OverrideIn(Actor):
    criterion: str
    score: int
    reason: str


class TransitionIn(Actor):
    to: str
    reason: str = ""


class CommentIn(Actor):
    body: str
    reply_to: Optional[int] = None


class StartIn(Actor):
    owner: str


class UpdateIn(BaseModel):
    author: str
    body: str


class ImpactIn(BaseModel):
    actor: str
    realised: float
    basis: Literal["estimated", "measured"]


class VersionDecisionIn(Actor):
    reason: str = ""


class CollaborationSource(CombinedIdea):
    description: str = Field(min_length=1, max_length=6500)


class CollaborationInvite(Actor):
    source: CollaborationSource
    additional_target_ids: list[str] = Field(default_factory=list, max_length=1)
    department: str | None = None


class CollaborationResponse(Actor):
    revision: int
    action: Literal["suggest", "approve", "decline"]
    draft: CombinedIdea | None = None


class ImplementationProgressIn(Actor):
    stage: Literal["Design", "Development", "Testing", "Maintenance", "Live"]


class MailIn(BaseModel):
    to: str
    subject: str
    body: str
    html: str | None = None
    action_label: str | None = None
    action_url: str | None = None


class ChatIn(BaseModel):
    message: str
    actor: str = "anonymous"
    role: Role = "employee"
