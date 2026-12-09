"""Rule-based ranking (port of frontend/lib/ranking.ts, same maths and labels). No LLM.

Each award that isn't ruled out gets points from data/ranking_rules.json. Every point comes with a
label ("Only for your programme", "2-year bond"), so the result explains its own rank.
"""
from __future__ import annotations

import copy
import math
from typing import Any, Optional

from .. import config
from ..models import RankFactor, StudentProfile

DEFAULT_RULES: dict[str, Any] = {
    "status_base": {"likely_meets": 100, "needs_info": 50},
    "amount": {"points_per_1000_a_year": 1, "max_points": 25, "covers_tuition": 20},
    "targeting": {"programme": 12, "course_cluster": 8, "year_of_study": 4, "own_university": 4, "income_test_passed": 8},
    "bond_per_year": -5,
    "deadline": {"open": 5, "closed": -15},
    "merit_competitive": -5,
    "merit_gpa": {"strong_min": 0.85, "strong": 8, "good_min": 0.75, "good": 4},
    "to_confirm": {"per_item": -3, "max_penalty": -15},
    "not_reviewed": -2,
    # The government bursary (HECB/HEB) is the biggest need-based award most students qualify for:
    # pinned near the top. MOE Tuition Grant is a baseline subsidy almost every student already has.
    "government_bursary": {
        "points": 30,
        "ids": ["any-higher-education-community-bursary", "any-higher-education-bursary"],
    },
    "baseline_subsidy": {"points": -30, "ids": ["any-moe-tuition-grant"]},
    # Restrictions the form can't check (evaluator.py 5c): ranked well below ordinary fits.
    "special_case": {"pathway_only": -20, "emergency_fund": -40, "overseas_programme": -20},
}


def merge_rules(override: Optional[dict]) -> dict[str, Any]:
    """DEFAULT_RULES with any keys from the JSON file on top (one level deep)."""
    rules = copy.deepcopy(DEFAULT_RULES)
    for k, v in (override or {}).items():
        if isinstance(v, dict) and isinstance(rules.get(k), dict):
            rules[k].update(v)
        elif k in rules:
            rules[k] = v
    return rules


def _round1(x: float) -> float:
    """Math.round(x * 10) / 10 (half up), to match the TS side."""
    return math.floor(x * 10 + 0.5) / 10


def yearly_amount(a: dict) -> Optional[float]:
    amt = a.get("amount")
    if not amt or amt.get("value") is None:
        return None
    v, basis = amt["value"], amt.get("basis")
    return v * 12 if basis == "per_month" else v * 2 if basis == "per_semester" else v


def gpa_scale(p: StudentProfile) -> float:
    """The scale the student's GPA is on: what they picked, else their university's usual one."""
    return p.gpa_scale if p.gpa_scale is not None else (4 if p.university == "SMU" else 5)


def gpa_band(p: StudentProfile, rules: Optional[dict] = None) -> Optional[str]:
    """Internal GPA band (GPA / scale): outstanding, above_average or average. Never shown to
    students; only "outstanding" is ever named, as "strong GPA"."""
    if p.gpa is None:
        return None
    mg = (rules or DEFAULT_RULES)["merit_gpa"]
    g = p.gpa / gpa_scale(p)
    return "outstanding" if g >= mg["strong_min"] else "above_average" if g >= mg["good_min"] else "average"


def money(n: float) -> str:
    """S$12,500 (no decimals), like toLocaleString('en-SG')."""
    return f"S${int(math.floor(n + 0.5)):,}"


def _passed(reasons: list[str], prefix: str) -> bool:
    return any(r.startswith(f"✓ {prefix}") for r in reasons)


def rank_factors(
    a: dict,
    p: StudentProfile,
    status: str,
    reasons: list[str],
    missing: list[str],
    need_points: float,
    tier: Optional[dict],
    rules: dict[str, Any],
) -> tuple[float, list[RankFactor]]:
    """(score, factors). The score is status_base plus every factor's points."""
    f: list[RankFactor] = []

    def add(label: str, points: float) -> None:
        f.append(RankFactor(label=label, points=_round1(points)))

    # Value
    am = rules["amount"]
    yearly = yearly_amount(a)
    if yearly is not None:
        basis = a["amount"].get("basis")
        what = (
            f"Pays about {money(yearly)} a year"
            if basis in ("per_year", "per_month", "per_semester")
            else f"Pays {money(yearly)} once" if basis == "one_off" else f"Pays about {money(yearly)}"
        )
        add(what, min(am["max_points"], yearly / 1000 * am["points_per_1000_a_year"]))
    elif (a.get("amount") or {}).get("basis") == "tuition_based":
        add("Covers tuition fees", am["covers_tuition"])
    else:
        add("Amount not published", 0)

    # Made for students like you (only when the check passed, so never on a guess)
    tg = rules["targeting"]
    if _passed(reasons, "Programme"):
        add("Only for your programme", tg["programme"])
    if _passed(reasons, "Course cluster"):
        add("For your course cluster", tg["course_cluster"])
    if _passed(reasons, "Year of study"):
        add("For your year of study", tg["year_of_study"])
    if a.get("institution") != "ANY" and a.get("institution") == p.university:
        add(f"Only for {p.university} students, so fewer applicants", tg["own_university"])
    if any(r.startswith("✓ ") and "income at most" in r for r in reasons):
        add("Income-tested, and you're under the limit", tg["income_test_passed"])
    if need_points and tier and tier.get("tier"):
        add(f"Need-based, and you're in MOE bursary Tier {tier['tier']}", need_points)
    if a["id"] in rules["government_bursary"]["ids"]:
        add("Government bursary for your income tier", rules["government_bursary"]["points"])
    if a["id"] in rules["baseline_subsidy"]["ids"]:
        add("Baseline subsidy most students already get", rules["baseline_subsidy"]["points"])
    if any(m.startswith("Only for the Work-Study Degree pathway") for m in missing):
        add("Only for one study pathway", rules["special_case"]["pathway_only"])
    if any(m.startswith("Emergency fund for a sudden financial crisis") for m in missing):
        add("Emergency fund, for a sudden crisis", rules["special_case"]["emergency_fund"])
    if any(m.startswith("For an overseas programme") for m in missing):
        add("Only for an overseas programme", rules["special_case"]["overseas_programme"])

    # Costs and timing
    if a.get("bond_years"):
        add(f"{a['bond_years']}-year bond", rules["bond_per_year"] * a["bond_years"])
    dl = a.get("application_deadline")
    if dl:
        if dl >= config.TODAY:
            add(f"Applications open until {dl}", rules["deadline"]["open"])
        else:
            add("Last published window has closed", rules["deadline"]["closed"])

    # Uncertainty
    if a.get("merit_requirements"):
        add("Selected on merit, so competitive", rules["merit_competitive"])
        # A strong GPA makes a merit award more worth the effort. Ranking only, never eligibility.
        if p.gpa is not None:
            g = p.gpa / gpa_scale(p)
            mg = rules["merit_gpa"]
            if g >= mg["strong_min"]:
                add("Strong GPA for merit awards", mg["strong"])
            elif g >= mg["good_min"]:
                add("Above-average GPA for merit awards", mg["good"])
    if status == "needs_info" and missing:
        tc = rules["to_confirm"]
        n = len(missing)
        add(f"{n} thing{'s' if n != 1 else ''} to confirm", max(tc["max_penalty"], tc["per_item"] * n))
    if a.get("review_status") == "needs_review":
        add("Not yet checked by our team", rules["not_reviewed"])

    s = float(rules["status_base"].get(status, 0))
    for x in f:  # added one by one, in the same order as the TS side, so the floats agree
        s += x.points
    return _round1(s), f
