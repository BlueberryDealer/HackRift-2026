"""Try ranking rules on made-up students and see the top 5 in each results tab, with the points behind each pick.

    python scripts/compare_ranking.py                         # data/ranking_rules.json
    python scripts/compare_ranking.py --rules my_rules.json   # your own copy, compared with the current file
    python scripts/compare_ranking.py --why 3                 # show the points for the top 3 of each tab

Synthetic profiles only: never put a real student's details in here.
"""
from __future__ import annotations

import argparse
import collections
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from scholaria.data import load_awards, moe_tiers, programme_clusters, ranking_rules  # noqa: E402
from scholaria.models import StudentProfile  # noqa: E402
from scholaria.rules.evaluator import match  # noqa: E402

PROFILES = {
    "SIT Y2 software eng, PCI S$900": dict(
        university="SIT", study_year=2, citizenship="Singapore Citizen", enrolment_status="full-time",
        monthly_household_income_sgd=3600, household_size=4,
        programme="Information and Communications Technology (Software Engineering)",
    ),
    "NUS Y1 engineering, PCI S$1,500": dict(
        university="NUS", study_year=1, citizenship="Singapore Citizen", enrolment_status="full-time",
        monthly_household_income_sgd=6000, household_size=4, course_cluster="Engineering",
    ),
    "SUTD Y3 PR, PCI S$500": dict(
        university="SUTD", study_year=3, citizenship="Singapore Permanent Resident", enrolment_status="full-time",
        monthly_household_income_sgd=2500, household_size=5,
    ),
    "SMU Y2, PCI S$4,000 (no need)": dict(
        university="SMU", study_year=2, citizenship="Singapore Citizen", enrolment_status="full-time",
        monthly_household_income_sgd=12000, household_size=3,
    ),
}
TABS = {"bursaries & grants": ("bursary", "grant"), "scholarships": ("scholarship",)}


def top(rules: dict | None, profile: dict, awards, by_id):
    res = match(StudentProfile(**profile), awards, programme_clusters(), moe_tiers(), rules)
    out = {}
    for tab, types in TABS.items():
        out[tab] = [r for r in res["results"] if by_id[r.award_id]["type"] in types][:5]
    likely = [r.score for r in res["results"] if r.status == "likely_meets"]
    biggest_tie = collections.Counter(likely).most_common(1)[0][1] if likely else 0
    return out, len(likely), biggest_tie


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rules", type=Path, help="a ranking_rules.json to try (default: data/ranking_rules.json)")
    ap.add_argument("--why", type=int, default=1, help="show the points for the top N of each tab")
    args = ap.parse_args()
    base_rules = ranking_rules()
    rules = json.loads(args.rules.read_text(encoding="utf-8")) if args.rules else base_rules
    awards = load_awards()
    by_id = {a["id"]: a for a in awards}

    for name, profile in PROFILES.items():
        tabs, n_likely, tie = top(rules, profile, awards, by_id)
        print(f"\n=== {name}: {n_likely} likely; largest group of likely awards on the same score: {tie}")
        base_tabs = top(base_rules, profile, awards, by_id)[0] if args.rules else None
        for tab, rows in tabs.items():
            print(f"  {tab}:")
            for i, r in enumerate(rows):
                a = by_id[r.award_id]
                moved = ""
                if base_tabs is not None:
                    was = [x.award_id for x in base_tabs[tab]]
                    moved = "  (new)" if r.award_id not in was else f"  (was #{was.index(r.award_id) + 1})" if was.index(r.award_id) != i else ""
                print(f"    {i + 1}. {r.score:6.1f}  {r.status:13} {a['name'][:60]}{moved}")
                if i < args.why:
                    print("         " + "; ".join(f"{f.label} {f.points:+g}" for f in r.rank_factors if f.points))


if __name__ == "__main__":
    main()
