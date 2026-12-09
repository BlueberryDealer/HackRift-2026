"""MOE government bursary tiers (data/moe_bursary_tiers.json, shared with the frontend).

- The student's tier: GHI or PCI within a tier's range; the best tier applies.
- Need-based awards that state no income number: inside a tier the need check passes
  ("based on MOE tiers"); above every tier, or with income unknown, it is unknown (needs info, never likely).
- Awards with an explicit cap in their rule tree keep using that cap.
- Government bursaries (HECB, HEB): Singapore Citizens only. Their amount depends on the tier and
  study mode, so it is filled in from `government_bursaries` once the student's tier is known.
"""
from __future__ import annotations

import re
from typing import Any, Optional

from ..models import StudentProfile


def student_tier(p: StudentProfile, pci: Optional[float], table: Optional[dict]) -> Optional[dict[str, Any]]:
    """None = can't tell (no income, or GHI above tier 4 with household size unknown)."""
    if not table:
        return None
    ghi = p.monthly_household_income_sgd
    if ghi is not None and ghi < 0:
        ghi = None

    def first(value: Optional[float], key: str) -> Optional[int]:
        if value is None:
            return None
        return next((t["tier"] for t in table["tiers"] if value <= t[key]), None)

    by_pci, by_ghi = first(pci, "pci_max"), first(ghi, "ghi_max")
    known = [(t, b) for t, b in ((by_pci, "pci"), (by_ghi, "ghi")) if t is not None]
    if known:
        tier, basis = min(known, key=lambda x: x[0])  # PCI wins a tie (listed first)
    elif pci is not None:
        tier, basis = None, None  # above every tier on both measures
    else:
        return None
    return {
        "tier": tier,
        "basis": basis,
        "eligible": tier is not None,
        # HECB/HEB are for Singapore Citizens only: the page doesn't show a PR or international
        # student a "MOE bursary tier" (the band is still used for need-based donor awards).
        "government_bursaries": None if p.citizenship is None else p.citizenship == "Singapore Citizen",
        "pci_monthly_sgd": pci,
        "ghi_monthly_sgd": ghi,
        "academic_year": table.get("academic_year"),
        "source_url": table.get("source_url"),
    }


INCOME_FIELDS = ("pci_monthly_sgd", "nett_pci_monthly_sgd", "ghi_monthly_sgd")


def has_income_rule(n: Any) -> bool:
    if not n:
        return False
    if "field" in n:
        return n["field"] in INCOME_FIELDS
    kids = n.get("all") if n.get("all") is not None else (n.get("any") or [])
    return any(has_income_rule(k) for k in kids)


def need_based(a: dict, table: Optional[dict]) -> bool:
    """Need-based with no stated income number (see need_based_text in the JSON)."""
    if not table or has_income_rule(a.get("eligibility")):
        return False
    rx = table["need_based_text"]
    texts = [*(a.get("warnings") or []), *(a.get("merit_requirements") or [])]
    return any(re.search(rx["match"], t, re.I) and not re.search(rx["soft"], t, re.I) for t in texts)


def need_bonus(tier: Optional[dict], table: Optional[dict]) -> float:
    if not tier or not tier["tier"] or not table:
        return 0.0
    return float(table["need_score_by_tier"][str(tier["tier"])])


def unpublished_income_limit(a: dict) -> bool:
    """A bursary whose page gives no income limit: we can't say "likely" (needs info instead)."""
    return a.get("type") == "bursary" and not has_income_rule(a.get("eligibility"))


def with_tier_amount(a: dict, p: StudentProfile, tier: Optional[dict], table: Optional[dict]) -> dict:
    """A government bursary with the dollar amount for the student's tier and study mode filled in
    (a copy); any other award unchanged. Same as withTierAmount in frontend/lib/mockMatch.ts."""
    gov = ((table or {}).get("government_bursaries") or {}).get("awards") or {}
    by_mode = gov.get(a["id"])
    if not by_mode or not tier or not tier.get("tier") or tier.get("government_bursaries") is not True:
        return a
    value = (by_mode.get(p.enrolment_status or "full-time") or {}).get(str(tier["tier"]))
    if value is None:
        return a
    note = f"{table.get('academic_year') or 'AY2026'} amount for MOE bursary Tier {tier['tier']} ({p.enrolment_status or 'full-time'})"
    return {**a, "amount": {**(a.get("amount") or {}), "value": float(value), "currency": "SGD", "basis": "per_year", "note": note}}
