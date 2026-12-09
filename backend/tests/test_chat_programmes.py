"""The chat's programme check: short or partial names find the full name in data/programmes.json.
Same cases as frontend/lib/chatProgrammes.test.ts."""
from scholaria.chat import ChatService, resolve_programme
from scholaria.data import AwardRepository
from scholaria.models import StudentProfile

REPO = AwardRepository()
P = REPO.programmes
ICT_SE = "Information and Communications Technology (Software Engineering)"


def test_short_name_finds_the_bracketed_programme():
    assert resolve_programme("SIT", "Software Engineering", P) == ("one", [ICT_SE])
    assert resolve_programme("SIT", "software engineering!", P) == ("one", [ICT_SE])
    assert resolve_programme("SIT", "fintech", P) == ("one", ["Applied Computing (Fintech)"])


def test_exact_name_wins_and_case_does_not_matter():
    assert resolve_programme("SMU", "software engineering", P) == ("one", ["Software Engineering"])
    assert resolve_programme("NUS", "COMPUTER SCIENCE", P) == ("one", ["Computer Science"])
    assert resolve_programme("NTU", "Accountancy & Business", P) == ("one", ["Accountancy and Business"])


def test_several_matches_are_returned_for_the_chat_to_ask():
    kind, names = resolve_programme("SIT", "Applied Computing", P)
    assert kind == "many" and names == ["Applied Computing (CSM pathway for working adults)", "Applied Computing (Fintech)"]


def test_unknown_names_find_nothing():
    assert resolve_programme("SIT", "Basket weaving", P) == ("none", [])
    assert resolve_programme("SIT", "Software", {}) == ("none", [])


def test_chat_saves_the_full_name_or_asks_which_one():
    svc = ChatService(REPO)
    known = StudentProfile(university="SIT", monthly_household_income_sgd=4500, household_size=4)
    r = svc.reply("Software Engineering", known)
    assert r["profile"]["programme"] == ICT_SE and r["schemes"]
    r = svc.reply("Applied Computing", known)
    assert r["profile"]["programme"] is None
    assert r["suggestions"] == [
        "I'm taking Applied Computing (CSM pathway for working adults)",
        "I'm taking Applied Computing (Fintech)",
    ]
    # Clicking a suggestion picks that programme.
    assert svc.reply(r["suggestions"][1], known)["profile"]["programme"] == "Applied Computing (Fintech)"
    r = svc.reply("Engineering", known)
    assert len(r["suggestions"]) == 6 and "type more of the name" in r["reply"]
