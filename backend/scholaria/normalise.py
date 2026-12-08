"""Award record normalising: every record is checked and repaired once, when the data is loaded.

Mirror of frontend/lib/awardData.ts (normaliseAward). Both sides load the same files, so both must
repair them the same way; test_parity checks this on backend/tests/fixtures/odd_awards.json.

- A record without a usable id, name, institution, type or official link is dropped (logged):
  every result must link to its official page.
- A field with the wrong shape becomes "unknown" (None), never "no restriction", so bad data can
  only make an award a possible match, never likely eligible.
- A rule tree we can't read is replaced by an empty group marked low-confidence, so the award shows
  "income or other rules are unclear" instead of silently losing an income cap.
- Lists the UI loops over (warnings) and lookups (evidence, confidence) become empty, not None.
"""
from __future__ import annotations

import math
import re
from typing import Any, Optional

from .profile import UNIVERSITIES

INSTITUTIONS = (*UNIVERSITIES, "ANY")
TYPES = ("scholarship", "bursary", "grant")
BASES = ("per_year", "one_off", "per_semester", "per_month", "tuition_based", "other")
ENROLMENT = ("full-time", "part-time", "ANY")
OPS = ("<", "<=", ">", ">=", "==", "in")
GENDERS = ("female", "male")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# A rule tree that can't be read: an empty group, gated by confidence 0 (see the module docstring).
UNREADABLE_RULES: dict[str, Any] = {"all": []}

Award = dict[str, Any]


def _num(v: Any) -> Optional[float]:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        return None
    return v


def _nonneg(v: Any) -> Optional[float]:
    n = _num(v)
    return n if n is not None and n >= 0 else None


def _str(v: Any) -> Optional[str]:
    return v if isinstance(v, str) and v.strip() else None


def _str_list(v: Any) -> Optional[list[str]]:
    """A list of strings (other items dropped). A single string becomes a one-item list."""
    if isinstance(v, str):
        return [v] if v.strip() else None
    if not isinstance(v, list):
        return None
    return [x for x in v if isinstance(x, str) and x.strip()]


def _date(v: Any) -> Optional[str]:
    return v if isinstance(v, str) and _DATE.match(v) else None


def _rule(n: Any) -> bool:
    """True if `n` is a rule tree the evaluator can read."""
    if not isinstance(n, dict):
        return False
    if "field" in n:
        if not isinstance(n["field"], str) or n.get("op") not in OPS or "value" not in n:
            return False
        v = n["value"]
        if isinstance(v, list):
            return all(isinstance(x, (str, int, float)) and not isinstance(x, bool) for x in v)
        return isinstance(v, (str, bool)) or _num(v) is not None
    kids = n.get("all") if n.get("all") is not None else n.get("any")
    return isinstance(kids, list) and all(_rule(k) for k in kids)


def _amount(v: Any) -> Optional[dict[str, Any]]:
    if not isinstance(v, dict):
        return None
    value = _num(v.get("value"))
    return {
        "value": value if value is not None and value > 0 else None,
        "currency": "SGD",
        "basis": v.get("basis") if v.get("basis") in BASES else None,
        "note": _str(v.get("note")),
    }


def _stacking(v: Any) -> Optional[dict[str, Any]]:
    if not isinstance(v, dict):
        return None
    allowed = v.get("allowed_with_other_awards")
    return {"allowed_with_other_awards": allowed if isinstance(allowed, bool) else None, "note": _str(v.get("note"))}


def normalise_award(raw: Any) -> Optional[Award]:
    """The record with every field in a shape the matcher and UI can use, or None to drop it."""
    if not isinstance(raw, dict):
        return None
    rid, name, src = _str(raw.get("id")), _str(raw.get("name")), _str(raw.get("source_url"))
    inst, typ = raw.get("institution"), raw.get("type")
    if not rid or not name or not src or inst not in INSTITUTIONS or typ not in TYPES:
        return None

    confidence = {
        k: v for k, v in (raw.get("confidence_by_field") or {}).items() if isinstance(k, str) and _num(v) is not None
    } if isinstance(raw.get("confidence_by_field"), dict) else {}
    evidence = {
        k: v for k, v in raw["evidence_by_field"].items() if isinstance(k, str) and isinstance(v, str)
    } if isinstance(raw.get("evidence_by_field"), dict) else {}

    rules = raw.get("eligibility")
    if rules is not None and not _rule(rules):
        rules = dict(UNREADABLE_RULES)
        confidence["eligibility"] = 0.0

    study_year = raw.get("study_year")
    study_year = (
        [int(y) for y in study_year if _num(y) is not None and float(y).is_integer()]
        if isinstance(study_year, list) else None
    )
    institutions = _str_list(raw.get("institutions"))
    gender = [g for g in (_str_list(raw.get("gender")) or []) if g in GENDERS] or None

    out: Award = {
        **raw,
        "id": rid,
        "name": name.strip(),
        "institution": inst,
        "institutions": [u for u in institutions if u in UNIVERSITIES] if institutions is not None else None,
        "provider": _str(raw.get("provider")),
        "type": typ,
        "source_url": src,
        "source_retrieved_at": raw.get("source_retrieved_at") if isinstance(raw.get("source_retrieved_at"), str) else "",
        "conditions_url": _str(raw.get("conditions_url")),
        "academic_year": _str(raw.get("academic_year")),
        "application_open": _date(raw.get("application_open")),
        "application_deadline": _date(raw.get("application_deadline")),
        "application_url": _str(raw.get("application_url")),
        "amount": _amount(raw.get("amount")),
        "duration_years": _nonneg(raw.get("duration_years")),
        "citizenship": _str_list(raw.get("citizenship")),
        "programmes": _str_list(raw.get("programmes")),
        "course_clusters": _str_list(raw.get("course_clusters")),
        "study_year": study_year,
        "enrolment_status": raw.get("enrolment_status") if raw.get("enrolment_status") in ENROLMENT else None,
        "race": _str_list(raw.get("race")),
        "eligibility": rules,
        "merit_requirements": _str_list(raw.get("merit_requirements")),
        "bond_years": _nonneg(raw.get("bond_years")),
        "stacking": _stacking(raw.get("stacking")),
        "required_documents": _str_list(raw.get("required_documents")),
        "review_status": raw.get("review_status") if raw.get("review_status") in ("needs_review", "approved") else "needs_review",
        "warnings": _str_list(raw.get("warnings")) or [],
        "evidence_by_field": evidence,
        "confidence_by_field": confidence,
    }
    if "gender" in raw or gender:
        out["gender"] = gender
    return out
