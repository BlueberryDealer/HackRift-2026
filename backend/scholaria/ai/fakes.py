"""Offline stand-ins for Claude and Jev, for CI, end-to-end tests and demos without API keys.

Turn them on with AI_PROVIDER=fake (Claude) and GUARDRAIL=fake (Jev). They make no network calls and
answer deterministically from the request, so the AI parts of the UI (Advisor notes, Coach plans,
the guardrail status) can be tested end to end. Never used unless one of those settings asks for it.
"""
from __future__ import annotations

import json

from ..models import CoachPlan, LLMPick, RerankOutput
from .guardrail import GuardResult, Guardrail

FAKE_MODEL = "fake-advisor"


def fake_model_call(system: str, user: str) -> RerankOutput:
    """A ModelCall (see reranker.py): one pick per shortlisted award, in shortlist order."""
    req = json.loads(user)
    picks = []
    for a in req.get("shortlist", []):
        docs = a.get("required_documents") or ["Latest academic results", "Household income documents"]
        picks.append(
            LLMPick(
                award_id=a["award_id"],
                fit="good" if a.get("status") == "likely_meets" else "possible",
                reason=f"Demo note: {a['name']} fits what you told us. Check the official page before you apply.",
                watch_out="Demo mode: written by a test stand-in, not by Claude.",
                coach=CoachPlan(
                    documents=list(docs)[:6],
                    essay_tips=["Say plainly why this award matters to you", "Give one concrete example"],
                    next_step="Open the official page and note when applications open.",
                ),
            )
        )
    return RerankOutput(ranking=picks)


class FakeGuardrail(Guardrail):
    """Passes everything and reports it as checked, like a Jev that always answers "ok"."""

    status = "checked"

    def screen_input(self, text: str) -> GuardResult:
        return GuardResult(True, "ok", 1.0, checked=True)

    def check_output(self, text: str) -> GuardResult:
        return GuardResult(True, "ok", 1.0, checked=True)
