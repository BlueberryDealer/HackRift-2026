"""The Python evaluator must agree with frontend/lib/mockMatch.ts, award by award, on the real data.

At test time this runs the TS matcher (via Vitest) on the current data/*.json for 120 varied profiles,
then runs the Python evaluator on the same data and compares status, score, reason text and counts.
So it keeps working when the award data changes. It also checks the edge cases both sides must handle
the same way: odd profiles (profile.py / profile.ts), malformed award records (normalise.py /
awardData.ts) and the rule-based chat (chat.py / chat.ts). It is skipped if Node or the frontend's
node_modules aren't there (run `cd frontend && npm install` once).
"""
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

from scholaria.chat import ChatService
from scholaria.data import AwardRepository, load_awards, moe_tiers, programme_clusters, ranking_rules
from scholaria.models import StudentProfile
from scholaria.normalise import normalise_award
from scholaria.rules.evaluator import match

FX = Path(__file__).parent / "fixtures"
FRONTEND = Path(__file__).resolve().parents[2] / "frontend"


def digest(reasons, missing):
    s = json.dumps([reasons, missing], ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha1(s.encode()).hexdigest()[:12]


def ts_results(tmp_path):
    npx = shutil.which("npx")
    if not npx or not (FRONTEND / "node_modules" / "vitest").exists():
        pytest.skip("needs Node and `cd frontend && npm install` to run the TS matcher")
    out = tmp_path / "parity_ts.json"
    env = {**os.environ, "PARITY": "1", "PARITY_OUT": str(out)}
    r = subprocess.run(
        [npx, "vitest", "run", "lib/parity.dump.test.ts"], cwd=FRONTEND, env=env, capture_output=True, text=True, timeout=180
    )
    assert r.returncode == 0 and out.exists(), r.stdout[-2000:] + r.stderr[-2000:]
    return json.loads(out.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def ts(tmp_path_factory):
    return ts_results(tmp_path_factory.mktemp("parity"))


def _rows(got):
    return [[r.award_id, r.status, r.score, digest(r.reasons, r.missing)] for r in got["results"]]


def _same(i, got, exp):
    assert got["pci_monthly_sgd"] == exp["pci_monthly_sgd"], i
    assert got["moe_tier"] == exp["moe_tier"], i
    rows, exp_rows = _rows(got), exp["results"]
    if rows != exp_rows:
        diff = next(j for j, (x, y) in enumerate(zip(rows + [None] * 999, exp_rows + [None] * 999)) if x != y)
        pytest.fail(f"profile {i}: first difference at result {diff}: python={rows[diff:diff+1]} ts={exp_rows[diff:diff+1]}")
    assert got["counts"] == exp["counts"], i


def _match(raw, awards):
    return match(StudentProfile.model_validate(raw), awards, programme_clusters(), moe_tiers(), ranking_rules())


def test_parity_with_frontend_matcher(ts):
    profiles = json.loads((FX / "parity_profiles.json").read_text(encoding="utf-8"))
    awards = load_awards()  # fresh read, same files and order as the TS side
    assert len(profiles) == len(ts["main"]) == 120
    for i, (p, exp) in enumerate(zip(profiles, ts["main"])):
        _same(i, _match(p, awards), exp)


def test_parity_on_odd_profiles(ts):
    """Negative income, household of 0, GPA above its scale, wrong types...: cleaned the same way, same results."""
    odd = json.loads((FX / "parity_odd_profiles.json").read_text(encoding="utf-8"))
    awards = load_awards()
    assert len(odd) == len(ts["odd_profiles"])
    for i, (raw, exp) in enumerate(zip(odd, ts["odd_profiles"])):
        assert StudentProfile.model_validate(raw).model_dump() == exp["profile"], i
        _same(i, _match(raw, awards), exp["match"])


def test_parity_on_malformed_awards(ts):
    raw = json.loads((FX / "odd_awards.json").read_text(encoding="utf-8"))
    by_id: dict = {}
    dropped = 0
    for r in raw:
        a = normalise_award(r)
        if a is None:
            dropped += 1
        else:
            by_id[a["id"]] = a
    py_awards = list(by_id.values())
    exp = ts["odd_awards"]
    assert dropped == exp["dropped"]
    # TS keeps every record in the file order (no dedupe in normaliseAwards); dedupe like the loaders do.
    ts_by_id = {a["id"]: a for a in exp["normalised"]}
    assert list(ts_by_id) == list(by_id)
    for k, a in by_id.items():
        assert a == ts_by_id[k], k
    profiles = json.loads((FX / "parity_profiles.json").read_text(encoding="utf-8"))[:20]
    for i, (p, e) in enumerate(zip(profiles, exp["results"])):
        _same(i, _match(p, py_awards), e)


def test_parity_of_chat_replies(ts):
    chats = json.loads((FX / "parity_chat.json").read_text(encoding="utf-8"))
    svc = ChatService(AwardRepository())
    assert len(chats) == len(ts["chat"])
    for i, (c, exp) in enumerate(zip(chats, ts["chat"])):
        given = StudentProfile.model_validate(c["profile"]) if c["profile"] is not None else None
        r = svc.reply(c["message"], given)
        got = {
            "reply": r["reply"],
            "university": r["profile"]["university"],
            "programme": r["profile"]["programme"],
            "schemes": [[x["id"], x["status"]] for x in r["schemes"]],
            "suggestions": r["suggestions"],
            "pci_monthly_sgd": r["pci_monthly_sgd"],
        }
        assert got == exp, (i, c["message"][:40])
