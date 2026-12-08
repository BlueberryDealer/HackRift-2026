"""Award loading. Same files and order as frontend/lib/awards.ts, so both sides see identical records."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from . import config

# sit_sample.json is skipped on purpose: sit_awards.json holds newer copies of the same ids.
FILES = [
    "cross_uni_awards.json",
    "nus_awards.json",
    "ntu_awards.json",
    "smu_awards.json",
    "sutd_awards.json",
    "sit_awards.json",
    "suss_awards.json",
]

Award = dict[str, Any]


def load_awards(data_dir: Path | None = None) -> list[Award]:
    """Later files win on duplicate ids, but keep the first-seen position (like a JS Map)."""
    d = data_dir or config.DATA_DIR
    by_id: dict[str, Award] = {}
    for f in FILES:
        for r in json.loads((d / f).read_text(encoding="utf-8")):
            by_id[r["id"]] = r
    return list(by_id.values())


@lru_cache(maxsize=1)
def get_awards() -> tuple[Award, ...]:
    return tuple(load_awards())


@lru_cache(maxsize=1)
def awards_by_id() -> dict[str, Award]:
    return {a["id"]: a for a in get_awards()}


def stats() -> dict[str, Any]:
    by_inst: dict[str, int] = {}
    for a in get_awards():
        by_inst[a["institution"]] = by_inst.get(a["institution"], 0) + 1
    return {"total": len(get_awards()), "by_institution": by_inst}


@lru_cache(maxsize=1)
def programme_clusters() -> dict[str, Any] | None:
    """data/programme_clusters.json: cluster aliases + programme -> cluster rules (shared with the frontend)."""
    f = config.DATA_DIR / "programme_clusters.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None


@lru_cache(maxsize=1)
def moe_tiers() -> dict[str, Any] | None:
    """data/moe_bursary_tiers.json: MOE AY2026 government bursary tiers (shared with the frontend)."""
    f = config.DATA_DIR / "moe_bursary_tiers.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None


@lru_cache(maxsize=1)
def ranking_rules() -> dict[str, Any] | None:
    """data/ranking_rules.json: the points used to rank awards (shared with the frontend)."""
    f = config.DATA_DIR / "ranking_rules.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None
