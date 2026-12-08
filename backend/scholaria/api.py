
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
    original_message = request.message.strip()
    message = original_message.lower()

    profile = request.profile or StudentProfile()

    universities = ["NUS", "NTU", "SMU", "SIT", "SUTD", "SUSS"]

    # 1. Recognise the university
    message_words = set(re.findall(r"\b[a-z]+\b", message))

    selected_university = None

    for university in universities:
        if university.lower() in message_words:
            selected_university = university
            break

    if selected_university:
        profile = profile.model_copy(
            update={"university": selected_university}
        )

    # 2. Recognise the programme
    programme = None

    programme_patterns = [
        r"\bstudying\s+(?!at\b)(?:in\s+)?(.+)$",
        r"\benrolled in\s+(.+)$",
        r"\btaking\s+(.+)$",
        r"\bprogramme\s+(?:is\s+)?(.+)$",
        r"\bprogram\s+(?:is\s+)?(.+)$",
        r"\bcourse\s+(?:is\s+)?(.+)$",
    ]

    for pattern in programme_patterns:
        match_result = re.search(pattern, original_message, re.IGNORECASE)

        if match_result:
            programme = match_result.group(1).strip(" .,!?")
            break

    # If the chatbot is waiting for a programme and the user
    # simply types its name, accept that as their answer.
    if (
        not programme
        and profile.university
        and not selected_university
        and not profile.programme
        and not any(word in message for word in [
            "hello", "hi", "hey", "bursary", "bursaries",
            "scholarship", "scholarships", "grant", "grants",
            "scheme", "schemes", "financial", "documents"
        ])
        and not message.startswith(("what ", "how ", "why ", "can ", "do "))
    ):
        programme = original_message.strip(" .,!?")


    if programme:
        profile = profile.model_copy(
            update={"programme": programme}
        )

    # 3. Greeting
    if any(word in message.split() for word in ["hello", "hi", "hey", "start"]):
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
    
    # 4. Find out more about a specific scheme
    detail_keywords = [
        "tell me more",
        "tell me about",
        "know more",
        "more about",
        "information about",
        "details about",
        "explain",
        "what about",
        "how about",
        "what is",
        "who is"
    ]

    if any(keyword in message for keyword in detail_keywords):
        all_awards = list(awards_by_id().values())

        # Remove generic words so we can identify the actual scheme name.
        ignored_words = {
            "the", "a", "an", "about", "more", "me", "please",
            "can", "could", "tell", "know", "information",
            "details", "explain", "what", "is", "are",
            "scholarship", "scholarships", "bursary", "bursaries",
            "grant", "grants", "scheme", "schemes"
        }

        message_words = {
            word for word in re.findall(r"[a-z0-9]+", message)
            if word not in ignored_words
        }

        best_award = None
        best_score = 0

        for award in all_awards:
            award_name = award.get("name", "")

            award_words = {
                word for word in re.findall(
                    r"[a-z0-9]+", award_name.lower()
                )
                if word not in ignored_words
            }

            if not award_words:
                continue

            score = len(message_words & award_words) / len(award_words)

            if score > best_score:
                best_score = score
                best_award = award

        if best_award and best_score >= 0.6:
            details = []

            # Retrieve whichever descriptive fields exist in the dataset.
            detail_fields = [
                ("Description", "description"),
                ("Award value", "award_value"),
                ("Benefits", "benefits"),
                ("Eligibility", "eligibility"),
                ("Eligibility criteria", "eligibility_criteria"),
                ("Bond requirements", "bond"),
                ("Application period", "application_period"),
            ]

            for label, field in detail_fields:
                value = best_award.get(field)

                if value:
                    details.append(f"{label}: {value}")

            if best_award.get("required_documents"):
                details.append(
                    "Required documents: "
                    + ", ".join(best_award["required_documents"])
                )

            if best_award.get("source_url"):
                details.append(
                    f"Official source: {best_award['source_url']}"
                )

            if not details:
                details.append(
                    "I found this scheme in our database, "
                    "but additional descriptive information is not available yet."
                )

            return {
                "reply": (
                    f"Here's some information about "
                    f"{best_award['name']}:\n\n"
                    + "\n\n".join(details)
                ),
                "profile": profile.model_dump(),
                "schemes": [{
                    "id": best_award["id"],
                    "name": best_award["name"],
                    "status": "needs_info",
                    "reasons": [],
                    "missing": [],
                    "required_documents": (
                        best_award.get("required_documents") or []
                    ),
                    "source_url": best_award.get("source_url"),
                    "application_url": best_award.get("application_url")
                }],
                "pci_monthly_sgd": None,
                "suggestions": [
                    "What documents do I need?",
                    "Show me other scholarships",
                    "Find bursaries for me"
                ]
            }

        return {
            "reply": (
                "I couldn't identify that specific scheme in our database. "
                "Could you provide its name?"
            ),
            "profile": profile.model_dump(),
            "schemes": [],
            "pci_monthly_sgd": None,
            "suggestions": [
                "Show me available scholarships",
                "Show me available bursaries"
            ]
        }


    # 4. If the user has supplied profile information,
    # ask for any essential missing information.
    if selected_university or programme:

        if not profile.university:
            return {
                "reply": "Which university are you studying at?",
                "profile": profile.model_dump(),
                "schemes": [],
                "pci_monthly_sgd": None,
                "suggestions": [
                    f"I'm studying at {u}" for u in universities
                ]
            }

        if not profile.programme:
            return {
                "reply": (
                    f"Great! You're studying at {profile.university}. "
                    "What programme are you enrolled in?"
                ),
                "profile": profile.model_dump(),
                "schemes": [],
                "pci_monthly_sgd": None,
                "suggestions": []
            }

        # Both university and programme are available.
        # Run the eligibility engine.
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
                "Thanks! I've saved your details. "
                "Here are some schemes you may be eligible for."
            ),
            "profile": profile.model_dump(),
            "schemes": schemes,
            "pci_monthly_sgd": result.get("pci_monthly_sgd"),
            "suggestions": [
                "What documents do I need?",
                "Explain why I qualify",
                "Show me bursaries"
            ]
        }

    # 5. Financial assistance enquiry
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

    # 6. Fallback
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
