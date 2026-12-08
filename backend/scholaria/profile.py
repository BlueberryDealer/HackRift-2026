"""Profile sanitising: the one place that turns whatever a client sent into a safe StudentProfile.

Mirror of frontend/lib/profile.ts (sanitiseProfile). Both sides must give the same answer, because
the frontend falls back to its own matcher when the backend is down; test_parity checks this with
backend/tests/fixtures/parity_odd_profiles.json.

Rules: an answer that is missing, blank, the wrong type or out of range becomes None ("you didn't
say"). It never raises, so an odd value can't crash a search, and it never invents an answer, so an
odd value can't make an award look eligible.
"""
from __future__ import annotations

import math
import re
from typing import Any, Optional

UNIVERSITIES = ("NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS")
CITIZENSHIPS = ("Singapore Citizen", "Singapore Permanent Resident", "International Student")
ENROLMENT = ("full-time", "part-time")
GENDERS = ("female", "male")

MAX_INCOME_SGD = 10_000_000  # a month; anything above is a typo
MAX_HOUSEHOLD = 50
MAX_STUDY_YEAR = 6
MAX_GPA_SCALE = 10
MAX_TEXT = 200  # programme, nationality, housing, race, cluster
MAX_HIGHLIGHTS = 1000

_NUMERIC = re.compile(r"^-?\d+(\.\d+)?$")


def number(v: Any) -> Optional[float]:
    """A finite number, or a plain numeric string ("3600", "4.2"). Booleans are not numbers."""
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v) if math.isfinite(v) else None
    if isinstance(v, str) and _NUMERIC.match(v.strip()):
        return float(v.strip())
    return None


def _int_in(v: Any, lo: int, hi: int) -> Optional[int]:
    n = number(v)
    if n is None or not n.is_integer() or not lo <= n <= hi:
        return None
    return int(n)


def _text(v: Any, limit: int = MAX_TEXT) -> Optional[str]:
    if not isinstance(v, str):
        return None
    t = v.strip()
    return t[:limit] if t else None


def _choice(v: Any, options: tuple[str, ...]) -> Optional[str]:
    t = _text(v)
    return t if t in options else None


def _bool(v: Any) -> Optional[bool]:
    return v if isinstance(v, bool) else None


def default_gpa_scale(university: Optional[str]) -> float:
    """SMU grades on 4.0; the other universities on 5.0. Same as gpa_scale in rules/ranking.py."""
    return 4.0 if university == "SMU" else 5.0


def sanitise_profile(raw: Any) -> dict[str, Any]:
    """Every StudentProfile field, each either a valid value or None."""
    r = raw if isinstance(raw, dict) else {}
    university = _choice(r.get("university"), UNIVERSITIES)

    income = number(r.get("monthly_household_income_sgd"))
    if income is not None and not 0 <= income <= MAX_INCOME_SGD:
        income = None

    scale = number(r.get("gpa_scale"))
    if scale is not None and not 0 < scale <= MAX_GPA_SCALE:
        scale = None
    gpa = number(r.get("gpa"))
    if gpa is not None and not 0 <= gpa <= (scale if scale is not None else default_gpa_scale(university)):
        gpa = None  # above the scale (e.g. 4.5 out of 4): can't be read, so it isn't used

    return {
        "university": university,
        "programme": _text(r.get("programme")),
        "study_year": _int_in(r.get("study_year"), 1, MAX_STUDY_YEAR),
        "citizenship": _choice(r.get("citizenship"), CITIZENSHIPS),
        "nationality": _text(r.get("nationality")),
        "enrolment_status": _choice(r.get("enrolment_status"), ENROLMENT),
        "monthly_household_income_sgd": income,
        "household_size": _int_in(r.get("household_size"), 1, MAX_HOUSEHOLD),
        "first_degree": _bool(r.get("first_degree")),
        "housing_type": _text(r.get("housing_type")),
        "race": _text(r.get("race")),
        "gender": _choice(r.get("gender"), GENDERS),
        "course_cluster": _text(r.get("course_cluster")),
        "gpa": gpa,
        "gpa_scale": scale,
        "highlights": _text(r.get("highlights"), MAX_HIGHLIGHTS),
    }
