"""Rule-based chat for "Ask Scholaria" (no LLM). Mirror of frontend/lib/chat.ts: same replies.

ChatService reads one message plus what the chat already knows about the student, updates that
profile (university, programme) and answers from the rules engine. It depends only on an
AwardRepository, so tests can give it any data.
"""
from __future__ import annotations

from email.mime import message
import re
from typing import Any, Optional

from . import config
from .data import AwardRepository
from .models import MatchResult, StudentProfile
from .profile import UNIVERSITIES as _ALL_UNIS
from .rules.evaluator import compute_pci, evaluate, match
from .rules.moe import student_tier
from .rules.ranking import merge_rules

UNIS = ["NUS", "NTU", "SMU", "SIT", "SUTD", "SUSS"]  # order the chat checks and suggests them in
assert set(UNIS) == set(_ALL_UNIS)

MAX_MESSAGE = 1000

START = ["Find financial assistance for me", "What bursaries can I apply for?", "What documents do I need?"]
AFTER = ["Explain why I qualify", "What documents do I need?", "Show me bursaries"]
_BASIS = {"per_year": " a year", "per_month": " a month", "per_semester": " a semester", "one_off": " once"}
_KIND = {"scholarship": "Scholarship", "bursary": "Bursary", "grant": "Grant"}

DETAIL_KEYWORDS = [
    "tell me more", "tell me about", "know more", "more about", "information about", "details about",
    "explain", "what about", "how about", "what is", "who is",
]
_PROGRAMME_PATTERNS = [
    r"\bstudying\s+(?!at\b)(?:in\s+)?(.+)$",
    r"\benrolled in\s+(.+)$",
    r"\btaking\s+(.+)$",
    r"\bprogramme\s+(?:is\s+)?(.+)$",
    r"\bprogram\s+(?:is\s+)?(.+)$",
    r"\bcourse\s+(?:is\s+)?(.+)$",
]
_TOPIC_WORDS = ["hello", "hi", "hey", "bursary", "bursaries", "scholarship", "scholarships", "grant", "grants",
                "scheme", "schemes", "financial", "documents"]
_MONEY_WORDS = ["financial assistance", "financial aid", "bursary", "bursaries", "scholarship", "scholarships",
                "grant", "grants", "scheme", "schemes"]
_IGNORED = {
    "the", "a", "an", "about", "more", "me", "please", "can", "could", "tell", "know", "information",
    "details", "explain", "what", "is", "are", "scholarship", "scholarships", "bursary", "bursaries",
    "grant", "grants", "scheme", "schemes",
}


def award_facts(a: dict) -> list[str]:
    """Plain facts about one award, from the fields our records actually have."""
    kind = _KIND.get(a.get("type"), "Award")
    who = a.get("institution")
    if who == "ANY":
        who = ", ".join(a.get("institutions") or []) or "all autonomous universities"
    facts = [f"• {kind} for {who} students" + (f", from {a['provider']}" if a.get("provider") else "")]
    amt = a.get("amount") or {}
    if amt.get("value") is not None:
        facts.append(f"• Amount: S${amt['value']:,.0f}{_BASIS.get(amt.get('basis'), '')}")
    elif amt.get("basis") == "tuition_based":
        facts.append("• Amount: covers tuition fees")
    else:
        facts.append("• Amount: not published")
    dl = a.get("application_deadline")
    if dl:
        facts.append(f"• Deadline: {dl}" + (" (closed)" if dl < config.TODAY else ""))
    else:
        facts.append("• Deadline: not published, check the official page")
    if a.get("bond_years"):
        facts.append(f"• Bond: {a['bond_years']} years")
    if a.get("merit_requirements"):
        facts.append("• Selected on merit: " + "; ".join(a["merit_requirements"]))
    return facts


def scheme(a: dict, r: Optional[MatchResult]) -> dict[str, Any]:
    """One award as the chat shows it."""
    return {
        "id": a["id"],
        "name": a["name"],
        "status": r.status if r else "does_not_meet",
        "reasons": r.reasons if r else [],
        "missing": r.missing if r else [],
        "required_documents": a.get("required_documents") or [],
        "source_url": a.get("source_url"),
        "application_url": a.get("application_url"),
    }


def _strip(s: str) -> str:
    return s.strip(" .,!?")


class ChatService:
    def __init__(self, repo: AwardRepository):
        self.repo = repo

    # ---------- helpers ----------
    def _top_five(self, profile: StudentProfile) -> tuple[list[dict], Optional[float]]:
        r = self.repo
        res = match(profile, r.awards, r.programme_clusters, r.moe_tiers, r.ranking_rules)
        schemes = [scheme(r.by_id[x.award_id], x) for x in res["results"][:5] if x.award_id in r.by_id]
        return schemes, res["pci_monthly_sgd"]

    def _best_award(self, message: str) -> Optional[dict]:
        mine = {w for w in re.findall(r"[a-z0-9]+", message) if w not in _IGNORED}
        best, best_score = None, 0.0
        for a in self.repo.awards:
            theirs = {w for w in re.findall(r"[a-z0-9]+", a["name"].lower()) if w not in _IGNORED}
            if not theirs:
                continue
            score = len(mine & theirs) / len(theirs)
            if score > best_score:
                best, best_score = a, score
        return best if best is not None and best_score >= 0.6 else None

    def _check_one(self, a: dict, profile: StudentProfile) -> MatchResult:
        r = self.repo
        pci = compute_pci(profile)
        return evaluate(
            a, profile, pci, r.programme_clusters, r.moe_tiers,
            student_tier(profile, pci, r.moe_tiers), merge_rules(r.ranking_rules),
        ).result

    # ---------- the reply ----------
    def reply(self, raw_message: str, given: Optional[StudentProfile]) -> dict[str, Any]:
        original = raw_message.strip()[:MAX_MESSAGE]
        message = original.lower()
        profile = given or StudentProfile()
        income = None
        household_size = None

        def answer(text: str, **extra: Any) -> dict[str, Any]:
            return {"reply": text, "profile": profile.model_dump(), "schemes": [], "pci_monthly_sgd": None,
                    "suggestions": [], **extra}

        # A question about one award ("tell me about the NUS Merit Scholarship") doesn't change
        # the student's details, even if the award's name mentions a university.
        is_detail = any(k in message for k in DETAIL_KEYWORDS)

        # 1. University
        words = set(re.findall(r"\b[a-z]+\b", message))
        uni = next((u for u in UNIS if u.lower() in words), None)
        if uni and not is_detail:
            profile = profile.model_copy(update={"university": uni})

        # 2. Programme
        programme = None
        for pattern in _PROGRAMME_PATTERNS:
            m = re.search(pattern, original, re.IGNORECASE)
            if m:
                programme = _strip(m.group(1))
                break
        # Waiting for a programme and the student just typed its name.
        is_numeric_answer = bool(
            re.fullmatch(
                r"\s*\$?\s*[\d,]+(?:\.\d+)?\s*(?:sgd)?\s*",
                original,
                re.IGNORECASE,
            )
        )

        if (
            not programme
            and profile.university
            and not uni
            and not profile.programme
            and profile.monthly_household_income_sgd is not None
            and profile.household_size is not None
            and not is_numeric_answer
            and not any(w in message for w in _TOPIC_WORDS)
            and not message.startswith(("what ", "how ", "why ", "can ", "do "))
        ):
            programme = _strip(original)

        if programme and not is_detail:
            profile = profile.model_copy(update={"programme": programme[:200]})

                # 2. Monthly household income
        income = None
        if (
            profile.university
            and profile.monthly_household_income_sgd is None
            and income is None
            and not uni
            and not is_detail
        ):
            # Accept answers like 4000, $4,000, or 4000 SGD
            m = re.search(r"^\s*\$?\s*([\d,]+(?:\.\d+)?)\s*(?:sgd)?\s*$", original, re.IGNORECASE)
            if m:
                income = float(m.group(1).replace(",", ""))
                if income >= 0:
                    profile = profile.model_copy(
                        update={"monthly_household_income_sgd": income}
                    )

        # 3. Household size
        household_size = None

        if (
            profile.university
            and profile.monthly_household_income_sgd is not None
            and profile.household_size is None
            and income is None
            and not uni
            and not is_detail
        ):
            m = re.search(r"^\s*(\d+)\s*$", original)

            if m:
                household_size = int(m.group(1))

                if household_size > 0:
                    profile = profile.model_copy(
                        update={"household_size": household_size}
                    )
                # 3. Greeting
                if any(w in message.split() for w in ["hello", "hi", "hey", "start"]):
                    return answer(
                        "Hello! I'm Scholaria, your financial assistance assistant. "
                        "I can help you discover suitable scholarships, bursaries and grants.",
                        suggestions=START,
                    )

        # 4. One award by name
        if is_detail:
            best = self._best_award(message)
            if best is None:
                return answer(
                    "I couldn't identify that specific scheme in our database. Could you provide its name?",
                    suggestions=["Show me available scholarships", "Show me available bursaries"],
                )
            return answer(
                f"Here's what we have on {best['name']}:\n\n" + "\n".join(award_facts(best))
                + "\n\nOpen the award page for who can apply and how to apply.",
                schemes=[scheme(best, self._check_one(best, profile))],
                suggestions=["What documents do I need?", "Show me other scholarships", "Find bursaries for me"],
            )

        # 5. Profile details given: ask for what's missing, then match
        if uni or programme or income is not None or household_size is not None:

            if not profile.university:
                return answer(
                    "Which university are you studying at?",
                    suggestions=[f"I'm studying at {u}" for u in UNIS],
                )

            if profile.monthly_household_income_sgd is None:
                return answer(
                    f"Great! You're studying at {profile.university}. "
                    "What is your total monthly household income in SGD?"
                )

            if profile.household_size is None:
                return answer(
                    "How many people are there in your household, including yourself?"
                )

            if not profile.programme:
                return answer(
                    f"Thanks! Your monthly household income is "
                    f"S${profile.monthly_household_income_sgd:,.2f} and your "
                    f"household size is {profile.household_size}. "
                    f"Your monthly household per capita income (PCI) is "
                    f"S${profile.monthly_household_income_sgd / profile.household_size:,.2f}. "
                    "What programme are you enrolled in?"
                )

            schemes, pci = self._top_five(profile)

            return answer(
                f"I found {len(schemes)} relevant schemes based on your current profile. "
                "Here are your results.",
                schemes=schemes,
                pci_monthly_sgd=pci,
                suggestions=AFTER,
            )

        # 6. Financial assistance question
        if any(k in message for k in _MONEY_WORDS):
            if not profile.university:
                return answer(
                    "I'd be happy to help! First, which university are you studying at?",
                    suggestions=[f"I'm studying at {u}" for u in UNIS],
                )
            if profile.monthly_household_income_sgd is None:
                return answer(
                    "What is your total monthly household income in SGD?"
                )

            if profile.household_size is None:
                return answer(
                    "How many people are there in your household, including yourself?"
                )

            if not profile.programme:
                return answer(
                    f"What programme are you enrolled in at {profile.university}?"
                )
            schemes, pci = self._top_five(profile)
            return answer(
                f"I found {len(schemes)} relevant schemes based on your current profile. Here are your results.",
                schemes=schemes, pci_monthly_sgd=pci, suggestions=AFTER,
            )

        # 7. Fallback
        return answer(
            "I can help you find scholarships, bursaries and grants. "
            "Try asking me about financial assistance or available schemes.",
            suggestions=START,
        )
