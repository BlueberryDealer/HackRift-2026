from fastapi.testclient import TestClient

from scholaria import config
from scholaria.api import app


def test_match_endpoint_without_key(monkeypatch):
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", None)
    c = TestClient(app)
    body = {"university": "SIT", "programme": "Applied Computing", "study_year": 2, "citizenship": "Singapore Citizen",
            "enrolment_status": "full-time", "monthly_household_income_sgd": 6300, "household_size": 4,
            "first_degree": True, "gender": "male", "housing_type": None, "race": None}
    r = c.post("/api/match", json=body)
    assert r.status_code == 200
    j = r.json()
    assert j["engine"] == "backend" and j["counts"]["checked"] > 500
    assert j["ai"]["used"] is False
    assert all(x["status"] != "does_not_meet" for x in j["results"])
    assert set(j["awards"]) == {x["award_id"] for x in j["results"]}
    assert c.get(f"/api/awards/{j['results'][0]['award_id']}").status_code == 200
    assert c.get("/api/awards/nope").status_code == 404
    assert c.post("/api/match?ai=0", json=body).json()["ai"] is None
