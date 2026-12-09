"""Field registry: the one place that says how a profile answer is read and compared.

A criterion in an award's data names a field; the evaluator looks the field up here.
Adding a new hard criterion on an existing field is a data change only (a rule-tree
condition such as {"field": "gpa", "op": ">=", "value": 3.5}). A brand-new profile
field needs one FieldSpec row here, plus the form question.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Literal, Optional

from ..models import StudentProfile

Tri = Optional[bool]  # True = meets, False = doesn't, None = can't tell

ASEAN = ["Brunei", "Cambodia", "Indonesia", "Laos", "Malaysia", "Myanmar", "Philippines", "Thailand", "Timor-Leste", "Vietnam"]
OTHER_ASIAN = ["Bangladesh", "China", "India", "Sri Lanka"]
ASIAN = [*ASEAN, *OTHER_ASIAN, "Other Asian country"]

# Optional form questions: if skipped, awards that depend on them are hidden, not "needs info".
OPTIONAL_FIELDS = ("gender", "nationality", "race", "first_degree", "housing_type", "course_cluster", "gpa")


# ---------- citizenship / nationality (port of parseCitizenship in mockMatch.ts) ----------
@dataclass(frozen=True)
class CitizenRule:
    kind: Literal["any", "sc", "pr", "intl_any", "nationality", "asean", "asia", "unknown"]
    conditional: bool = False
    countries: tuple[str, ...] = ()
    fuzzy: bool = False


DEMONYMS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"malaysian?"), "Malaysia"),
    (re.compile(r"indonesian?"), "Indonesia"),
    (re.compile(r"sri lanka(n)?"), "Sri Lanka"),
    (re.compile(r"chinese|\bchina\b"), "China"),
    (re.compile(r"\bindian?\b"), "India"),
    (re.compile(r"bangladesh(i)?"), "Bangladesh"),
    (re.compile(r"brunei(an)?"), "Brunei"),
    (re.compile(r"cambodian?"), "Cambodia"),
    (re.compile(r"\blao(s|tian)?\b"), "Laos"),
    (re.compile(r"myanmar|burmese"), "Myanmar"),
    (re.compile(r"philippines|filipino"), "Philippines"),
    (re.compile(r"thai(land)?"), "Thailand"),
    (re.compile(r"vietnam(ese)?"), "Vietnam"),
    (re.compile(r"timor"), "Timor-Leste"),
]


def parse_citizenship(label: str) -> CitizenRule:
    l = label.lower().strip()
    if l == "any":
        return CitizenRule("any")
    if "permanent resident" in l or l in ("pr", "singapore pr"):
        return CitizenRule("pr", conditional="(" in l)
    if l in ("singapore citizen", "singaporean", "citizen", "singapore citizens"):
        return CitizenRule("sc")
    foreign = bool(re.search(r"international|citizen|national|foreign", l)) or l in ("malaysian", "asean")
    if not foreign:
        return CitizenRule("unknown")  # e.g. "Indian" alone is probably a race, not a nationality
    if "asean" in l:
        return CitizenRule("asean")
    if re.search(r"\basian?\b", l):
        return CitizenRule("asia")
    countries = tuple(c for rx, c in DEMONYMS if rx.search(l))
    if countries:
        return CitizenRule("nationality", countries=countries, fuzzy="ethnicity" in l)
    if l in ("international student", "international students", "foreigner", "international"):
        return CitizenRule("intl_any")
    return CitizenRule("unknown")


def _match_citizen_rule(r: CitizenRule, p: StudentProfile) -> Tri:
    c, n = p.citizenship, p.nationality
    if r.kind == "any":
        return True
    if r.kind == "sc":
        return c == "Singapore Citizen"
    if r.kind == "pr":
        return (None if r.conditional else True) if c == "Singapore Permanent Resident" else False
    if r.kind == "intl_any":
        return c == "International Student"
    if r.kind == "unknown":
        return None
    if c != "International Student":
        return False
    if n is None:
        return None
    if r.kind == "asean":
        return n in ASEAN
    if r.kind == "asia":
        return n in ASIAN
    if n in r.countries:
        return True
    return None if r.fuzzy else False


def match_citizenship(labels: list[str], p: StudentProfile) -> Tri:
    """OR over the award's labels, three-valued."""
    tri = [_match_citizen_rule(parse_citizenship(l), p) for l in labels]
    if True in tri:
        return True
    return None if None in tri else False


def nationality_skipped(labels: list[str], p: StudentProfile) -> bool:
    """An international student who skipped nationality, on an award whose labels we can all read."""
    return (
        p.citizenship == "International Student"
        and not p.nationality
        and all(parse_citizenship(l).kind != "unknown" for l in labels)
    )


# ---------- housing ----------
def _housing_types(label: str) -> Optional[list[str]]:
    l = label.lower()
    if "private" in l:
        return ["private"]
    if "hdb" not in l:
        return None
    out = [f"hdb-{d}" for d in re.findall(r"\d", l)]
    if "executive" in l:
        out.append("hdb-exec")
    return out or None


def match_housing(allowed: list[str], mine: str) -> Tri:
    if any(a.upper() == "ANY" for a in allowed):
        return True
    ok: set[str] = set()
    for a in allowed:
        t = _housing_types(a)
        if not t:
            return None
        ok.update(t)
    m = _housing_types(mine)
    if not m:
        return None
    hits = sum(1 for x in m if x in ok)
    return True if hits == len(m) else False if hits == 0 else None


# ---------- the registry ----------
Matcher = Callable[[list[str], Any, StudentProfile], Tri]


NETT_FACTOR = 0.8  # nett income ~= gross minus about 20% employee CPF


def nett_pci(pci: Optional[float]) -> Optional[float]:
    """Math.round(pci * 0.8 * 100) / 100, like the TS side."""
    if pci is None:
        return None
    return math.floor(pci * NETT_FACTOR * 100 + 0.5) / 100


@dataclass(frozen=True)
class FieldSpec:
    label: str
    get: Callable[[StudentProfile, Optional[float]], Any]  # (profile, pci) -> value or None
    optional: bool = False  # skipped -> hide dependent awards
    matcher: Optional[Matcher] = None  # custom "in" matcher (citizenship, housing)


FIELDS: dict[str, FieldSpec] = {
    "pci_monthly_sgd": FieldSpec("Per capita household income", lambda p, pci: pci),
    # Some community bursaries (SINDA) cap income after employee CPF. We don't ask for it, so it is
    # estimated as 80% of gross (NETT_FACTOR); same in frontend/lib/mockMatch.ts.
    "nett_pci_monthly_sgd": FieldSpec("Nett per capita household income", lambda p, pci: nett_pci(pci)),
    "ghi_monthly_sgd": FieldSpec("Gross household income", lambda p, pci: p.monthly_household_income_sgd),
    "citizenship": FieldSpec(
        "Citizenship", lambda p, pci: p.citizenship, matcher=lambda vals, actual, p: match_citizenship(vals, p)
    ),
    "programme": FieldSpec("Programme", lambda p, pci: p.programme),
    "course_cluster": FieldSpec("Course cluster", lambda p, pci: p.course_cluster, optional=True),
    "study_year": FieldSpec("Year of study", lambda p, pci: p.study_year),
    "enrolment_status": FieldSpec("Enrolment", lambda p, pci: p.enrolment_status),
    "race": FieldSpec("Race", lambda p, pci: p.race, optional=True),
    "gender": FieldSpec("Gender", lambda p, pci: p.gender, optional=True),
    "first_degree": FieldSpec("First degree", lambda p, pci: p.first_degree, optional=True),
    "holds_award": FieldSpec("Other awards you already hold", lambda p, pci: None),  # not on the form
    "gpa": FieldSpec("GPA", lambda p, pci: p.gpa, optional=True),
    "housing_type": FieldSpec(
        "Housing type", lambda p, pci: p.housing_type, optional=True,
        matcher=lambda vals, actual, p: match_housing(vals, str(actual)),
    ),
}


def spec(field: str) -> FieldSpec:
    return FIELDS.get(field) or FieldSpec(field, lambda p, pci: None)
