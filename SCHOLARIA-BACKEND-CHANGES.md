# Scholaria backend + AI rerank (8 Dec 2026)

Base: feature/mowli at bb7e267. Includes the course-cluster patch (scholaria-cluster-check-patch.zip),
so you can apply this zip with or without that one first.

## What's new
- backend/ (FastAPI): POST /api/match, GET /api/awards/{id}, GET /api/stats, GET /health.
- Rules engine in Python = port of frontend/lib/mockMatch.ts. Same result as the TS matcher, award by
  award (status, score, reasons), on 80 varied profiles over all 515 awards (backend/tests/test_parity.py).
- Generic: hard rules are data (eligibility rule tree, flat fields via one FLAT_CRITERIA table, field registry).
- Claude step (claude-sonnet-5-5, Pydantic structured output, one call over the top 20):
  judges soft criteria, reorders within each status, writes a reason per pick, re-reads stored evidence
  for missed hard rules. Code drops unknown/duplicate ids, never promotes, and only demotes
  likely meets -> needs info when Claude's quote is found in that award's evidence (Mowli's choice).
  Cached by profile hash. No key / error / refusal -> formula ranking with a note.
- Optional Jev guardrail hook (GUARDRAIL=jev), off by default.
- MOE AY2026 bursary tiers (data/moe_bursary_tiers.json, shared by both sides): student's tier shown on
  results with the MOE source; need-based awards with no stated cap pass inside a tier, are needs info
  above tier 4 or with income blank; lower tier ranks higher among them. Explicit caps unchanged.
- Frontend: /api/match forwards to BACKEND_URL (falls back to the mock matcher), results page shows the
  rules ranking at once then the AI ranking with a reason per card, Advisor panel shows soft-criteria
  verdicts, new optional "Anything else about you" box (only the AI reads it; never affects eligibility).

## Behaviour changes to check
- Need-based awards with no stated income limit (286 records) now need household income to be
  "likely meets" (unknown is never likely), and are needs info for students above the MOE tiers.
- Race, gender and raw income are never sent to Claude.
