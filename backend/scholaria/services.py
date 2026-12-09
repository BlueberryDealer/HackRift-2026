"""The service layer: what the API does, without HTTP. Each service gets its collaborators injected
(an AwardRepository, an Advisor), so tests and CI can swap in other data or a fake AI."""
from __future__ import annotations

from typing import Optional

from .ai.reranker import Advisor
from .data import AwardRepository
from .models import MatchResponse, StudentProfile
from .rules.evaluator import match


class MatchService:
    """Rules decide eligibility and order; then (if asked) the Advisor explains the top picks."""

    def __init__(self, repo: AwardRepository, advisor: Advisor):
        self.repo, self.advisor = repo, advisor

    def match(self, profile: StudentProfile, ai: bool = True) -> MatchResponse:
        r = self.repo
        res = match(profile, r.awards, r.programme_clusters, r.moe_tiers, r.ranking_rules)
        info = None
        if ai:
            # res["awards"] has the amounts worked out for this student (e.g. HECB's tier amount), so the
            # AI quotes the same figure as the card.
            results, info = self.advisor.review(profile, res["pci_monthly_sgd"], res["results"], {**r.by_id, **res["awards"]})
            if info.demoted:
                res["counts"]["likely_meets"] -= info.demoted
                res["counts"]["needs_info"] += info.demoted
            res["results"] = results
        return MatchResponse(**res, ai=info)

    def award(self, award_id: str) -> Optional[dict]:
        return self.repo.get(award_id)
