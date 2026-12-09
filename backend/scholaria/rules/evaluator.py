"""The generic eligibility evaluator (port of frontend/lib/mockMatch.ts, same semantics).

Three-valued logic: every check is True (meets), False (doesn't) or None (unknown).
Any False -> does_not_meet. Otherwise any None -> needs_info. Only all-True -> likely_meets.
Unknown is never likely_meets. Skipping an optional question hides the awards that depend on it.

How it is generic:
- Each award is compiled into a list of checks. Flat record fields (citizenship, programmes,
  gender, ...) become `in` criteria through the declarative FLAT_CRITERIA table below; the
  award's `eligibility` rule tree is evaluated as-is.
- Every comparison goes through one function per shape (`check_in` for list criteria,
  `eval_condition` for rule-tree conditions) using the field registry in fields.py.
So a new hard rule on an existing field is a data change, and a new flat field is one table row.

The LLM never runs here: eligibility is decided by code only.
"""
from __future__ import annotations

import math
import re
from datetime import date, timedelta
from dataclasses import dataclass, field
from typing import Any, Literal, Optional

from .. import config
from ..models import MatchResult, MatchStatus, StudentProfile
from .fields import FIELDS, OPTIONAL_FIELDS, Tri, match_citizenship, nationality_skipped, spec
from .moe import need_based, need_bonus, student_tier, unpublished_income_limit, with_tier_amount
from .ranking import merge_rules, rank_factors, yearly_amount

CONFIDENCE_GATE = 0.6
Award = dict[str, Any]


# ---------- formatting helpers (match the TS strings) ----------
def js_str(v: Any) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def money(n: float) -> str:
    return f"S${n:,.0f}"


OPS = {"<": "below", "<=": "at most", ">": "above", ">=": "at least", "==": "is", "in": "is"}


def describe(c: dict[str, Any]) -> str:
    label = spec(c["field"]).label
    value = c["value"]
    if isinstance(value, bool):
        return f"{label}: {'required' if value else 'not required'}"
    if isinstance(value, list):
        v = " or ".join(js_str(x) for x in value)
    elif c["field"].endswith("_sgd") and isinstance(value, (int, float)):
        v = money(value)
    else:
        v = js_str(value)
    return f"{label} {OPS[c['op']]} {v}"


def compute_pci(p: StudentProfile) -> Optional[float]:
    income, size = p.monthly_household_income_sgd, p.household_size
    if income is None or size is None or size <= 0 or income < 0:
        return None
    return _round(income / size, 2)


def _round(x: float, digits: int) -> float:
    """Math.round semantics (half up), not Python's banker's rounding."""
    f = 10**digits
    return math.floor(x * f + 0.5) / f


# ---------- application windows ----------
STALE_AFTER_DAYS = 365  # a window that closed over a year ago, with no newer one published, is treated as over


def stale_window(a: Award, today: str) -> bool:
    """The last published window closed more than a year ago (e.g. "EA University Bursary 2025")."""
    dl = a.get("application_deadline")
    return bool(dl) and dl < (date.fromisoformat(today) - timedelta(days=STALE_AFTER_DAYS)).isoformat()


def closed_for_intake(a: Award, today: str) -> bool:
    """A Year-1-only award (applied for at admission) whose window has closed: ranked last."""
    dl = a.get("application_deadline")
    return bool(dl) and dl < today and a.get("study_year") == [1]


# ---------- special cases a profile can't settle ----------
# Read from the award's name, warnings and evidence quotes. Same patterns in frontend/lib/mockMatch.ts.
PATHWAY_RX = re.compile(r"work-study (degree|pathway)", re.I)
EMERGENCY_RX = re.compile(
    r"emergenc|unforeseen|sudden (financial|hardship|difficult)|relief (fund|grant)|\bcrisis\b|hardship grant", re.I
)
OVERSEAS_NAME_RX = re.compile(r"\b(exchange|overseas|immersion|internship|global mobility|study mission|study trip)\b", re.I)
OVERSEAS_MISSING = "For an overseas programme (exchange, internship or immersion): apply once you have a place on one"
PATHWAY_MISSING = "Only for the Work-Study Degree pathway: check that your programme is on it"
EMERGENCY_MISSING = "Emergency fund for a sudden financial crisis (such as a parent losing their job): apply if that happens"


def _award_texts(a: Award) -> list[str]:
    return [a.get("name") or "", *(a.get("warnings") or []), *(a.get("evidence_by_field") or {}).values()]


def pathway_only(a: Award) -> bool:
    return any(PATHWAY_RX.search(t) for t in _award_texts(a))


def emergency_fund(a: Award) -> bool:
    return any(EMERGENCY_RX.search(t) for t in _award_texts(a))


def overseas_programme(a: Award) -> bool:
    """Funds an exchange, overseas internship or immersion trip: only useful once the student has a place."""
    return bool(OVERSEAS_NAME_RX.search(a.get("name") or "")) or any(
        "for an overseas programme" in w.lower() for w in a.get("warnings") or []
    )


# ---------- trace ----------
@dataclass
class Trace:
    reasons: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)


def low_confidence(a: Award, key: str) -> bool:
    c = (a.get("confidence_by_field") or {}).get(key)
    return c is not None and c < CONFIDENCE_GATE


# ---------- rule tree ----------
def eval_condition(c: dict[str, Any], p: StudentProfile, pci: Optional[float], t: Trace) -> Tri:
    f, op, value = c["field"], c["op"], c["value"]
    s = spec(f)
    actual = s.get(p, pci)
    if actual is None:
        if f in OPTIONAL_FIELDS:
            t.skipped.append(f)
        else:
            t.missing.append(f"{describe(c)} (we don't know yours)")
        return None
    if op == "in" and s.matcher is not None:
        vals = [js_str(x) for x in (value if isinstance(value, list) else [value])]
        tri = s.matcher(vals, actual, p)
        if tri is None:
            if f == "citizenship" and nationality_skipped(vals, p):
                t.skipped.append("nationality")
            else:
                t.missing.append(f"{describe(c)} (can't tell from your answers)")
            return None
        ok = tri
    elif op == "in":
        vals = [js_str(x) for x in (value if isinstance(value, list) else [value])]
        ok = "ANY" in vals or js_str(actual).lower() in [x.lower() for x in vals]
    elif _is_num(value) and _is_num(actual):
        ok = {
            "<": actual < value, "<=": actual <= value, ">": actual > value, ">=": actual >= value,
        }.get(op, actual == value)
    else:
        ok = js_str(actual).lower() == js_str(value).lower()
    t.reasons.append(f"{'✓' if ok else '✗'} {describe(c)}")
    return ok


def _is_num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def eval_node(n: dict[str, Any], p: StudentProfile, pci: Optional[float], t: Trace) -> Tri:
    if "field" in n:
        return eval_condition(n, p, pci, t)
    all_ = n.get("all")
    mark = len(t.skipped)
    kids = [eval_node(k, p, pci, t) for k in (all_ if all_ is not None else (n.get("any") or []))]
    if all_ is not None:
        if False in kids:
            return False
        return None if None in kids else True
    if True in kids:
        del t.skipped[mark:]  # another branch already qualifies: the skipped answer didn't matter
        return True
    return None if None in kids else False


# ---------- flat list criteria ----------
def check_in(
    label: str,
    record_values: Optional[list[str]],
    mine: Optional[str],
    t: Trace,
    *,
    null_is_unknown: bool,
    unsure: bool = False,
    short: bool = False,
    optional: Optional[str] = None,
) -> Tri:
    def shown(vals: list[str]) -> str:
        return f"{len(vals)} named {label.lower()}s" if short and len(vals) > 2 else ", ".join(vals)

    if record_values is None or unsure:
        if null_is_unknown:
            t.missing.append(f"{label} rules aren't clear on the source page")
            return None
        return True  # not stated: not used against you, shown as a caveat on the detail page
    if "ANY" in record_values:
        return True
    if mine is None:
        if optional:
            t.skipped.append(optional)
            return None
        t.missing.append(
            f"{label}: only some are eligible (you didn't pick yours)"
            if short
            else f"{label}: open to {shown(record_values)} (you didn't say)"
        )
        return None
    ok = mine.lower() in [v.lower() for v in record_values]
    if short:
        t.reasons.append(f"✓ {label}: yours is eligible" if ok else f"✗ {label}: yours isn't one of the {shown(record_values)}")
    else:
        t.reasons.append(f"{'✓' if ok else '✗'} {label}: {shown(record_values)}")
    return ok


@dataclass(frozen=True)
class FlatCriterion:
    """One row = one flat award field checked against one profile field."""

    record_key: str  # key in the award record
    field: str  # key in the field registry / profile
    label: str
    applies: Literal["always", "if_set", "if_nonempty"]  # when the award field is checked at all
    null_is_unknown: bool  # award data missing -> needs info (True) or not used against you (False)
    confidence_key: Optional[str] = None
    short: bool = False
    as_list: bool = False  # the record value is a scalar; wrap it in a list (enrolment_status)
    skip_value: Optional[str] = None  # a record value meaning "no restriction" (enrolment "ANY")


# Order matters only for the order of reasons shown to the student.
FLAT_CRITERIA: list[FlatCriterion] = [
    FlatCriterion("programmes", "programme", "Programme", "always", True, "programmes", short=True),
    FlatCriterion("enrolment_status", "enrolment_status", "Enrolment", "if_set", False, as_list=True, skip_value="ANY"),
    FlatCriterion("race", "race", "Community bursary for", "if_nonempty", False),
]


def _flat(a: Award, crit: FlatCriterion, p: StudentProfile, pci: Optional[float], t: Trace) -> Optional[Tri]:
    """Returns the check result, or the sentinel ... (Ellipsis) when the criterion doesn't apply."""
    raw = a.get(crit.record_key)
    if crit.applies == "if_set" and (not raw or raw == crit.skip_value):
        return ...  # type: ignore[return-value]
    if crit.applies == "if_nonempty" and not raw:
        return ...  # type: ignore[return-value]
    values = [raw] if (crit.as_list and raw is not None) else raw
    mine = FIELDS[crit.field].get(p, pci)
    return check_in(
        crit.label,
        values,
        None if mine is None else js_str(mine),
        t,
        null_is_unknown=crit.null_is_unknown,
        unsure=bool(crit.confidence_key and low_confidence(a, crit.confidence_key)),
        short=crit.short,
        optional=crit.field if crit.field in OPTIONAL_FIELDS else None,
    )


# ---------- course clusters (data/programme_clusters.json, shared with the frontend) ----------
def cluster_key(label: str) -> str:
    l = label.lower().replace("&", " and ").replace(",", " ")
    l = re.sub(r"\bcluster\b", " ", l)
    return re.sub(r"\s+", " ", l).strip()


def normalise_cluster(label: str, table: Optional[dict]) -> str:
    if label.strip().upper() == "ANY":
        return "ANY"
    return ((table or {}).get("cluster_aliases") or {}).get(cluster_key(label)) or label.strip()


def clusters_for_programme(university: Optional[str], programme: Optional[str], table: Optional[dict]) -> Optional[list[str]]:
    rules = university and ((table or {}).get("universities") or {}).get(university)
    if not rules or not programme:
        return None
    l = programme.lower()
    if l.startswith("master"):
        return None
    for r in rules:
        if any(k in l for k in r["keywords"]):
            return r["clusters"]
    return None


def expand_programmes(programmes: Optional[list[str]], university: Optional[str], table: Optional[dict]) -> Optional[list[str]]:
    """An award's programme names in the form's spelling (data/programmes.json), for the student's university.
    Names without an alias stay as they are. Same as expandProgrammes in frontend/lib/mockMatch.ts."""
    if programmes is None:
        return None
    aliases = (university and ((table or {}).get("programme_aliases") or {}).get(university)) or {}
    out: list[str] = []
    for v in programmes:
        for c in aliases.get(v.lower(), [v]):
            if c not in out:
                out.append(c)
    return out


def cluster_only(a: Award) -> bool:
    """Open to any programme in its clusters: programmes not named, clusters named, and no
    warning says "selected" programmes (those stay needs info even in the right cluster)."""
    if a.get("programmes") is not None or not a.get("course_clusters"):
        return False
    return not any(re.search(r"\bselected\b", w, re.I) and re.search("programme", w, re.I) for w in a.get("warnings") or [])


def _year_and_cluster(a: Award, p: StudentProfile, t: Trace, checks: list[Tri], table: Optional[dict]) -> None:
    years = a.get("study_year")
    if years is not None:
        if p.study_year is None:
            t.missing.append(f"Year of study: open to year {', '.join(map(str, years))}")
            checks.append(None)
        else:
            ok = p.study_year in years
            t.reasons.append(f"{'✓' if ok else '✗'} Year of study: {', '.join(map(str, years))}")
            checks.append(ok)
    if a.get("course_clusters") and not low_confidence(a, "course_clusters"):
        allowed = [normalise_cluster(c, table) for c in a["course_clusters"]]
        if "ANY" in allowed:
            return
        if p.course_cluster:
            mine, derived = [normalise_cluster(p.course_cluster, table)], False
        else:
            mine, derived = clusters_for_programme(p.university, p.programme, table), True
        if not mine:
            t.skipped.append("course_cluster")  # no cluster picked and none can be worked out from the programme
            checks.append(None)
            return
        hits = sum(1 for c in mine if any(cluster_key(x) == cluster_key(c) for x in allowed))
        ok: Tri = True if hits == len(mine) else False if hits == 0 else None
        yours = " / ".join(mine) + (" (from your programme)" if derived else "")
        if ok is None:
            t.missing.append(f"Course cluster: for {', '.join(allowed)}; your programme is listed under {yours}")
        else:
            t.reasons.append(f"{'✓' if ok else '✗'} Course cluster: for {', '.join(allowed)}; yours is {yours}")
        checks.append(ok)


# ---------- one award ----------
@dataclass
class Evaluation:
    result: MatchResult
    hidden_by: list[str]  # non-empty = left out because the student skipped these optional questions


def evaluate(
    a: Award,
    p: StudentProfile,
    pci: Optional[float],
    table: Optional[dict] = None,
    moe: Optional[dict] = None,
    tier: Optional[dict] = None,
    rules: Optional[dict] = None,
) -> Evaluation:
    t = Trace()
    checks: list[Tri] = []

    # 0. A window that closed over a year ago with no newer one published: the award is over.
    if stale_window(a, config.TODAY):
        t.reasons.append(f"✗ Applications closed on {a['application_deadline']} and no newer round is published")
        checks.append(False)

    # 1. University
    inst, insts = a["institution"], a.get("institutions")
    if inst == "ANY":
        if insts is not None and p.university:
            checks.append(p.university in insts)
        elif insts is not None:
            t.missing.append("Which university you're at")
            checks.append(None)
        else:
            checks.append(True)
    elif not p.university:
        t.missing.append("Which university you're at")
        checks.append(None)
    else:
        ok = inst == p.university
        if not ok:
            t.reasons.append(f"✗ Only for {inst} students")
        checks.append(ok)

    # 2. Citizenship and nationality: critical, so "not stated" means needs info.
    cit = a.get("citizenship")
    if cit is None or low_confidence(a, "citizenship"):
        t.missing.append("Citizenship rules aren't clear on the source page")
        checks.append(None)
    elif any(c.upper() == "ANY" for c in cit):
        # Open to everyone: passes whether or not the student said.
        t.reasons.append("✓ Open to any citizenship")
        checks.append(True)
    elif p.citizenship is None:
        t.missing.append(f"Citizenship: open to {', '.join(cit)} (you didn't say)")
        checks.append(None)
    else:
        tri = match_citizenship(cit, p)
        if tri is None:
            if nationality_skipped(cit, p):
                t.skipped.append("nationality")
            else:
                t.missing.append(f"Citizenship: open to {', '.join(cit)} (can't tell if that includes you)")
        else:
            t.reasons.append(f"{'✓' if tri else '✗'} Citizenship: {', '.join(cit)}")
        checks.append(tri)

    # 2b. Gender: only some awards restrict it (e.g. female-only).
    if a.get("gender"):
        who = " or ".join(a["gender"])
        if p.gender is None:
            t.skipped.append("gender")
            checks.append(None)
        else:
            ok = p.gender in a["gender"]
            t.reasons.append(f"{'✓' if ok else '✗'} Only for {who} students")
            checks.append(ok)

    # 3. Programme (null = needs info), then year, cluster, enrolment, race.
    #    Year sits between programme and cluster to keep the TS reason order.
    #    A cluster-only award ("any Engineering programme") skips the programme check; the cluster decides.
    for crit in FLAT_CRITERIA:
        if crit.record_key == "programmes" and cluster_only(a):
            r = ...
        elif crit.record_key == "programmes":
            r = _flat({**a, "programmes": expand_programmes(a.get("programmes"), p.university, table)}, crit, p, pci, t)
        else:
            r = _flat(a, crit, p, pci, t)
        if r is not ...:
            checks.append(r)
        if crit.record_key == "programmes":
            _year_and_cluster(a, p, t, checks, table)

    # 5. Rule tree (income, first degree, housing, GPA, ...)
    if a.get("eligibility"):
        if low_confidence(a, "eligibility"):
            t.missing.append("Income or other rules on the source page are unclear")
            checks.append(None)
        else:
            checks.append(eval_node(a["eligibility"], p, pci, t))

    # 5b. Income limit not published. A need-based award uses the MOE bursary tiers as a guide, and any
    #     bursary without an income rule stays needs info: we can't call it likely without the limit.
    is_need = need_based(a, moe)
    if is_need:
        if tier is None:
            t.missing.append("Need-based: household income and size (to place you in an MOE bursary tier)")
        elif not tier["eligible"]:
            t.missing.append(
                "Need-based: your household income is above the MOE bursary tiers, so you're unlikely to qualify (based on MOE tiers)"
            )
        else:
            t.missing.append(
                f"Need-based, income limit not published: you're in MOE bursary Tier {tier['tier']}, so you may qualify (based on MOE tiers)"
            )
        checks.append(None)
    elif unpublished_income_limit(a):
        t.missing.append("Income limit not published on the official page")
        checks.append(None)

    # 5c. Restrictions the form can't check: a study pathway (Work-Study Degree), or an emergency fund
    #     meant for a sudden crisis. Never "likely" for an ordinary profile; ranked low (ranking.py).
    if pathway_only(a):
        t.missing.append(PATHWAY_MISSING)
        checks.append(None)
    if emergency_fund(a):
        t.missing.append(EMERGENCY_MISSING)
        checks.append(None)
    if overseas_programme(a):
        t.missing.append(OVERSEAS_MISSING)
        checks.append(None)

    # 6. Subjective merit: decided by the provider. The AI step judges how well the student
    #    seems to fit, but that only affects ranking and explanation, never this status.
    if a.get("merit_requirements"):
        t.missing.append(f"Merit-based ({', '.join(a['merit_requirements'])}), assessed by the provider")
        checks.append(None)

    status: MatchStatus = "does_not_meet" if False in checks else "needs_info" if None in checks else "likely_meets"
    hidden_by = list(dict.fromkeys(t.skipped)) if status == "needs_info" else []
    pts, factors = rank_factors(
        a, p, status, t.reasons, t.missing, need_bonus(tier, moe) if is_need else 0.0, tier, rules or merge_rules(None)
    )
    return Evaluation(
        MatchResult(
            award_id=a["id"],
            status=status,
            score=pts if status != "does_not_meet" else 0.0,
            reasons=t.reasons,
            missing=t.missing,
            rank_factors=factors if status != "does_not_meet" else [],
        ),
        hidden_by,
    )


# ---------- ranking (rules in data/ranking_rules.json, see ranking.py; no LLM) ----------
TIER = {"likely_meets": 0, "needs_info": 1, "does_not_meet": 2}


def rank(results: list[MatchResult], awards: dict[str, Award], last_ids: tuple[str, ...] | list[str] = ()) -> list[MatchResult]:
    """Every likely_meets before every needs_info, then points, then yearly amount, then name.
    Go after everything else: Year-1-only awards whose window has closed (the student can't apply now)
    and `last_ids` (baseline subsidies such as MOE Tuition Grant, which almost every student already gets)."""

    def key(r: MatchResult):
        a = awards[r.award_id]
        return (closed_for_intake(a, config.TODAY) or a["id"] in last_ids, TIER[r.status], -r.score, -(yearly_amount(a) or 0), a["name"], r.award_id)

    return sorted(results, key=key)


def match(
    profile: StudentProfile,
    awards: list[Award] | tuple[Award, ...],
    programme_clusters: Optional[dict] = None,
    moe_tiers: Optional[dict] = None,
    ranking_rules: Optional[dict] = None,
) -> dict[str, Any]:
    """Deterministic match. Returns the MatchResponse fields (minus `ai`).
    `programme_clusters` = data/programme_clusters.json; without it clusters can't be derived from the programme.
    `moe_tiers` = data/moe_bursary_tiers.json; without it need-based awards aren't checked against income."""
    pci = compute_pci(profile)
    tier = student_tier(profile, pci, moe_tiers)
    rules = merge_rules(ranking_rules)
    awards = [with_tier_amount(a, profile, tier, moe_tiers) for a in awards]  # HECB/HEB: the tier's amount
    evals = [evaluate(a, profile, pci, programme_clusters, moe_tiers, tier, rules) for a in awards]
    hidden = [e for e in evals if e.hidden_by]
    shown = [e.result for e in evals if not e.hidden_by]

    def count(s: str) -> int:
        return sum(1 for r in shown if r.status == s)

    hidden_by_field: dict[str, int] = {}
    for e in hidden:
        for f in e.hidden_by:
            hidden_by_field[f] = hidden_by_field.get(f, 0) + 1
    by_id = {a["id"]: a for a in awards}
    results = rank([r for r in shown if r.status != "does_not_meet"], by_id, rules["baseline_subsidy"]["ids"])
    return {
        "pci_monthly_sgd": pci,
        "moe_tier": tier,
        "results": results,
        "counts": {
            "checked": len(evals),
            "likely_meets": count("likely_meets"),
            "needs_info": count("needs_info"),
            "does_not_meet": count("does_not_meet"),
            "hidden": len(hidden),
            "hidden_by_field": hidden_by_field,
        },
        "awards": {r.award_id: by_id[r.award_id] for r in results},
        "engine": "backend",
    }
