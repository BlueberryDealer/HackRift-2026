"""Merge data/<uni>_awards_browser.json into data/<uni>_awards.json.

Rules:
- A record whose id is not in the main file is added.
- A record whose id already exists is skipped (approved records are never touched).
  Pass --replace-unapproved to replace existing needs_review records instead.
- Every record is validated with AwardRecord before anything is written.

Batch files such as data/sit_bursaries_1_awards_browser.json or data/smu_extra_awards_browser.json merge into the
university's main file (data/sit_awards.json), so they can be merged one by one.

- Ids in REMOVED_IDS are deleted from every data/*_awards.json and from data/awards.db
  on every run, so records dropped after an earlier merge disappear too.

Usage (from the repo root):
    python scripts/merge_browser_awards.py sit smu nus cross_uni
    python scripts/merge_browser_awards.py sit_bursaries_1
    python scripts/merge_browser_awards.py --dry-run sit
"""
import argparse
import json
import re
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from award_schema import AwardRecord  # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "data"

# Records dropped by decision after they were delivered.
# 7 Dec 2026 (Mowli): postgraduate-only grants are out of scope.
REMOVED_IDS = {
    "sit-tak-health-sciences-study-grant",
    "sit-tang-chong-eng-health-sciences-study-grant",
    "sit-wong-mah-jia-lan-health-sciences-study-grant",
    # 9 Dec 2026 (blind test): uni copies of national schemes, merged into the any-* records so a
    # student doesn't see the same bursary twice. The uni's application window is kept as a warning there.
    "ntu-government-bursaries-higher-education-community-bursary-higher-education-bursary",
    "sutd-government-bursaries",
    "ntu-mendaki-tertiary-tuition-fee-subsidy",
    "sit-mendaki-tertiary-tuition-fee-subsidy-ttfs",
}


def prune(dry_run: bool) -> None:
    for f in sorted(DATA.glob("*_awards.json")):
        recs = json.loads(f.read_text())
        keep = [r for r in recs if r.get("id") not in REMOVED_IDS]
        if len(keep) != len(recs):
            print(f"{f.name}: removed {len(recs) - len(keep)} dropped record(s)")
            if not dry_run:
                f.write_text(json.dumps(keep, indent=2, ensure_ascii=False) + "\n")
    db = DATA / "awards.db"
    if db.exists():
        con = sqlite3.connect(db)
        has = con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='awards'").fetchone()
        if has:
            q = ",".join("?" * len(REMOVED_IDS))
            n = con.execute(f"SELECT COUNT(*) FROM awards WHERE id IN ({q})", tuple(REMOVED_IDS)).fetchone()[0]
            if n:
                print(f"awards.db: removed {n} dropped record(s)")
                if not dry_run:
                    con.execute(f"DELETE FROM awards WHERE id IN ({q})", tuple(REMOVED_IDS))
                    con.commit()
        con.close()


def merge(uni: str, replace_unapproved: bool, dry_run: bool) -> None:
    src = DATA / f"{uni}_awards_browser.json"
    dst = DATA / f"{re.split(r'_(?:bursaries|extra)', uni)[0]}_awards.json"
    if not src.exists():
        print(f"{uni}: no {src.name}, skipped")
        return
    new = [AwardRecord.model_validate(r).model_dump(mode="json") for r in json.loads(src.read_text())
           if r.get("id") not in REMOVED_IDS]
    main = json.loads(dst.read_text()) if dst.exists() else []
    index = {r["id"]: i for i, r in enumerate(main)}
    added = replaced = skipped = 0
    for rec in new:
        i = index.get(rec["id"])
        if i is None:
            main.append(rec)
            index[rec["id"]] = len(main) - 1
            added += 1
        elif replace_unapproved and main[i].get("review_status") != "approved":
            main[i] = rec
            replaced += 1
        else:
            skipped += 1
    for r in main:
        AwardRecord.model_validate(r)
    print(f"{uni}: +{added} added, {replaced} replaced, {skipped} skipped (already present) -> {len(main)} records")
    if not dry_run:
        dst.write_text(json.dumps(main, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("unis", nargs="+")
    p.add_argument("--replace-unapproved", action="store_true")
    p.add_argument("--dry-run", action="store_true")
    a = p.parse_args()
    prune(a.dry_run)
    for u in a.unis:
        merge(u.lower(), a.replace_unapproved, a.dry_run)
