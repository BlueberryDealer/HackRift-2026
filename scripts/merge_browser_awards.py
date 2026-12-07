"""Merge data/<uni>_awards_browser.json into data/<uni>_awards.json.

Rules:
- A record whose id is not in the main file is added.
- A record whose id already exists is skipped (approved records are never touched).
  Pass --replace-unapproved to replace existing needs_review records instead.
- Every record is validated with AwardRecord before anything is written.

Usage (from the repo root):
    python scripts/merge_browser_awards.py sit smu nus cross_uni
    python scripts/merge_browser_awards.py --dry-run sit
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from award_schema import AwardRecord  # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "data"


def merge(uni: str, replace_unapproved: bool, dry_run: bool) -> None:
    src = DATA / f"{uni}_awards_browser.json"
    dst = DATA / f"{uni}_awards.json"
    if not src.exists():
        print(f"{uni}: no {src.name}, skipped")
        return
    new = [AwardRecord.model_validate(r).model_dump(mode="json") for r in json.loads(src.read_text())]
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
    for u in a.unis:
        merge(u.lower(), a.replace_unapproved, a.dry_run)
