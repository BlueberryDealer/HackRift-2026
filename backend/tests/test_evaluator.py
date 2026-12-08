"""Evaluator rules (ported from frontend/lib/mockMatch.test.ts). Run: pytest backend/tests"""
from __future__ import annotations

import pytest

from scholaria.data import programme_clusters
from scholaria.models import StudentProfile
from scholaria.rules.evaluator import clusters_for_programme, match, normalise_cluster
from scholaria.rules.fields import parse_citizenship

CLUSTERS = programme_clusters()


def award(**over):
    a = {
        "id": "test-award", "name": "Test Award", "institution": "SIT", "institutions": None, "provider": None,
        "type": "bursary", "source_url": "https://example.edu.sg/award", "source_retrieved_at": "2026-12-07",
        "conditions_url": None, "academic_year": None, "application_open": None, "application_deadline": None,
        "application_url": None, "amount": {"value": 2000, "currency": "SGD", "basis": "per_year", "note": None},
        "duration_years": None, "citizenship": ["Singapore Citizen"], "programmes": ["ANY"], "course_clusters": None,
        "study_year": None, "enrolment_status": None, "race": None, "eligibility": None, "merit_requirements": None,
        "bond_years": None, "stacking": None, "required_documents": None, "review_status": "approved",
        "warnings": [], "evidence_by_field": {}, "confidence_by_field": {},
    }
    a.update(over)
    return a


def student(**over):
    p = dict(
        university="SIT", programme="Software Engineering", study_year=2, citizenship="Singapore Citizen",
        enrolment_status="full-time", monthly_household_income_sgd=3600, household_size=4, first_degree=True,
        housing_type=None, race=None,
    )
    p.update(over)
    return StudentProfile(**p)


def status_of(a, p):
    res = match(p, [a], CLUSTERS)
    if res["counts"]["hidden"]:
        return "hidden"
    return res["results"][0].status if res["results"] else "does_not_meet"


def hidden_by(a, p):
    res = match(p, [a], CLUSTERS)
    return list(res["counts"]["hidden_by_field"]) if res["counts"]["hidden"] else []


def intl(nat):
    return student(citizenship="International Student", nationality=nat)


# ---------- programmes ----------
def test_programmes_null_is_needs_info():
    assert status_of(award(programmes=None), student()) == "needs_info"


def test_named_programme_list_decides():
    a = award(programmes=["Software Engineering"])
    assert status_of(a, student()) == "likely_meets"
    assert status_of(a, student(programme="Nursing")) == "does_not_meet"
    assert status_of(a, student(programme=None)) == "needs_info"


# ---------- citizenship ----------
def test_malaysian_only():
    a = award(citizenship=["Malaysian"])
    assert status_of(a, intl("Malaysia")) == "likely_meets"
    assert status_of(a, intl("Indonesia")) == "does_not_meet"
    assert status_of(a, student()) == "does_not_meet"


def test_regions():
    asean = award(citizenship=["International Student (ASEAN citizen)"])
    assert status_of(asean, intl("Vietnam")) == "likely_meets"
    assert status_of(asean, intl("China")) == "does_not_meet"
    asia = award(citizenship=["International Student (Asian country or region, excluding Singapore)"])
    assert status_of(asia, intl("China")) == "likely_meets"
    assert status_of(asia, intl("Outside Asia")) == "does_not_meet"


def test_bare_international_and_pr_normalising():
    a = award(citizenship=["International Student"])
    assert status_of(a, intl(None)) == "likely_meets"
    assert status_of(a, student()) == "does_not_meet"
    b = award(citizenship=["Singaporean", "Permanent Resident"])
    assert status_of(b, student(citizenship="Singapore Permanent Resident")) == "likely_meets"
    assert status_of(b, intl("Malaysia")) == "does_not_meet"


def test_unknown_labels_never_likely():
    assert parse_citizenship("Indian").kind == "unknown"
    a = award(citizenship=["Indian"])
    for p in (student(), intl("India"), student(citizenship="Singapore Permanent Resident")):
        assert status_of(a, p) == "needs_info"
    assert status_of(award(citizenship=None), student()) == "needs_info"
    pr = award(citizenship=["Singapore Permanent Resident (with at least one parent who is a Singapore Citizen)"])
    assert status_of(pr, student(citizenship="Singapore Permanent Resident")) == "needs_info"


def test_low_confidence_citizenship_is_needs_info():
    a = award(confidence_by_field={"citizenship": 0.5})
    assert status_of(a, student()) == "needs_info"
    assert status_of(award(confidence_by_field={"citizenship": 0.6}), student()) == "likely_meets"


# ---------- gender ----------
def test_gender():
    f = award(gender=["female"])
    assert status_of(f, student(gender="male")) == "does_not_meet"
    assert status_of(f, student(gender="female")) == "likely_meets"
    res = match(student(), [f], CLUSTERS)
    assert res["results"] == [] and res["counts"]["hidden_by_field"] == {"gender": 1}


# ---------- skipped optional questions ----------
@pytest.mark.parametrize(
    "a,p,field",
    [
        (award(gender=["female"]), student(), "gender"),
        (award(citizenship=["Malaysian"]), student(citizenship="International Student"), "nationality"),
        (award(race=["Malay"]), student(), "race"),
        (award(eligibility={"field": "first_degree", "op": "==", "value": True}), student(first_degree=None), "first_degree"),
        (award(eligibility={"field": "housing_type", "op": "in", "value": ["HDB 3-room"]}), student(), "housing_type"),
        (award(course_clusters=["Engineering"]), student(), "course_cluster"),
        (award(eligibility={"field": "gpa", "op": ">=", "value": 3.0}), student(), "gpa"),
    ],
)
def test_skipped_optional_hides(a, p, field):
    assert hidden_by(a, p) == [field]


def test_ruled_out_stays_does_not_meet():
    res = match(student(), [award(institution="NUS", gender=["female"])], CLUSTERS)
    assert res["counts"]["hidden"] == 0 and res["counts"]["does_not_meet"] == 1


def test_any_branch_already_met_does_not_hide():
    a = award(eligibility={"any": [{"field": "pci_monthly_sgd", "op": "<=", "value": 1000},
                                   {"field": "gpa", "op": ">=", "value": 3.5}]})
    assert status_of(a, student()) == "likely_meets"  # PCI 900


def test_data_gaps_and_blank_main_fields_are_needs_info_not_hidden():
    assert hidden_by(award(programmes=None), student()) == []
    a = award(eligibility={"field": "pci_monthly_sgd", "op": "<=", "value": 1000})
    assert status_of(a, student(monthly_household_income_sgd=None)) == "needs_info"


def test_pci_boundary():
    a = award(eligibility={"field": "pci_monthly_sgd", "op": "<=", "value": 1000})
    assert status_of(a, student(monthly_household_income_sgd=4000)) == "likely_meets"  # exactly 1000
    assert status_of(a, student(monthly_household_income_sgd=4004)) == "does_not_meet"


def test_merit_is_needs_info():
    assert status_of(award(merit_requirements=["strong leadership qualities"]), student()) == "needs_info"


# ---------- optional answers given ----------
def test_gpa_cluster_housing():
    g = award(eligibility={"field": "gpa", "op": ">=", "value": 3.0})
    assert status_of(g, student(gpa=3.4)) == "likely_meets"
    assert status_of(g, student(gpa=2.5)) == "does_not_meet"
    h = award(eligibility={"field": "housing_type", "op": "in", "value": ["HDB 1-room", "HDB 2-room", "HDB 3-room", "HDB 4-room"]})
    assert status_of(h, student(housing_type="HDB 1-2 room")) == "likely_meets"
    assert status_of(h, student(housing_type="Private property")) == "does_not_meet"


# ---------- course clusters ----------
ENG = award(programmes=None, course_clusters=["Engineering"])
ICT_HSS = award(programmes=None, course_clusters=["Infocomm Technology", "Health and Social Sciences"])


def test_cluster_only_awards():
    assert status_of(ENG, student(course_cluster="Engineering")) == "likely_meets"
    assert status_of(ENG, student(course_cluster="Infocomm Technology")) == "does_not_meet"
    assert status_of(ENG, student()) == "hidden"
    selected = award(programmes=None, course_clusters=["Engineering"],
                     warnings=["page says 'selected' programmes but does not name them; programmes left null"])
    assert status_of(selected, student(course_cluster="Engineering")) == "needs_info"


def test_cluster_normalising_and_derivation():
    assert normalise_cluster("ICT", CLUSTERS) == "Infocomm Technology"
    assert normalise_cluster("Health & Social Sciences", CLUSTERS) == "Health and Social Sciences"
    civil = student(programme="Bachelor of Engineering with Honours in Civil Engineering")
    assert status_of(ENG, civil) == "likely_meets"
    nurse = student(programme="Bachelor of Science with Honours in Nursing")
    assert status_of(ENG, nurse) == "does_not_meet"
    assert status_of(ICT_HSS, nurse) == "likely_meets"
    ce = student(programme="Bachelor of Engineering with Honours in Computer Engineering")
    assert status_of(ENG, ce) == "needs_info"  # in two clusters
    assert clusters_for_programme("SIT", "Master of Science in Nursing", CLUSTERS) is None
    assert clusters_for_programme("NUS", "Civil Engineering", CLUSTERS) is None


# ---------- ranking ----------
def test_likely_always_above_needs_info():
    bonded = award(id="bonded", bond_years=6, application_deadline="2026-01-01",
                   amount={"value": 500, "currency": "SGD", "basis": "one_off", "note": None})
    rich = award(id="rich-but-unknown", programmes=None,
                 amount={"value": 50000, "currency": "SGD", "basis": "per_year", "note": None})
    res = match(student(), [rich, bonded], CLUSTERS)
    assert [r.award_id for r in res["results"]] == ["bonded", "rich-but-unknown"]


def test_only_matches_returned_with_counts():
    res = match(student(), [award(id="a"), award(id="b", programmes=None), award(id="c", institution="NUS")], CLUSTERS)
    assert res["counts"]["checked"] == 3 and res["counts"]["does_not_meet"] == 1
    assert sorted(res["awards"]) == ["a", "b"]


# ---------- GPA lifts merit awards in the ranking, never their status ----------
@pytest.mark.parametrize("gpa,scale,uni,label", [
    (4.27, None, "SIT", "Strong GPA for merit awards"),   # 4.27/5 = 0.854
    (3.4, None, "SMU", "Strong GPA for merit awards"),    # SMU defaults to /4: 0.85
    (3.9, 5.0, "NUS", "Above-average GPA for merit awards"),       # 0.78
    (3.0, 5.0, "SIT", None),                              # 0.6: no points
    (3.4, 4.0, "SIT", "Strong GPA for merit awards"),     # the picked scale wins over the uni default
])
def test_merit_gpa_boost(gpa, scale, uni, label):
    a = award(institution="ANY", merit_requirements=["talented"])
    with_gpa = match(student(university=uni, gpa=gpa, gpa_scale=scale), [a], CLUSTERS)["results"][0]
    without = match(student(university=uni), [a], CLUSTERS)["results"][0]
    assert with_gpa.status == without.status == "needs_info"
    got = [f.label for f in with_gpa.rank_factors if "GPA" in f.label]
    assert got == ([label] if label else [])
    assert (with_gpa.score > without.score) == bool(label)


def test_gpa_does_not_touch_non_merit_awards():
    r = match(student(gpa=4.9), [award()], CLUSTERS)["results"][0]
    assert not any("GPA" in f.label for f in r.rank_factors)
