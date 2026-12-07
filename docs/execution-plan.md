# OpenDoors AI — execution plan (Mon 7 Dec → submit Thu 10 Dec, team of 5)

## Context
The repo holds the full spec (`docs/spec.md`), a 4-record hand-made dataset (`data/sit_sample.json`) and a scraper baseline (`scripts/pilot_scrape.py`). The spec is written for "24–48h" and is broader than a 5-person team can finish well by Thursday. This plan turns it into a day-by-day build with owners, cuts, and a demo-first gate so you always have something submittable.

**Core principle:** the winning demo is *explainable matching with honest unknowns and sources*, not the scraper. Build the dataset by the fastest permitted route, then spend most effort on matching + UI + pitch.

## Decisions (recommended defaults — change at kickoff if the team disagrees)
- **Stack (confirmed):** FastAPI (Python) + Next.js frontend, SQLite or a JSON file for data (no hosted DB).
- **LLM (decided): Claude API**, model `claude-sonnet-5-5`, called from `backend/extract.py` with tool use so output is forced into the Pydantic schema (per-field evidence snippet, null when not stated; prompt rules from `docs/spec.md` §6.5). Key in `ANTHROPIC_API_KEY` env var, never committed. Cost for ~30 pages is well under a few dollars.
  - Used for: (1) extracting award records from page text → `data/awards.json`, reviewed by the data lead; (2) a short plain-English "why this matches" explanation generated from the *deterministic* match result. The LLM never decides eligibility, and no student profile data beyond the match result is sent to it.
  - Cache extraction outputs to disk so the demo never depends on a live call; keep templated explanations as a fallback if the API is slow or down.
  - Stretch (Wed, if time): live "paste a new award page → extract" button in the demo.
  - Get one team API key set up tonight (Anthropic Console) so extraction can start Tuesday morning.
- **Dataset size target:** 25–30 reviewed records (not 50). 10 is the floor for the demo.
- **Cut from scope:** weekly refresh, pgvector/semantic ranking, other universities, user accounts, deployment beyond one hosted URL, PDF table extraction (only if a key award needs it).

## Roles (5 people)
1. **Data lead** — check SIT robots/terms, run `pilot_scrape.py`, collect page text, hand-label 10-page gold set, review every record before it ships.
2. **Extraction engineer** — `backend/schema.py` (Pydantic, from the data contract in `docs/spec.md` §5) + `backend/extract.py` (LLM tool-use extraction with per-field evidence, null = unknown) + accuracy script vs gold set.
3. **Matching/backend engineer** — `backend/match.py` (three-valued rules: meets / doesn't meet / needs info; PCI calc; deadline status) + `backend/api.py` (FastAPI: `GET /awards`, `POST /match`) + `tests/`.
4. **Frontend engineer** — profile form → results page (three groups: likely eligible / needs more info / not eligible), award detail with source link, evidence, warnings, deadline badge (open / closed / unknown / stale).
5. **Product & pitch** — user research (3–5 SIT students, 10-min chats Mon/Tue), synthetic demo profiles, pitch deck, demo script, evaluation write-up (`docs/evaluation.md`), README; floats to help QA.

## Timeline
**Mon 7 Dec (today, evening) — kickoff, ~2h**
- Agree stack, LLM, roles. Repo is set up (see README); each person works on their `feature/<name>` branch.
- Freeze the schema (one shared Pydantic model) — every role depends on it. Start from fields already in `sit_sample.json` and add `evidence_by_field`, `review_status`, `warnings`, deadline fields.
- Data lead checks robots.txt/terms and decides: scrape (run pilot) or manual copy of page text.

**Tue 8 Dec — build in parallel**
- Data: fetch/collect 25–30 award pages (scholarships + bursaries), label 10-page gold set.
- Extraction: run LLM extraction on all pages; output to `data/awards.json`; measure field accuracy vs gold set.
- Matching: rules engine + 10 synthetic-profile tests (boundary PCI S$1000, OR rules, missing income, wrong programme, expired deadline). Stub API with `sit_sample.json` so frontend isn't blocked.
- Frontend: build against the stub API.
- Pitch: interviews, problem slide, competitor check (existing SIT pages / directories).
- **End-of-day gate:** profile in → ranked results out, end to end, even with 4 records.

**Wed 9 Dec — integrate & harden**
- Swap in reviewed dataset; data lead signs off each record (`review_status: approved`).
- Add Claude-generated explanation text (cached, template fallback) + "what's missing" checklist per award.
- Edge cases visible in UI: stale July 2022 date flagged, closed Jul–Aug 2026 window shown as closed, subjective merit shown as "review required".
- Deploy one URL (e.g. Render/Railway for API, Vercel for frontend) — or run locally for demo if deploy fights you.
- Evening: full demo rehearsal, record backup video.
- **Feature freeze at 9 PM Wed.**

**Thu 10 Dec — polish & submit**
- Bug fixes only, final evaluation numbers in deck, README with setup + limitations, submit early (aim ≥3h before deadline).

## Demo script (from `docs/spec.md` §11)
Three synthetic students: ICT Software Engineering with PCI S$900 (matches SYNthesize Bursary); a student outside the programme (correctly excluded, with reason); a student with unknown income (shown as "needs info", never "eligible"). Show one award's extraction with evidence snippets and source link, and the stale-date warning.

## Measurable claims for the pitch
Extraction field accuracy vs gold set on critical fields, coverage %, zero invented critical values, matching test pass rate, and time-to-find-awards from the user tests vs manual browsing. Only claim what was actually measured.

## Biggest risks & fallbacks
- SIT blocks scraping / unclear terms → manual copy of page text into `data/raw/`, still run LLM extraction on it.
- API key/billing not ready or extraction quality poor → curate remaining records by hand (data lead + extraction engineer) and switch explanations to templates; the app doesn't change.
- Integration slips → Tuesday-night stub gate guarantees a working skeleton; Streamlit as emergency UI.

## Verification
- `pytest tests/` passes all synthetic-profile cases, zero false "eligible" on critical rules.
- Accuracy script prints per-field accuracy vs `data/gold_labels.json`.
- Manual run-through of the 3 demo profiles in the deployed/local app before freeze.
