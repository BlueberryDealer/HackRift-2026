"""Fixes from the 30-profile blind test (9 Dec 2026). Uses the real data files where the bug was in the data."""
from __future__ import annotations

from scholaria import config
from scholaria.ai import reranker
from scholaria.ai.guardrail import NoGuardrail
from scholaria.data import AwardRepository
from scholaria.models import LLMPick, MissedRule, RerankOutput, StudentProfile
from scholaria.rules.evaluator import closed_for_intake, match, stale_window
from tests.test_evaluator import award, student

REPO = AwardRepository()
HECB, HEB = "any-higher-education-community-bursary", "any-higher-education-bursary"


def run(p: StudentProfile, awards=None):
    r = REPO
    return match(p, awards if awards is not None else r.awards, r.programme_clusters, r.moe_tiers, r.ranking_rules)


def sc(**kw):
    base = dict(university="NUS", programme="Computer Science", study_year=1, citizenship="Singapore Citizen",
                enrolment_status="full-time", first_degree=True, housing_type="HDB 3 room", race="Chinese")
    base.update(kw)
    return StudentProfile(**base)


def status(res, award_id):
    return next((r.status for r in res["results"] if r.award_id == award_id), "does_not_meet")


def test_heb_has_a_lower_bound_hecb_below_it():
    low = run(sc(monthly_household_income_sgd=2400, household_size=5))  # NUS-1: PCI 480
    assert status(low, HECB) == "likely_meets" and status(low, HEB) == "does_not_meet"
    mid = run(sc(monthly_household_income_sgd=7000, household_size=4))  # NUS-2: PCI 1,750
    assert status(mid, HEB) == "likely_meets" and status(mid, HECB) == "does_not_meet"
    # PCI says HEB but GHI 4,500 says HECB Tier 2: the better tier wins
    small = run(sc(monthly_household_income_sgd=4500, household_size=3))
    assert status(small, HECB) == "likely_meets" and status(small, HEB) == "does_not_meet"
    # part-time students get HEB at every tier (HECB is full-time only)
    pt = run(sc(enrolment_status="part-time", monthly_household_income_sgd=3800, household_size=4))
    assert status(pt, HEB) == "likely_meets" and status(pt, HECB) == "does_not_meet"


def test_government_bursary_is_pinned_first_with_its_tier_amount():
    res = run(sc(monthly_household_income_sgd=2800, household_size=4))  # PCI 700, Tier 1
    bursaries = [r.award_id for r in res["results"] if res["awards"][r.award_id]["type"] != "scholarship"]
    assert bursaries[0] == HECB
    assert res["awards"][HECB]["amount"]["value"] == 6300
    t2 = run(sc(monthly_household_income_sgd=5200, household_size=4))  # PCI 1,300, Tier 2
    assert t2["awards"][HECB]["amount"]["value"] == 5100
    t4 = run(sc(monthly_household_income_sgd=9000, household_size=3))  # PCI 3,000 but GHI 9,000: Tier 3
    assert t4["awards"][HEB]["amount"]["value"] == 3250
    pt = run(sc(enrolment_status="part-time", monthly_household_income_sgd=6500, household_size=3))  # PCI 2,167: Tier 3
    assert pt["awards"][HEB]["amount"]["value"] == 1800
    # the shared record itself is untouched
    assert REPO.by_id[HECB]["amount"]["value"] is None


def test_no_duplicate_government_or_ttfs_records():
    ids = set(REPO.by_id)
    assert "ntu-government-bursaries-higher-education-community-bursary-higher-education-bursary" not in ids
    assert "sutd-government-bursaries" not in ids
    assert not [i for i in ids if "mendaki" in i and i != "any-mendaki-tertiary-tuition-fee-subsidy"]


def test_moe_tier_flags_government_bursaries_for_citizens_only():
    assert run(sc(monthly_household_income_sgd=2800, household_size=4))["moe_tier"]["government_bursaries"] is True
    pr = run(sc(citizenship="Singapore Permanent Resident", monthly_household_income_sgd=2800, household_size=4))
    assert pr["moe_tier"]["government_bursaries"] is False


def test_bursary_without_income_limit_is_never_likely():
    r = match(student(), [award(type="bursary")])["results"][0]
    assert r.status == "needs_info" and "Income limit not published on the official page" in r.missing
    capped = award(type="bursary", eligibility={"field": "pci_monthly_sgd", "op": "<=", "value": 1000})
    assert match(student(), [capped])["results"][0].status == "likely_meets"  # PCI 900


def test_high_income_gets_no_likely_bursaries():
    res = run(sc(university="SMU", programme="Economics", study_year=2, monthly_household_income_sgd=18000, household_size=3))
    likely = [r.award_id for r in res["results"] if r.status == "likely_meets" and res["awards"][r.award_id]["type"] == "bursary"]
    assert likely == []


def test_sinda_uses_nett_pci():
    # NUS-2: gross PCI 1,750 -> nett about 1,400, under SINDA's 1,600
    res = run(sc(race="Indian", study_year=3, programme="Nursing", monthly_household_income_sgd=7000, household_size=4))
    assert status(res, "any-sinda-siet-tertiary-bursary") == "likely_meets"
    res = run(sc(race="Indian", monthly_household_income_sgd=10000, household_size=4))  # nett 2,000
    assert status(res, "any-sinda-siet-tertiary-bursary") == "does_not_meet"


def test_seog_excludes_private_property_and_big_flats():
    base = dict(university="SUTD", programme="Engineering Systems and Design", study_year=2, monthly_household_income_sgd=12000, household_size=4)
    seog = "sutd-sutd-education-opportunity-grant"
    assert status(run(sc(**base, housing_type="Private property")), seog) == "does_not_meet"
    assert status(run(sc(**base, housing_type="HDB 5 room / Executive")), seog) == "does_not_meet"
    assert status(run(sc(**base, housing_type="HDB 4 room")), seog) == "likely_meets"


def test_closed_windows():
    assert stale_window(award(application_deadline="2025-05-31"), "2026-12-07")
    assert not stale_window(award(application_deadline="2026-06-30"), "2026-12-07")
    res = run(sc(monthly_household_income_sgd=2400, household_size=5))
    assert status(res, "any-ea-university-bursary") == "does_not_meet"  # EA University Bursary 2025
    freshman = award(id="sit-fresh", type="scholarship", study_year=[1], application_deadline="2026-05-22")
    other = award(id="sit-other", type="scholarship", merit_requirements=["leadership"])
    assert closed_for_intake(freshman, config.TODAY)
    ids = [r.award_id for r in match(student(study_year=1), [freshman, other])["results"]]
    assert ids == ["sit-other", "sit-fresh"]  # likely, but its window for this intake is over: last


def test_ai_demotion_keeps_the_award_in_place():
    a1 = award(id="sit-a1", amount={"value": 9000, "currency": "SGD", "basis": "per_year", "note": None},
               evidence_by_field={"eligibility": "Applicants must be Muslim students of Malay descent."})
    a2 = award(id="sit-a2")
    by_id = {a["id"]: a for a in (a1, a2)}
    p = student()
    res = match(p, [a1, a2])
    assert [r.award_id for r in res["results"]] == ["sit-a1", "sit-a2"]

    def call(system, user):
        miss = MissedRule(criterion="religion", quote="must be Muslim students of Malay descent", verdict="unclear")
        return RerankOutput(ranking=[LLMPick(award_id="sit-a1", fit="good", reason="r", missed_rules=[miss]),
                                     LLMPick(award_id="sit-a2", fit="good", reason="r")])

    out, info = reranker.rerank(p, res["pci_monthly_sgd"], res["results"], by_id, call=call, guardrail=NoGuardrail())
    assert info.demoted == 1
    assert [r.award_id for r in out] == ["sit-a1", "sit-a2"] and out[0].status == "needs_info"


# ---------- demo-profile check (9 Dec, SIT Applied Computing (Fintech), Year 2, PCI 1,200) ----------
def demo(**kw):
    base = dict(university="SIT", programme="Applied Computing (Fintech)", study_year=2, monthly_household_income_sgd=4800,
                household_size=4, housing_type="HDB 4 room", gpa=4.2, gpa_scale=5)
    base.update(kw)
    return sc(**base)


def test_pathway_only_and_emergency_funds_are_never_likely():
    path = award(id="sit-ws", warnings=["Only for the Work-Study Degree pathway."])
    emerg = award(id="sit-em", name="Student Emergency Grant")
    plain = award(id="sit-ok")
    res = match(student(), [path, emerg, plain])
    by = {r.award_id: r for r in res["results"]}
    assert by["sit-ws"].status == "needs_info" and by["sit-em"].status == "needs_info"
    assert [r.award_id for r in res["results"]] == ["sit-ok", "sit-ws", "sit-em"]
    labels = {f.label for f in by["sit-em"].rank_factors}
    assert "Emergency fund, for a sudden crisis" in labels


def test_demo_profile_bursaries():
    res = run(demo())
    bursaries = [r for r in res["results"] if res["awards"][r.award_id]["type"] != "scholarship"]
    top5 = [r.award_id for r in bursaries[:5]]
    assert top5[0] == HECB and res["awards"][HECB]["amount"]["value"] == 5100  # Tier 2
    for bad in ("sit-dassault-systemes-study-grant", "sit-gsk-edb-hrd-support-grant", "sit-emergency-funds-and-grants",
                "any-moe-tuition-grant"):
        assert bad not in top5
    assert bursaries[-1].award_id == "any-moe-tuition-grant"  # baseline subsidy: shown, but last
    assert status(res, "sit-sit-bursary") == "needs_info"
    assert status(res, "sit-finexis-advisory-bursary") == "does_not_meet"  # PCI 1,200 > 1,000
    assert status(run(demo(monthly_household_income_sgd=3600)), "sit-finexis-advisory-bursary") == "likely_meets"


def test_ai_sees_the_tier_amount_not_the_page_quote():
    res = run(demo())
    awards = {**REPO.by_id, **res["awards"]}
    r = next(x for x in res["results"] if x.award_id == HECB)
    brief = reranker.award_brief(awards[HECB], r)
    assert brief["amount"] == "S$5,100 per year"
    assert "amount" not in brief["evidence"]  # the page quote lists every tier (S$6,300 first)


def test_overseas_programme_grants_are_never_likely():
    trip = award(id="sit-trip", name="Global Exchange Grant")
    noted = award(id="sit-noted", warnings=["for an overseas programme (Internship); only useful once the student has a place on one"])
    res = match(student(), [trip, noted, award(id="sit-ok")])
    st = {r.award_id: r.status for r in res["results"]}
    assert res["results"][0].award_id == "sit-ok" and st == {"sit-ok": "likely_meets", "sit-noted": "needs_info", "sit-trip": "needs_info"}
