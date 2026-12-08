"""The Python evaluator must agree with frontend/lib/mockMatch.ts, award by award, on the real data.

At test time this runs the TS matcher (via Vitest) on the current data/*.json for 80 varied profiles,
then runs the Python evaluator on the same data and compares status, score, reason text and counts.
So it keeps working when the award data changes. It is skipped if Node or the frontend's
node_modules aren't there (run `cd frontend && npm install` once).
"""
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

from scholaria.data import load_awards, moe_tiers, programme_clusters, ranking_rules
from scholaria.models import StudentProfile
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
    return json.loads(out.read_text())


def test_parity_with_frontend_matcher(tmp_path):
    expected = ts_results(tmp_path)
    profiles = json.loads((FX / "parity_profiles.json").read_text())
    awards = load_awards()  # fresh read, same files and order as the TS side
    assert len(profiles) == len(expected) == 80
    for i, (p, exp) in enumerate(zip(profiles, expected)):
        got = match(StudentProfile(**p), awards, programme_clusters(), moe_tiers(), ranking_rules())
        assert got["pci_monthly_sgd"] == exp["pci_monthly_sgd"], i
        assert got["moe_tier"] == exp["moe_tier"], i
        rows = [[r.award_id, r.status, r.score, digest(r.reasons, r.missing)] for r in got["results"]]
        exp_rows = exp["results"]
        if rows != exp_rows:
            diff = next(j for j, (x, y) in enumerate(zip(rows + [None] * 999, exp_rows + [None] * 999)) if x != y)
            pytest.fail(f"profile {i}: first difference at result {diff}: python={rows[diff:diff+1]} ts={exp_rows[diff:diff+1]}")
        assert got["counts"] == exp["counts"], i
