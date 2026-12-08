"""Apply a field-fix patch (e.g. data/patches/field_fixes_2026-12-07.json) to data/*_awards.json.

Merge-safe:
- Only touches citizenship, programmes, enrolment_status, amount, eligibility,
  merit_requirements and bond_years, plus
  evidence_by_field, confidence_by_field and warnings for those fields, on ids
  that already exist.
- Only fills a field that is still null. It never replaces a value that is
  already set, so approved values (and anything you fixed by hand) are kept.
  For amount, "null" means no amount object or amount.value is null; a
  tuition-based amount is never touched.
- An entry with "expect" is a targeted correction: it replaces the value only
  if the record still holds exactly the "expect" value. "remove_warnings"
  drops warnings that the correction makes out of date.
- "unknown" entries only add a warning saying why the field is still null.
- Every changed record is validated with AwardRecord before anything is written.
- Running it twice changes nothing the second time.

Usage:
    python scripts/apply_field_patch.py data/patches/field_fixes_2026-12-07.json [--dry-run]
    python scripts/apply_field_patch.py data/patches/sit_amounts_2026-12-07.json [--dry-run]
    python scripts/apply_field_patch.py data/patches/forward_sitizen_rules_2026-12-07.json [--dry-run]
    python scripts/apply_field_patch.py data/patches/sit_citizenship_default_2026-12-07.json [--dry-run]
    python scripts/apply_field_patch.py data/patches/national_programmes_2026-12-07.json [--dry-run]
    python scripts/apply_field_patch.py data/patches/merit_requirements_2026-12-08.json [--dry-run]
    python scripts/apply_field_patch.py data/patches/spot_check_fixes_2026-12-08.json [--dry-run]
    python scripts/extract_awards.py --load data/*_awards.json
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from award_schema import AwardRecord  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
ALLOWED = {
    "citizenship", "programmes", "enrolment_status", "amount", "eligibility", "merit_requirements", "bond_years",
}


def is_empty(r: dict, field: str) -> bool:
    if field != "amount":
        return r.get(field) is None
    a = r.get("amount")
    return a is None or (a.get("value") is None and a.get("basis") != "tuition_based")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("patch", type=Path)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    patch = json.loads(a.patch.read_text(encoding="utf-8"))
    by_file: dict[str, list[dict]] = {}
    for p in patch["patches"]:
        if p["field"] not in ALLOWED:
            sys.exit(f"refusing patch for field {p['field']!r} on {p['id']}")
        by_file.setdefault(p["file"], []).append(p)

    stats: Counter = Counter()
    for fname, items in sorted(by_file.items()):
        path = DATA / fname
        if not path.exists():
            print(f"skip {fname}: file not found")
            continue
        text = path.read_text(encoding="utf-8")
        records = json.loads(text)
        index = {r["id"]: r for r in records}
        changed = set()
        for p in items:
            r = index.get(p["id"])
            if r is None:
                stats["missing id"] += 1
                continue
            field, status = p["field"], p["status"]
            if status == "unknown":
                for w in p.get("warnings", []):
                    if w not in r.setdefault("warnings", []):
                        r["warnings"].append(w)
                        changed.add(r["id"])
                stats[f"{field}: still unknown (warning only)"] += 1
                continue
            if "expect" in p:
                # targeted correction: replace only if the record still holds the exact old value
                if r.get(field) == p["value"]:
                    stats[f"{field}: kept existing value"] += 1
                    continue
                if r.get(field) != p["expect"]:
                    stats[f"{field}: correction skipped (value changed since)"] += 1
                    continue
            elif not is_empty(r, field):
                stats[f"{field}: kept existing value"] += 1
                continue
            if field == "amount" and r.get("amount") == p["value"]:
                stats[f"{field}: kept existing value"] += 1
                continue
            r[field] = p["value"]
            r.setdefault("evidence_by_field", {})[field] = p["evidence"]
            r.setdefault("confidence_by_field", {})[field] = p["confidence"]
            drop = set(p.get("remove_warnings", []))
            r["warnings"] = [w for w in r.get("warnings", []) if w not in drop]
            for w in p.get("warnings", []):
                if w not in r["warnings"]:
                    r["warnings"].append(w)
            changed.add(r["id"])
            stats[f"{field}: {status}"] += 1
        for rid in changed:
            AwardRecord.model_validate(index[rid])  # raises on a bad value
        if changed and not a.dry_run:
            tail = "\n" if text.endswith("\n") else ""
            path.write_text(json.dumps(records, indent=2, ensure_ascii=False) + tail, encoding="utf-8")
        print(f"{fname}: {len(changed)} records updated{' (dry run)' if a.dry_run else ''}")

    for k, v in sorted(stats.items()):
        print(f"  {k}: {v}")
    if not a.dry_run:
        print("Now reload the DB: python scripts/extract_awards.py --load data/*_awards.json")


if __name__ == "__main__":
    main()
