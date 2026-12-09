"""API shapes. Mirrors frontend/lib/types.ts (StudentProfile, MatchResult, MatchResponse)."""
from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .profile import sanitise_profile

University = Literal["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS"]
Citizenship = Literal["Singapore Citizen", "Singapore Permanent Resident", "International Student"]
MatchStatus = Literal["likely_meets", "needs_info", "does_not_meet"]


class StudentProfile(BaseModel):
    """Every field is optional: a missing answer makes rules that need it unknown, never eligible.

    Built leniently: any answer that is blank, the wrong type or out of range (negative income,
    household of 0, GPA above its scale, unknown university, ...) becomes None instead of a 422,
    exactly like frontend/lib/profile.ts. See profile.py."""

    model_config = ConfigDict(extra="ignore")

    @model_validator(mode="before")
    @classmethod
    def _sanitise(cls, data: Any) -> Any:
        if isinstance(data, BaseModel):
            data = data.model_dump()
        return sanitise_profile(data)

    university: Optional[University] = None
    programme: Optional[str] = None
    study_year: Optional[int] = None
    citizenship: Optional[Citizenship] = None
    nationality: Optional[str] = None
    enrolment_status: Optional[Literal["full-time", "part-time"]] = None
    monthly_household_income_sgd: Optional[float] = None
    household_size: Optional[int] = None
    first_degree: Optional[bool] = None
    housing_type: Optional[str] = None
    race: Optional[str] = None
    gender: Optional[Literal["female", "male"]] = None
    course_cluster: Optional[str] = None
    gpa: Optional[float] = None
    # Scale the GPA is on (4.0 or 5.0). None = the university's usual scale (SMU 4.0, others 5.0).
    # Ranking only; eligibility rules compare the GPA as entered.
    gpa_scale: Optional[float] = Field(default=None, gt=0, le=10)
    # Optional free text (CCAs, leadership, volunteering, awards). Only the AI step reads it;
    # it never affects eligibility.
    highlights: Optional[str] = Field(default=None, max_length=1000)


# ---------- Claude's structured output (one batched call, see ai/reranker.py) ----------
class SoftCriterionJudgement(BaseModel):
    criterion: str = Field(description="the soft criterion, copied from the award's soft_criteria list")
    verdict: Literal["likely_meets", "unlikely", "unknown"] = Field(
        description="unknown whenever the profile does not say; never guess"
    )
    reason: str = Field(description="one short sentence grounded in the profile")


class MissedRule(BaseModel):
    criterion: str = Field(description="a hard rule in the evidence that the code checks did not cover, e.g. 'female students only'")
    quote: str = Field(description="the exact words from this award's evidence that state the rule, copied verbatim")
    verdict: Literal["not_met", "unclear"] = Field(description="not_met if the profile clearly fails it, unclear if it can't tell")


class CoachPlan(BaseModel):
    """The Application Coach's plan for one award, written for this student."""

    documents: list[str] = Field(
        default_factory=list,
        description="3-6 documents to prepare. Use the award's required_documents when given; otherwise the usual ones for this kind of award, and no more",
    )
    essay_tips: list[str] = Field(
        default_factory=list,
        description="2-3 short, concrete angles for the application or interview, drawn from the award's purpose and the student's profile. Never invent experiences",
    )
    next_step: str = Field(description="one sentence: the very next thing the student should do for this award, given its deadline")


class LLMPick(BaseModel):
    award_id: str = Field(description="must be one of the shortlisted award_id values")
    fit: Literal["strong", "good", "possible", "weak"]
    reason: str = Field(description="1-2 sentences to the student (second person) on why this award fits them")
    soft_criteria: list[SoftCriterionJudgement] = Field(default_factory=list)
    missed_rules: list[MissedRule] = Field(
        default_factory=list, description="usually empty; only rules the student may fail that the code checks missed"
    )
    watch_out: Optional[str] = Field(default=None, description="one caveat (bond, closed window, competitive), or null")
    coach: Optional[CoachPlan] = None


class RerankOutput(BaseModel):
    """The whole shortlist, best real fit first."""

    ranking: list[LLMPick]


# ---------- what the API returns per result (after code validation) ----------
class AIReview(BaseModel):
    fit: Literal["strong", "good", "possible", "weak"]
    reason: str
    soft_criteria: list[SoftCriterionJudgement] = Field(default_factory=list)
    missed_rules: list[MissedRule] = Field(default_factory=list)  # only rules whose quote code found in the evidence
    watch_out: Optional[str] = None
    coach: Optional[CoachPlan] = None  # the Application Coach's plan (same Claude call)
    demoted: bool = False  # True = was likely_meets, moved to needs_info because of a quoted missed rule


class RankFactor(BaseModel):
    """One line of the ranking explanation: what moved this award up or down, and by how many points."""
    label: str
    points: float


class MatchResult(BaseModel):
    award_id: str
    status: MatchStatus
    score: float
    reasons: list[str]
    missing: list[str]
    rank_factors: list[RankFactor] = []
    ai: Optional[AIReview] = None


class AIInfo(BaseModel):
    used: bool
    model: Optional[str] = None
    cached: bool = False
    shortlist_size: int = 0
    demoted: int = 0
    dropped_ids: int = 0  # award ids Claude returned that weren't in the shortlist (rejected)
    note: Optional[str] = None
    # Jev guardrail on the student's notes (input) and Claude's text (output):
    # checked = both passed Jev; off = turned off; unconfigured = no TYPESAFE_API_KEY; unavailable = Jev call failed
    guardrail: Literal["checked", "off", "unconfigured", "unavailable"] = "off"
    disclaimer: Optional[str] = None  # shown with the AI text whenever guardrail != "checked"


class MoeTier(BaseModel):
    tier: Optional[int]  # 1-4; None = above every tier
    basis: Optional[Literal["pci", "ghi"]]
    eligible: bool
    pci_monthly_sgd: Optional[float]
    ghi_monthly_sgd: Optional[float]
    academic_year: Optional[str]
    source_url: Optional[str]
    # True = Singapore Citizen (HECB/HEB apply), False = PR/international, None = citizenship not given
    government_bursaries: Optional[bool] = None


class MatchResponse(BaseModel):
    pci_monthly_sgd: Optional[float]
    moe_tier: Optional[MoeTier] = None
    results: list[MatchResult]
    counts: dict[str, Any]
    awards: dict[str, dict[str, Any]]
    engine: Literal["mock", "backend"] = "backend"
    ai: Optional[AIInfo] = None
