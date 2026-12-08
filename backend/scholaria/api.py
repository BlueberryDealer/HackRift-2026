"""FastAPI app: HTTP only. The work is in services.py (matching) and chat.py (the rule-based chat).
Run from the repo root:
    uvicorn scholaria.api:app --app-dir backend --reload --port 8000

Services come in through FastAPI dependencies (get_match_service, get_chat_service), so a test can
swap the data or the AI with app.dependency_overrides. Any unexpected error returns a plain JSON 500
(no stack trace to the client); the frontend then falls back to its own matcher.
"""
from __future__ import annotations

import logging
from functools import lru_cache
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import config
from .ai.guardrail import get_guardrail
from .ai.reranker import Advisor, get_advisor
from .chat import MAX_MESSAGE, ChatService
from .data import AwardRepository, get_repository
from .models import MatchResponse, StudentProfile
from .services import MatchService

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("scholaria.api")

app = FastAPI(title="Scholaria API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def _unexpected(request: Request, exc: Exception) -> JSONResponse:
    log.exception("unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse({"error": "internal error"}, status_code=500)


# ---------- dependencies ----------
@lru_cache(maxsize=1)
def _default_advisor() -> Advisor:
    return get_advisor()


def get_match_service(repo: AwardRepository = Depends(get_repository)) -> MatchService:
    return MatchService(repo, _default_advisor())


def get_chat_service(repo: AwardRepository = Depends(get_repository)) -> ChatService:
    return ChatService(repo)


# ---------- routes ----------
@app.get("/health")
def health(repo: AwardRepository = Depends(get_repository)) -> dict:
    advisor = _default_advisor()
    return {
        "ok": True,
        "awards": len(repo.awards),
        "ai": advisor.enabled,
        "ai_provider": config.AI_PROVIDER,
        "model": config.MODEL,
        "guardrail": get_guardrail().status,
    }


@app.post("/api/match", response_model=MatchResponse, response_model_exclude_none=False)
def api_match(
    profile: StudentProfile,
    ai: bool = Query(True, description="run the Claude rerank step"),
    svc: MatchService = Depends(get_match_service),
) -> MatchResponse:
    """Rules decide eligibility and order; then (if ai) Claude explains each pick.
    Odd answers are cleaned, never rejected (see profile.py). Nothing about the student is stored or logged."""
    return svc.match(profile, ai)


@app.get("/api/awards/{award_id}")
def api_award(award_id: str, svc: MatchService = Depends(get_match_service)) -> dict:
    award = svc.award(award_id)
    if award is None:
        raise HTTPException(404, "not found")
    return award


@app.get("/api/stats")
def api_stats(repo: AwardRepository = Depends(get_repository)) -> dict:
    return repo.stats()


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_MESSAGE)
    profile: Optional[StudentProfile] = None


@app.post("/api/chat")
def api_chat(request: ChatRequest, svc: ChatService = Depends(get_chat_service)) -> dict:
    if not request.message.strip():
        raise HTTPException(422, "message is blank")
    return svc.reply(request.message, request.profile)
