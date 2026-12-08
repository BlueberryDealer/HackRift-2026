
"""FastAPI app. Run from the repo root:
    uvicorn scholaria.api:app --app-dir backend --reload --port 8000
"""
from __future__ import annotations
import re

import logging
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from . import config
from .ai.guardrail import get_guardrail
from .ai.reranker import rerank
from .data import (
    awards_by_id,
    get_awards,
    moe_tiers,
    programme_clusters,
    stats,
)
from .models import MatchResponse, StudentProfile
from .rules.evaluator import match


logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Scholaria API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# --------------------------------------------------
# Health check
# --------------------------------------------------

@app.get("/health")
def health() -> dict:
    return {
        "ok": True,
        "awards": len(get_awards()),
        "ai": bool(config.AI_ENABLED and config.ANTHROPIC_API_KEY),
        "model": config.MODEL,
        "guardrail": get_guardrail().status,
    }


# --------------------------------------------------
# Eligibility matching
# --------------------------------------------------

@app.post(
    "/api/match",
    response_model=MatchResponse,
    response_model_exclude_none=False,
)
def api_match(
    profile: StudentProfile,
    ai: bool = Query(True, description="run the Claude rerank step"),
) -> MatchResponse:

    """Rules decide eligibility; Claude optionally reranks the shortlist."""

    res = match(
        profile,
        get_awards(),
        programme_clusters(),
        moe_tiers(),
    )

    info = None

    if ai:
        results, info = rerank(
            profile,
            res["pci_monthly_sgd"],
            res["results"],
            awards_by_id(),
        )

        if info.demoted:
            res["counts"]["likely_meets"] -= info.demoted
            res["counts"]["needs_info"] += info.demoted

        res["results"] = results

    return MatchResponse(**res, ai=info)


# --------------------------------------------------
# Individual award
# --------------------------------------------------

@app.get("/api/awards/{award_id}")
def api_award(award_id: str) -> dict:

    award = awards_by_id().get(award_id)

    if award is None:
        raise HTTPException(404, "not found")

    return award


# --------------------------------------------------
# Statistics
# --------------------------------------------------

@app.get("/api/stats")
def api_stats() -> dict:
    return stats()


# --------------------------------------------------
# Rule-based chatbot
# --------------------------------------------------

class ChatRequest(BaseModel):
    message: str
    profile: Optional[StudentProfile] = None



@app.post("/api/chat")
def api_chat(request: ChatRequest):
    message = request.message.lower().strip()

    # Start with the existing profile, or create an empty one
    profile = request.profile or StudentProfile()

    # 1. Recognise university selection
    universities = ["NUS", "NTU", "SMU", "SIT", "SUTD", "SUSS"]

    selected_university = None

    # Remove punctuation before checking university names
    message_words = set(re.findall(r"\b[a-z]+\b", message))

    for university in universities:
        if university.lower() in message_words:
            selected_university = university
            break

    if selected_university:
        profile = profile.model_copy(
            update={"university": selected_university}
        )

        return {
            "reply": (
                f"Great! You're studying at {selected_university}. "
                "What programme are you enrolled in?"
            ),
            "profile": profile.model_dump(),
            "schemes": [],
            "suggestions": [],
            "pci_monthly_sgd": None
        }

    # 2. Greeting
    if any(word in message for word in ["hello", "hi", "hey", "start"]):
        return {
            "reply": (
                "Hello! I'm Scholaria, your financial assistance assistant. "
                "I can help you discover suitable scholarships, bursaries "
                "and grants."
            ),
            "profile": profile.model_dump(),
            "schemes": [],
            "pci_monthly_sgd": None,
            "suggestions": [
                "Find financial assistance for me",
                "What bursaries can I apply for?",
                "What documents do I need?"
            ]
        }

    # 3. Financial assistance enquiry
    financial_keywords = [
        "financial assistance",
        "financial aid",
        "bursary",
        "bursaries",
        "scholarship",
        "scholarships",
        "grant",
        "grants",
        "scheme",
        "schemes"
    ]

    if any(word in message for word in financial_keywords):

        if not profile.university:
            return {
                "reply": (
                    "I'd be happy to help! First, which university "
                    "are you studying at?"
                ),
                "profile": profile.model_dump(),
                "schemes": [],
                "pci_monthly_sgd": None,
                "suggestions": [
                    f"I'm studying at {u}" for u in universities
                ]
            }

        # 4. Run the existing eligibility engine
        result = match(
            profile,
            get_awards(),
            programme_clusters(),
            moe_tiers()
        )

        schemes = []

        for item in result["results"][:5]:
            award = awards_by_id().get(item.award_id)

            if award:
                schemes.append({
                    "id": award["id"],
                    "name": award["name"],
                    "status": item.status,
                    "reasons": item.reasons,
                    "missing": item.missing,
                    "required_documents": (
                        award.get("required_documents") or []
                    ),
                    "source_url": award.get("source_url"),
                    "application_url": award.get("application_url")
                })

        return {
            "reply": (
                f"I found {len(schemes)} relevant schemes "
                "based on your current profile. Here are your results."
            ),
            "profile": profile.model_dump(),
            "schemes": schemes,
            "pci_monthly_sgd": result.get("pci_monthly_sgd"),
            "suggestions": [
                "Explain why I qualify",
                "What documents do I need?",
                "Show me bursaries"
            ]
        }

    # 5. Fallback
    return {
        "reply": (
            "I can help you find scholarships, bursaries and grants. "
            "Try asking me about financial assistance or available schemes."
        ),
        "profile": profile.model_dump(),
        "schemes": [],
        "pci_monthly_sgd": None,
        "suggestions": [
            "Find financial assistance for me",
            "What bursaries can I apply for?",
            "What documents do I need?"
        ]
    }
