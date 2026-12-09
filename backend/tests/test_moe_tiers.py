"""MOE AY2026 government bursary tiers (data/moe_bursary_tiers.json)."""
from scholaria.data import moe_tiers, programme_clusters
from scholaria.rules.evaluator import compute_pci, match
from scholaria.rules.moe import need_based, student_tier
from tests.test_evaluator import award, student

MOE = moe_tiers()
NEED = award(id="need", warnings=["need-based ('financially disadvantaged') but no income cap is stated on the page"])


def tier_of(income, size):
    p = student(monthly_household_income_sgd=income, household_size=size)
    t = student_tier(p, compute_pci(p), MOE)
    return None if t is None else (t["tier"], t["basis"])


def status(a, p):
    res = match(p, [a], programme_clusters(), MOE)
    return res["results"][0] if res["results"] else None


def test_tier_boundaries_pci_or_ghi():
    assert tier_of(4000, 4) == (1, "pci")  # PCI exactly 1,000
    assert tier_of(4004, 4) == (2, "pci")  # PCI 1,001
    assert tier_of(6300, 4) == (3, "pci")  # Mowli's test profile: PCI 1,575
    assert tier_of(3900, 1) == (1, "ghi")  # small household: PCI 3,900 but GHI <= 4,000
    assert tier_of(12000, 2) == (4, "ghi")  # PCI 6,000 but GHI 12,000
    assert tier_of(12004, 4) == (None, None)  # PCI 3,001 and GHI 12,004: above every tier
    assert tier_of(13000, 4) == (None, None)  # above every tier
    assert tier_of(None, 4) is None


def test_need_based_detection():
    assert need_based(NEED, MOE)
    assert not need_based(award(warnings=["financial need is a preference, not a requirement"]), MOE)
    capped = award(warnings=NEED["warnings"], eligibility={"field": "pci_monthly_sgd", "op": "<=", "value": 500})
    assert not need_based(capped, MOE)  # explicit cap: the rule tree decides


def test_need_based_award_uses_tiers():
    # No published income limit: never "likely", but the tier says whether it's worth a look (9 Dec blind test).
    r = status(NEED, student(monthly_household_income_sgd=6300, household_size=4))
    assert r.status == "needs_info"
    assert "Need-based, income limit not published: you're in MOE bursary Tier 3, so you may qualify (based on MOE tiers)" in r.missing
    r = status(NEED, student(monthly_household_income_sgd=20000, household_size=4))
    assert r.status == "needs_info" and any("above the MOE bursary tiers" in m for m in r.missing)
    r = status(NEED, student(monthly_household_income_sgd=None))
    assert r.status == "needs_info"


def test_explicit_cap_wins():
    capped = award(warnings=NEED["warnings"], eligibility={"field": "pci_monthly_sgd", "op": "<=", "value": 500})
    assert status(capped, student(monthly_household_income_sgd=3600, household_size=4)) is None  # PCI 900 > 500


def test_lower_tier_ranks_higher_within_need_based():
    a = award(id="need-a", warnings=NEED["warnings"])
    t1 = status(a, student(monthly_household_income_sgd=2000, household_size=4)).score
    t3 = status(a, student(monthly_household_income_sgd=6300, household_size=4)).score
    plain = status(award(type="bursary"), student(monthly_household_income_sgd=2000, household_size=4)).score
    assert t1 > t3 > plain
