"""Resilience: odd input, bad data, a failing AI or guardrail must never break a search.
Each test here is a regression test for a crash or a wrong result found in the 8 Dec hardening pass."""
from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from scholaria import config
from scholaria.ai.fakes import FakeGuardrail, fake_model_call
from scholaria.ai.guardrail import GuardResult, Guardrail, NoGuardrail
from scholaria.ai.reranker import CACHE, Advisor, get_advisor
from scholaria.api import app, get_match_service
from scholaria.data import AwardRepository, get_repository
from scholaria.models import StudentProfile
from scholaria.services import MatchService

GOOD = {
    "university": "SIT", "programme": "Software Engineering", "study_year": 2, "citizenship": "Singapore Citizen",
    "enrolment_status": "full-time", "monthly_household_income_sgd": 3600, "household_size": 4, "first_degree": True,
}


@pytest.fixture
def client():
    yield TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()


def use_advisor(advisor: Advisor) -> None:
    app.dependency_overrides[get_match_service] = lambda: MatchService(get_repository(), advisor)


# ---------- odd input ----------
@pytest.mark.parametrize(
    "odd",
    [
        {},
        {**GOOD, "household_size": 0},
        {**GOOD, "monthly_household_income_sgd": -50},
        {**GOOD, "university": "Harvard", "citizenship": "Martian"},
        {**GOOD, "gpa": 99, "gpa_scale": 0},
        {**GOOD, "study_year": "two", "household_size": 2.5},
        {**GOOD, "highlights": "x" * 5000},
    ],
)
def test_odd_profiles_get_results_not_422(client, odd):
    r = client.post("/api/match?ai=0", json=odd)
    assert r.status_code == 200, r.text
    assert r.json()["engine"] == "backend"


def test_negative_income_and_empty_household_mean_income_unknown(client):
    j = client.post("/api/match?ai=0", json={**GOOD, "household_size": 0}).json()
    assert j["pci_monthly_sgd"] is None and j["moe_tier"]["basis"] == "ghi"  # gross income alone still places a tier
    j = client.post("/api/match?ai=0", json={**GOOD, "monthly_household_income_sgd": -50}).json()
    assert j["pci_monthly_sgd"] is None and j["moe_tier"] is None


def test_gpa_above_its_scale_is_ignored():
    assert StudentProfile(university="SMU", gpa=4.5).gpa is None
    assert StudentProfile(university="SMU", gpa=4.5, gpa_scale=5).gpa == 4.5
    assert StudentProfile(university="NUS", gpa=4.5).gpa == 4.5


def test_unknown_award_is_404_and_odd_ids_dont_crash(client):
    assert client.get("/api/awards/does-not-exist").status_code == 404
    assert client.get("/api/awards/%E0%A4%A").status_code == 404


def test_chat_rejects_blank_and_huge_messages(client):
    assert client.post("/api/chat", json={"message": "   "}).status_code == 422
    assert client.post("/api/chat", json={"message": ""}).status_code == 422
    assert client.post("/api/chat", json={"message": "x" * 1001}).status_code == 422
    r = client.post("/api/chat", json={"message": "Find bursaries", "profile": {"household_size": -1, "university": "MIT"}})
    assert r.status_code == 200 and "which university" in r.json()["reply"]


# ---------- bad data ----------
def test_repository_survives_missing_and_broken_files(tmp_path):
    (tmp_path / "nus_awards.json").write_text("{not json")
    (tmp_path / "smu_awards.json").write_text(json.dumps({"not": "a list"}))
    (tmp_path / "sit_awards.json").write_text(json.dumps([
        {"id": "ok", "name": "OK", "institution": "SIT", "type": "grant", "source_url": "https://x", "amount": None,
         "warnings": None, "citizenship": ["ANY"], "programmes": ["ANY"]},
        {"id": "", "name": "no id"},
        "junk",
    ]))
    repo = AwardRepository(tmp_path)
    assert [a["id"] for a in repo.awards] == ["ok"]
    assert repo.awards[0]["warnings"] == [] and repo.awards[0]["amount"] is None
    assert repo.moe_tiers is None and repo.programme_clusters is None
    # And matching on it works without the lookup tables.
    from scholaria.services import MatchService as MS
    res = MS(repo, Advisor(call=fake_model_call, guardrail=NoGuardrail())).match(StudentProfile(**GOOD), ai=False)
    assert [r.award_id for r in res.results] == ["ok"]


def test_empty_data_dir_still_serves(tmp_path, client):
    app.dependency_overrides[get_repository] = lambda: AwardRepository(tmp_path)
    r = client.post("/api/match?ai=0", json=GOOD)
    assert r.status_code == 200 and r.json()["results"] == []
    assert client.get("/api/stats").json() == {"total": 0, "by_institution": {}}


# ---------- AI and guardrail failures ----------
def test_ai_error_falls_back_to_rules(client, monkeypatch):
    monkeypatch.setattr(config, "AI_ENABLED", True)
    CACHE.clear()

    def boom(system, user):
        raise TimeoutError("Claude took too long")

    use_advisor(Advisor(call=boom, guardrail=NoGuardrail()))
    j = client.post("/api/match", json=GOOD).json()
    assert j["ai"]["used"] is False and "TimeoutError" in j["ai"]["note"]
    assert j["results"] and all(r["ai"] is None for r in j["results"])


def test_guardrail_crash_falls_back_to_rules(client, monkeypatch):
    monkeypatch.setattr(config, "AI_ENABLED", True)
    CACHE.clear()

    class Broken(Guardrail):
        status = "checked"

        def check_output(self, text: str) -> GuardResult:
            raise RuntimeError("guardrail bug")

    use_advisor(Advisor(call=fake_model_call, guardrail=Broken()))
    r = client.post("/api/match", json=GOOD)
    assert r.status_code == 200
    assert r.json()["ai"]["used"] is False


def test_fake_provider_fills_advisor_and_coach(client, monkeypatch):
    monkeypatch.setattr(config, "AI_ENABLED", True)
    CACHE.clear()
    use_advisor(Advisor(call=fake_model_call, guardrail=FakeGuardrail()))
    j = client.post("/api/match", json=GOOD).json()
    assert j["ai"]["used"] is True and j["ai"]["guardrail"] == "checked" and j["ai"]["disclaimer"] is None
    reviewed = [r for r in j["results"] if r["ai"]]
    assert reviewed and all(r["ai"]["reason"].startswith("Demo note") and r["ai"]["coach"] for r in reviewed)


def test_ai_provider_setting(monkeypatch):
    monkeypatch.setattr(config, "AI_PROVIDER", "fake")
    assert get_advisor().call is fake_model_call and get_advisor().enabled
    monkeypatch.setattr(config, "AI_PROVIDER", "anthropic")
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", None)
    assert get_advisor().call is None and not get_advisor().enabled
    monkeypatch.setattr(config, "GUARDRAIL", "fake")
    from scholaria.ai.guardrail import get_guardrail
    assert isinstance(get_guardrail(), FakeGuardrail)


def test_ai_disabled_skips_the_call(monkeypatch):
    monkeypatch.setattr(config, "AI_ENABLED", False)
    called = []
    adv = Advisor(call=lambda s, u: called.append(1), guardrail=NoGuardrail())
    svc = MatchService(get_repository(), adv)
    res = svc.match(StudentProfile(**GOOD), ai=True)
    assert res.ai is not None and res.ai.used is False and not called


def test_unexpected_error_is_a_plain_json_500(client):
    class Exploding(MatchService):
        def match(self, profile, ai=True):
            raise ValueError("bug")

    app.dependency_overrides[get_match_service] = lambda: Exploding(get_repository(), Advisor())
    r = client.post("/api/match", json=GOOD)
    assert r.status_code == 500 and r.json() == {"error": "internal error"}
