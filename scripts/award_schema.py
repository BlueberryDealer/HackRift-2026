"""Award record schema (docs/spec.md section 5), as Pydantic models.

Two models live here:
- AwardRecord: the stored record. This is the data contract the app reads.
- ExtractedAward: what Claude is asked to return. It is flatter than
  AwardRecord (no dicts, rule tree as a JSON string) so it works with
  structured outputs. to_record() converts it.

Move this file to backend/schema.py when the backend exists.

Conventions: null = unknown (never unrestricted). ["ANY"] = the source says
explicitly that anyone qualifies. institution "ANY" = a scheme open at several
universities (see `institutions` for which ones; null there = all six).
"""
from __future__ import annotations

import json
import re
from typing import Literal, Optional, Union

from pydantic import BaseModel, Field, field_validator, model_validator

INSTITUTIONS = ("NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS")
Institution = Literal["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS", "ANY"]
AwardType = Literal["scholarship", "bursary", "grant"]
Basis = Literal["per_year", "one_off", "per_semester", "per_month", "tuition_based", "other"]
Op = Literal["<", "<=", ">", ">=", "==", "in"]
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Ids from Daryl's data/sit_sample.json, kept as-is so links to them don't break.
# New records must start with the uni prefix (nus-, sit-, any-, ...).
LEGACY_IDS = {"sit-scholarship", "ocbc-sit-scholarship", "synthesize-bursary", "ti-sui-tsu-bursary"}
ID_PREFIX = re.compile(r"^(nus|ntu|smu|sutd|sit|suss|any)-[a-z0-9-]+$")

# Fields a rule condition may test. Keep in sync with the form (spec section 7).
RULE_FIELDS = {
    "pci_monthly_sgd", "nett_pci_monthly_sgd", "ghi_monthly_sgd", "citizenship", "programme", "course_cluster",
    "study_year", "enrolment_status", "race", "first_degree", "holds_award",
    "gpa", "housing_type",
}


# ---------- rule tree ----------
class Condition(BaseModel):
    field: str
    op: Op
    value: Union[float, int, str, bool, list[str], list[int]]

    @field_validator("field")
    @classmethod
    def known_field(cls, v: str) -> str:
        if v not in RULE_FIELDS:
            raise ValueError(f"unknown rule field {v!r}; allowed: {sorted(RULE_FIELDS)}")
        return v


class Group(BaseModel):
    all: Optional[list["Node"]] = None
    any: Optional[list["Node"]] = None

    @model_validator(mode="after")
    def exactly_one(self):
        if (self.all is None) == (self.any is None):
            raise ValueError("a group needs exactly one of 'all' or 'any'")
        return self


Node = Union[Group, Condition]
Group.model_rebuild()


# ---------- stored record ----------
class Amount(BaseModel):
    value: Optional[float] = None
    currency: Literal["SGD"] = "SGD"
    basis: Optional[Basis] = None
    note: Optional[str] = None


class Stacking(BaseModel):
    allowed_with_other_awards: Optional[bool] = None
    note: Optional[str] = None


class AwardRecord(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]+$")
    name: str
    institution: Institution
    institutions: Optional[list[Literal["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS"]]] = None
    provider: Optional[str] = None
    type: AwardType
    source_url: str
    source_retrieved_at: str
    conditions_url: Optional[str] = None
    academic_year: Optional[str] = None
    application_open: Optional[str] = None
    application_deadline: Optional[str] = None
    application_url: Optional[str] = None
    amount: Optional[Amount] = None
    duration_years: Optional[float] = None
    citizenship: Optional[list[str]] = None
    programmes: Optional[list[str]] = None
    course_clusters: Optional[list[str]] = None
    study_year: Optional[list[int]] = None
    enrolment_status: Optional[Literal["full-time", "part-time", "ANY"]] = None
    race: Optional[list[str]] = None
    gender: Optional[list[Literal["female", "male"]]] = None  # null = not restricted / not stated
    eligibility: Optional[Node] = None
    merit_requirements: Optional[list[str]] = None
    bond_years: Optional[float] = None
    stacking: Optional[Stacking] = None
    required_documents: Optional[list[str]] = None
    review_status: Literal["needs_review", "approved"] = "needs_review"
    warnings: list[str] = Field(default_factory=list)
    evidence_by_field: dict[str, str] = Field(default_factory=dict)
    confidence_by_field: dict[str, float] = Field(default_factory=dict)

    @field_validator("id")
    @classmethod
    def id_prefix(cls, v: str) -> str:
        if v not in LEGACY_IDS and not ID_PREFIX.match(v):
            raise ValueError("id must start with a uni prefix (e.g. sit-) unless it is a legacy SIT sample id")
        return v

    @field_validator("application_open", "application_deadline")
    @classmethod
    def iso_date(cls, v):
        if v is not None and not ISO_DATE.match(v):
            raise ValueError("dates must be ISO YYYY-MM-DD (use null and a warning if the year is missing)")
        return v

    @field_validator("source_url", "conditions_url", "application_url")
    @classmethod
    def https(cls, v):
        if v is not None and not v.startswith("https://"):
            raise ValueError("URLs must be absolute https")
        return v

    @model_validator(mode="after")
    def institution_rules(self):
        if self.institution != "ANY" and self.institutions is not None:
            raise ValueError("institutions is only for institution='ANY'")
        if self.race is not None and self.type == "scholarship" and not self.warnings:
            # race is meant for community bursaries; scholarships need a reason
            self.warnings.append("race restriction on a scholarship; confirm with source")
        return self


# ---------- what Claude returns ----------
class FieldEvidence(BaseModel):
    field: str = Field(description="name of the AwardRecord field this supports")
    quote: str = Field(description="short verbatim quote from the page, under 160 characters")
    confidence: float = Field(description="0-1: how directly the quote states the value")


# The Claude API allows at most 16 nullable/union parameters in a structured-output
# schema, so every field here is non-nullable and uses a sentinel for "not stated":
#   str -> ""   list -> []   number -> -1   enum -> "unknown"
# to_record() turns the sentinels back into null before building AwardRecord.
UNKNOWN_NUM = -1.0


class ExtractedAward(BaseModel):
    name: str
    provider: str = Field(description='"" if not stated')
    type: AwardType
    conditions_url: str = Field(description='"" if not stated')
    academic_year: str = Field(description='"" if not stated')
    application_open: str = Field(description='ISO date, only if the page gives the year; "" otherwise')
    application_deadline: str = Field(description='ISO date, only if the page gives the year; "" otherwise')
    application_url: str = Field(description='"" if not stated')
    amount_value: float = Field(description="-1 if not stated")
    amount_basis: Literal["per_year", "one_off", "per_semester", "per_month", "tuition_based", "other", "unknown"]
    amount_note: str = Field(description='"" if none')
    duration_years: float = Field(description="-1 if not stated")
    citizenship: list[str] = Field(description='e.g. ["Singapore Citizen"]; ["ANY"] only if explicitly open to all; [] if not stated')
    programmes: list[str] = Field(description="exact programme names; [] if not restricted or not stated")
    study_year: list[int] = Field(description="[] if not stated")
    enrolment_status: Literal["full-time", "part-time", "ANY", "unknown"]
    race: list[str] = Field(description="only when the source restricts by race; [] otherwise")
    gender: list[str] = Field(description='["female"] or ["male"] only when the source restricts by gender; [] otherwise')
    eligibility_json: str = Field(
        description='rule tree as JSON, e.g. {"all":[{"field":"pci_monthly_sgd","op":"<=","value":1000}]}. '
                    f"Fields: {sorted(RULE_FIELDS)}. Ops: < <= > >= == in. \"\" if no numeric or AND/OR rule.")
    merit_requirements: list[str] = Field(description="[] if none stated")
    bond_years: float = Field(description="0 only if the page says bond-free / no bond; -1 if not stated")
    stacking_allowed: Literal["yes", "no", "unknown"]
    stacking_note: str = Field(description='"" if none')
    required_documents: list[str] = Field(description="[] if not stated")
    warnings: list[str] = Field(description="stale dates, conflicting numbers, vague criteria, info only in images/PDFs")
    evidence: list[FieldEvidence]

    def to_record(self, *, id: str, institution: str, source_url: str, retrieved_at: str,
                  institutions: Optional[list[str]] = None) -> AwardRecord:
        def s(v: str) -> Optional[str]:
            v = (v or "").strip()
            return v or None

        def n(v: float) -> Optional[float]:
            return None if v is None or v < 0 else v

        def l(v: list) -> Optional[list]:
            return list(v) if v else None

        warnings = list(self.warnings)
        eligibility = None
        if s(self.eligibility_json):
            try:
                eligibility = json.loads(self.eligibility_json)
            except json.JSONDecodeError:
                warnings.append("eligibility rule tree was not valid JSON; dropped")
        basis = None if self.amount_basis == "unknown" else self.amount_basis
        amount = None
        if n(self.amount_value) is not None or basis or s(self.amount_note):
            amount = Amount(value=n(self.amount_value), basis=basis, note=s(self.amount_note))
        allowed = {"yes": True, "no": False}.get(self.stacking_allowed)
        stacking = None
        if allowed is not None or s(self.stacking_note):
            stacking = Stacking(allowed_with_other_awards=allowed, note=s(self.stacking_note))
        return AwardRecord(
            id=id, name=self.name, institution=institution, institutions=institutions,
            provider=s(self.provider), type=self.type, source_url=source_url,
            source_retrieved_at=retrieved_at, conditions_url=s(self.conditions_url),
            academic_year=s(self.academic_year), application_open=s(self.application_open),
            application_deadline=s(self.application_deadline), application_url=s(self.application_url),
            amount=amount, duration_years=n(self.duration_years), citizenship=l(self.citizenship),
            programmes=l(self.programmes), course_clusters=None, study_year=l(self.study_year),
            enrolment_status=None if self.enrolment_status == "unknown" else self.enrolment_status,
            race=l(self.race),
            gender=[g for g in {x.strip().lower() for x in self.gender} if g in ("female", "male")] or None,
            eligibility=eligibility,
            merit_requirements=l(self.merit_requirements), bond_years=n(self.bond_years),
            stacking=stacking, required_documents=l(self.required_documents),
            warnings=warnings,
            evidence_by_field={e.field: e.quote for e in self.evidence},
            confidence_by_field={e.field: round(max(0.0, min(1.0, e.confidence)), 2) for e in self.evidence},
        )
