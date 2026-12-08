"""Draw a random sample of awards to check by hand against their official pages.

    python scripts/spot_check_sample.py              # 20 awards, seed 2026 -> prints a markdown checklist
    python scripts/spot_check_sample.py --n 30 --seed 7

The sample is spread across sources in proportion to their size, with at least one per source.
For each award it lists the fields we check and what our record says, so a person can mark each
one correct, wrong or "page doesn't say". The results live in docs/spot_check.md.
"""
from __future__ import annotations

import argparse
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
sys.stdout.reconfigure(encoding="utf-8")

from scholaria.data import load_awards  # noqa: E402


def source(a: dict) -> str:
    return "national / cross-uni" if a["institution"] == "ANY" else a["institution"]


def income_rule(node) -> str | None:
    """Every income or PCI condition in the eligibility tree, as text."""
    if not node:
        return None
    if "field" in node:
        if node["field"] in ("pci_monthly_sgd", "ghi_monthly_sgd") or "income" in node["field"]:
            return f"{node['field']} {node['op']} {node['value']}"
        return None
    parts = [income_rule(k) for k in (node.get("all") or node.get("any") or [])]
    parts = [p for p in parts if p]
    return " / ".join(parts) or None


def fields(a: dict) -> list[tuple[str, str]]:
    amt = a.get("amount") or {}
    amount = (
        f"{amt.get('value')} {amt.get('basis')}" if amt.get("value") is not None else (amt.get("basis") or "not stated")
    )
    return [
        ("type", a["type"]),
        ("amount", amount),
        ("citizenship", ", ".join(a["citizenship"]) if a.get("citizenship") else "not stated"),
        ("income limit", income_rule(a.get("eligibility")) or "not stated"),
        ("deadline", a.get("application_deadline") or "not stated"),
        ("bond years", "not stated" if a.get("bond_years") is None else str(a["bond_years"])),
    ]


def sample(awards: list[dict], n: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    groups: dict[str, list[dict]] = {}
    for a in sorted(awards, key=lambda x: x["id"]):
        groups.setdefault(source(a), []).append(a)
    # At least one per source, the rest in proportion to size (largest remainder).
    quota = {g: 1 for g in groups}
    left = n - len(groups)
    shares = {g: len(v) / len(awards) * left for g, v in groups.items()}
    for g in groups:
        quota[g] += int(shares[g])
    for g in sorted(groups, key=lambda g: shares[g] - int(shares[g]), reverse=True)[: n - sum(quota.values())]:
        quota[g] += 1
    picked = []
    for g, items in groups.items():
        picked += rng.sample(items, min(quota[g], len(items)))
    return sorted(picked, key=lambda a: (source(a), a["name"]))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=20)
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()
    for i, a in enumerate(sample(load_awards(), args.n, args.seed), 1):
        print(f"\n### {i}. {a['name']} ({source(a)})\n`{a['id']}` · {a['source_url']}\n")
        print("| Field | Our record | Check |\n|---|---|---|")
        for k, v in fields(a):
            print(f"| {k} | {v} | |")


if __name__ == "__main__":
    main()
