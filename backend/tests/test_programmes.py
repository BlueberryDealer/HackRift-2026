"""data/programmes.json (form list) + programme_aliases (award spellings -> form names)."""
from __future__ import annotations

import json

from scholaria import config
from scholaria.data import load_awards, programme_clusters
from scholaria.rules.evaluator import clusters_for_programme, expand_programmes

from test_evaluator import award, status_of, student

CLUSTERS = programme_clusters()
FORM = json.loads((config.DATA_DIR / "programmes.json").read_text())["universities"]
NAMES = {u: [x for g in gs for x in g["programmes"]] for u, gs in FORM.items()}


def test_every_university_has_grouped_programmes():
    assert set(FORM) == {"NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS"}
    for u, names in NAMES.items():
        assert len(names) == len(set(names)), u
        assert len(names) >= 5, u


def test_alias_targets_are_form_names():
    for u, table in CLUSTERS["programme_aliases"].items():
        for raw, targets in table.items():
            assert raw == raw.lower()
            assert targets and all(t in NAMES[u] for t in targets), (u, raw)


def test_every_award_programme_name_reaches_the_form():
    """Each programme an award names is a form name or has an alias, so a student can match it."""
    for a in load_awards():
        u = a.get("institution")
        if u not in NAMES:
            continue
        for raw in a.get("programmes") or []:
            if raw == "ANY" or raw.lower().startswith("master"):
                continue
            got = expand_programmes([raw], u, CLUSTERS)
            assert all(x in NAMES[u] for x in got), (a["id"], raw, got)


def test_every_sit_programme_has_a_cluster():
    for g in FORM["SIT"]:
        for name in g["programmes"]:
            c = clusters_for_programme("SIT", name, CLUSTERS)
            if g["group"] == "Design and Media":
                assert c is None  # SIT names no cluster for Digital Art and Animation
            else:
                assert c and g["group"] in c, name


def test_award_spelling_matches_form_name():
    a = award(programmes=["Bachelor of Engineering with Honours in Civil Engineering (4-year)"])
    assert status_of(a, student(programme="Civil Engineering")) == "likely_meets"
    assert status_of(a, student(programme="Mechanical Engineering")) == "does_not_meet"


def test_group_alias_and_per_university_cross_awards():
    a = award(programmes=["Allied Health"])
    assert status_of(a, student(programme="Physiotherapy")) == "likely_meets"
    assert status_of(a, student(programme="Nursing")) == "does_not_meet"
    x = award(institution="ANY", programmes=["Engineering"])
    assert status_of(x, student(university="NUS", programme="Civil Engineering")) == "likely_meets"
    assert status_of(x, student(university="NUS", programme="Law")) == "does_not_meet"


def test_unaliased_names_still_match_case_insensitively():
    assert expand_programmes(["Some Old Name"], "SIT", CLUSTERS) == ["Some Old Name"]
    assert expand_programmes(None, "SIT", CLUSTERS) is None
    assert status_of(award(programmes=["Some Old Name"]), student(programme="some old name")) == "likely_meets"


def test_sit_applied_computing_fulltime_and_csm_are_apart():
    names = NAMES["SIT"]
    assert "Applied Computing (Fintech)" in names and "Applied Computing (CSM pathway for working adults)" in names
    assert "Applied Computing" not in names
    assert expand_programmes(["Bachelor of Science with Honours in Applied Computing"], "SIT", CLUSTERS) == ["Applied Computing (Fintech)"]
    csm = "Bachelor of Science in Applied Computing (via the Competency-based Stackable Micro-credential Pathway)"
    assert expand_programmes([csm], "SIT", CLUSTERS) == ["Applied Computing (CSM pathway for working adults)"]
    eee = "Electrical and Electronic Engineering (Competency-based Stackable Micro-credential Pathway)"
    assert status_of(award(programmes=[eee]), student(programme="Electrical and Electronic Engineering")) == "does_not_meet"
