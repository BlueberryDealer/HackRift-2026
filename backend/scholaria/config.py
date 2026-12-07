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
MODEL = os.getenv("MODEL", "claude-sonnet-5-5")
AI_ENABLED = _bool("AI_ENABLED", True)
RERANK_SHORTLIST = int(os.getenv("RERANK_SHORTLIST", "20"))
RERANK_EFFORT = os.getenv("RERANK_EFFORT", "low")  # low keeps the one rerank call fast
RERANK_TIMEOUT_S = float(os.getenv("RERANK_TIMEOUT_S", "60"))
RERANK_CACHE_SIZE = int(os.getenv("RERANK_CACHE_SIZE", "256"))

# Optional Jev (TypeSafe AI) guardrail. Off unless GUARDRAIL=jev and both values are set.
GUARDRAIL = os.getenv("GUARDRAIL", "off").lower()
TYPESAFE_API_KEY = os.getenv("TYPESAFE_API_KEY") or None
TYPESAFE_API_URL = os.getenv("TYPESAFE_API_URL") or None  # the decisions endpoint from your TypeSafe dashboard
TYPESAFE_MODEL = os.getenv("TYPESAFE_MODEL") or None

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
