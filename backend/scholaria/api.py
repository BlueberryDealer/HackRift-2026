"""FastAPI app. Run from the repo root:
    uvicorn scholaria.api:app --app-dir backend --reload --port 8000
"""
from __future__ import annotations

import logging

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .ai.guardrail import get_guardrail
from .ai.reranker import rerank
from .data import awards_by_id, get_awards, moe_tiers, programme_clusters, ranking_rules, stats
from .models import MatchResponse, StudentProfile
from .rules.evaluator import match

logging.basicConfig(level=logging.INFO)
app = FastAPI(title="Scholaria API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["GET", "POST"], allow_headers=["*"])


@app.get("/health")
def health() -> dict:
    return {
        "ok": True,
        "awards": len(get_awards()),
        "ai": bool(config.AI_ENABLED and config.ANTHROPIC_API_KEY),
        "model": config.MODEL,
        "guardrail": get_guardrail().status,
    }


@app.post("/api/match", response_model=MatchResponse, response_model_exclude_none=False)
def api_match(profile: StudentProfile, ai: bool = Query(True, description="run the Claude rerank step")) -> MatchResponse:
    """Rules decide eligibility; then (if ai) Claude reranks the shortlist and explains each pick.
    Nothing is stored or logged about the student."""
    res = match(profile, get_awards(), programme_clusters(), moe_tiers(), ranking_rules())
    info = None
    if ai:
        results, info = rerank(profile, res["pci_monthly_sgd"], res["results"], awards_by_id())
        if info.demoted:
            res["counts"]["likely_meets"] -= info.demoted
            res["counts"]["needs_info"] += info.demoted
        res["results"] = results
    return MatchResponse(**res, ai=info)


@app.get("/api/awards/{award_id}")
def api_award(award_id: str) -> dict:
    a = awards_by_id().get(award_id)
    if a is None:
        raise HTTPException(404, "not found")
    return a


@app.get("/api/stats")
def api_stats() -> dict:
    return stats()
