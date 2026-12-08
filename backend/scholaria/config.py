"""Settings, read once from the environment (.env at the repo root is loaded by python-dotenv)."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(REPO_ROOT / ".env")


def _bool(name: str, default: bool) -> bool:
    v = os.getenv(name)
    return default if v is None else v.strip().lower() in {"1", "true", "yes", "on"}


DATA_DIR = Path(os.getenv("SCHOLARIA_DATA_DIR", REPO_ROOT / "data"))
# Fixed for the demo so deadline badges and scores match the frontend (frontend/lib/mockMatch.ts TODAY).
TODAY = os.getenv("SCHOLARIA_TODAY", "2026-12-07")

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY") or None
# anthropic (default) = Claude; fake = an offline stand-in (ai/fakes.py) for CI and e2e tests, no key needed.
AI_PROVIDER = os.getenv("AI_PROVIDER", "anthropic").strip().lower()
MODEL = os.getenv("MODEL", "claude-sonnet-5-5")
AI_ENABLED = _bool("AI_ENABLED", True)
# Claude (and the Jev checks on its text) reviews only the top RERANK_PER_TAB awards of each results tab
# (bursaries & grants, scholarships): the top 5 the student sees, to save API credits. One call per search.
# RERANK_SHORTLIST (old name, a total) still works if set: it is split between the two tabs.
_legacy = os.getenv("RERANK_SHORTLIST")
RERANK_PER_TAB = int(os.getenv("RERANK_PER_TAB") or (int(_legacy) // 2 if _legacy else 5))
# The order comes from the ranking rules (data/ranking_rules.json). Claude only explains its picks;
# set AI_REORDER=1 to let it reorder within each status again (the old behaviour), e.g. to compare.
AI_REORDER = _bool("AI_REORDER", False)
RERANK_EFFORT = os.getenv("RERANK_EFFORT", "low")  # low keeps the one rerank call fast
# Per attempt; the SDK retries once. Keep 2 x this + 2 x TYPESAFE_TIMEOUT_S under the frontend's
# AI wait (frontend/app/api/match/route.ts, 120 s), or the frontend gives up first.
RERANK_TIMEOUT_S = float(os.getenv("RERANK_TIMEOUT_S", "50"))
RERANK_CACHE_SIZE = int(os.getenv("RERANK_CACHE_SIZE", "256"))

# Jev (TypeSafe AI) guardrail. GUARDRAIL=auto (default) turns it on when TYPESAFE_API_KEY is set;
# GUARDRAIL=off turns it off. Base URL and model names follow TypeSafe's docs and SDK.
GUARDRAIL = os.getenv("GUARDRAIL", "auto").lower()
TYPESAFE_API_KEY = os.getenv("TYPESAFE_API_KEY") or None
TYPESAFE_BASE_URL = os.getenv("TYPESAFE_BASE_URL") or "https://api.typesafe.ai"
TYPESAFE_MODEL = os.getenv("TYPESAFE_DEFAULT_MODEL") or "jev-latest"
TYPESAFE_TIMEOUT_S = float(os.getenv("TYPESAFE_TIMEOUT_S", "6"))

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
