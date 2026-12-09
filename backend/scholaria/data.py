"""Award data access. Same files, order and repairs as frontend/lib/awards.ts, so both sides see identical records.

`AwardRepository` owns reading data/: the award files (each record checked by normalise.py) and the
shared lookup tables. It is built once per data directory; the API gets it through `get_repository()`,
which tests can replace (see api.py's dependencies). The module-level functions below are kept for
older callers and simply delegate to the default repository.

Resilience: a missing or unreadable file is logged and skipped (the app still starts, with fewer
awards), and a record that can't be repaired is logged and dropped. Nothing here raises on bad data.
"""
from __future__ import annotations

import json
import logging
from functools import cached_property, lru_cache
from pathlib import Path
from typing import Any, Optional

from . import config
from .normalise import normalise_award

log = logging.getLogger("scholaria.data")

# The award files, in load order (same list as AWARD_FILES in frontend/lib/awards.ts).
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


def _read_json(path: Path) -> Any:
    """The parsed file, or None (logged) if it's missing or not valid JSON."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        log.warning("data file missing: %s", path.name)
    except (OSError, ValueError) as e:
        log.error("data file unreadable: %s (%s)", path.name, e)
    return None


def load_awards(data_dir: Path | None = None) -> list[Award]:
    """Later files win on duplicate ids, but keep the first-seen position (like a JS Map)."""
    d = data_dir or config.DATA_DIR
    by_id: dict[str, Award] = {}
    for f in FILES:
        records = _read_json(d / f)
        if records is None:
            continue
        if not isinstance(records, list):
            log.error("data file %s is not a list of awards; skipped", f)
            continue
        dropped = 0
        for raw in records:
            a = normalise_award(raw)
            if a is None:
                dropped += 1
                continue
            by_id[a["id"]] = a
        if dropped:
            log.warning("%s: dropped %d record(s) without a usable id, name, institution, type or source_url", f, dropped)
    return list(by_id.values())


class AwardRepository:
    """Read-only access to the awards and the shared tables in one data directory."""

    def __init__(self, data_dir: Optional[Path] = None):
        self.data_dir = Path(data_dir or config.DATA_DIR)

    @cached_property
    def awards(self) -> tuple[Award, ...]:
        return tuple(load_awards(self.data_dir))

    @cached_property
    def by_id(self) -> dict[str, Award]:
        return {a["id"]: a for a in self.awards}

    def get(self, award_id: str) -> Optional[Award]:
        return self.by_id.get(award_id)

    def stats(self) -> dict[str, Any]:
        by_inst: dict[str, int] = {}
        for a in self.awards:
            by_inst[a["institution"]] = by_inst.get(a["institution"], 0) + 1
        return {"total": len(self.awards), "by_institution": by_inst}

    def _table(self, name: str) -> Optional[dict[str, Any]]:
        t = _read_json(self.data_dir / name) if (self.data_dir / name).exists() else None
        return t if isinstance(t, dict) else None

    @cached_property
    def programmes(self) -> dict[str, list[str]]:
        """data/programmes.json: each university's programme names, in the form's order."""
        unis = (self._table("programmes.json") or {}).get("universities") or {}
        return {
            u: [p for g in groups if isinstance(g, dict) for p in (g.get("programmes") or []) if isinstance(p, str)]
            for u, groups in unis.items() if isinstance(groups, list)
        }

    @cached_property
    def programme_clusters(self) -> Optional[dict[str, Any]]:
        """data/programme_clusters.json: cluster aliases + programme -> cluster rules."""
        return self._table("programme_clusters.json")

    @cached_property
    def moe_tiers(self) -> Optional[dict[str, Any]]:
        """data/moe_bursary_tiers.json: MOE AY2026 government bursary tiers."""
        return self._table("moe_bursary_tiers.json")

    @cached_property
    def ranking_rules(self) -> Optional[dict[str, Any]]:
        """data/ranking_rules.json: the points used to rank awards."""
        return self._table("ranking_rules.json")


@lru_cache(maxsize=1)
def get_repository() -> AwardRepository:
    return AwardRepository()


# ---------- module-level helpers (older callers) ----------
def get_awards() -> tuple[Award, ...]:
    return get_repository().awards


def awards_by_id() -> dict[str, Award]:
    return get_repository().by_id


def stats() -> dict[str, Any]:
    return get_repository().stats()


def programme_clusters() -> Optional[dict[str, Any]]:
    return get_repository().programme_clusters


def moe_tiers() -> Optional[dict[str, Any]]:
    return get_repository().moe_tiers


def ranking_rules() -> Optional[dict[str, Any]]:
    return get_repository().ranking_rules
