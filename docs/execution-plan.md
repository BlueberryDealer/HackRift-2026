# OpenDoors AI — execution plan (Mon 7 Dec → submit Thu 10 Dec, team of 5)

> Updated 7 Dec 2026 evening with the team's decisions. See `docs/spec.md` for the details behind each one.

## Context
The repo holds the spec (`docs/spec.md`), submission docs (`docs/DOCS.md`), a 4-record SIT sample in the current schema (`data/sit_sample.json`), the SIT pilot fetcher (`scripts/pilot_scrape.py`) and a test-case folder (`tests/cases/`). Organiser motto: **"Build less. Prove more."**

**Core principle:** the winning demo is *explainable top 5 with honest unknowns and sources across all six unis*. Core = form, top 5, Advisor, Coach. Stacking and the graph visual are stretch.

## Decisions (7 Dec)
- **Scope:** all Singapore autonomous unis (NUS, NTU, SMU, SUTD, SIT, SUSS), not SIT-only. This makes the extraction pipeline essential.
- **UX:** one page, no sign-up. Form: uni, course/cluster, year, citizenship, race (optional, community bursaries only), household income and size. The app computes PCI.
- **Ranking:** deterministic rules + weighted scoring formula → top 5. No LLM in eligibility or ranking.
- **Agents:** Claude Sonnet 5.5 (`claude-sonnet-5-5`) Advisor and Application Coach (core); Stacking advisor + NetworkX knowledge graph (stretch). Pydantic structured outputs; "AI picks, code validates IDs". No LangGraph needed.
- **Extraction:** Claude for messy-page extraction; TypeSafe AI's Jev model for typed field classification with confidence, behind one `FieldClassifier` interface with a Claude fallback. Low confidence → field unknown, award flagged "needs info".
- **Data:** SQLite (`data/awards.db`), not Postgres. Seed DB committed so judges can run without scraping.
- **Testing:** hand-written cases in `tests/cases/`, added progressively, expected answers written before running.
- **No GNN:** no labelled outcome data; pitched as future work.
- **Submission:** repo (readable code + setup path for judges), demo video, docs (decisions, architecture, next steps).
- **Keys:** `ANTHROPIC_API_KEY`, `TYPESAFE_API_KEY` in `.env` (git-ignored). Cache extraction outputs and Advisor responses for the demo so it never depends on a live call.

## Roles (5 people) — TODO: confirm names at kickoff
1. **Data lead** — per-uni source allowlist and terms/robots check, collect pages, spot-check extracted records, sign off `review_status`.
2. **Extraction engineer** — `backend/schema.py` (from `docs/spec.md` §5), `pipeline/` (Claude extraction, `FieldClassifier` with Jev + Claude fallback, confidence gate), load into SQLite.
3. **Rules/ranking engineer** — PCI, three-valued rules with AND/OR rule trees, scoring formula, `tests/cases/`, FastAPI `POST /match`.
4. **Frontend engineer** — one-page form → top 5 results (likely meets / needs info), award detail with source, evidence, warnings, deadline badge, Advisor and Coach panels.
5. **Agents + pitch** — Advisor and Coach prompts with structured outputs and ID validation; survey, user tries, demo video, DOCS.md. Stretch: stacking + graph.

## Timeline
**Mon 7 Dec (evening) — kickoff**
- Agree roles. Freeze the schema (`docs/spec.md` §5). API keys in everyone's local `.env`.
- Data lead starts the per-uni source table (`docs/spec.md` §3).
- Write the first 3 test cases (expected answers first).

**Tue 8 Dec — build in parallel**
- Data + extraction: pipeline on SIT sample, then one batch per other uni. Measure share of fields above the confidence threshold.
- Rules/ranking: PCI, rule trees, scoring; stub API on `data/sit_sample.json` so the frontend isn't blocked. Add test cases as each rule lands.
- Frontend: form + results against the stub.
- Agents: Advisor + Coach with Pydantic outputs and ID validation on sample records.
- Pitch: send survey, competitor check (BrightSparks, ScholarshipGuide, uni portals).
- **End-of-day gate:** form in → top 5 out → Advisor text, end to end, even on the sample data.

**Wed 9 Dec — integrate & harden**
- Load the full SQLite seed; spot-check each uni.
- Edge cases visible in UI: stale July 2022 date flagged, closed window shown as closed, subjective merit shown as "review required", low-confidence fields shown as "needs info".
- Stretch only if core is solid: Stacking advisor + graph visual, email results.
- 3-5 user tries; evening demo rehearsal; record demo video.
- **Feature freeze at 9 PM Wed.**

**Thu 10 Dec — polish & submit**
- Bug fixes only, final numbers in DOCS and README, setup path tested on a clean machine, submit early.

## Demo script
Fill the one-page form live; PCI computed; top 5 with likely meets / needs info. ICT Software Engineering student at SIT with PCI S$900 (SYNthesize Bursary in top 5); a student outside the programme (excluded with reason); income left blank ("needs info", never "eligible"); a student from another uni. Advisor explanation with source quote and bond flag; Coach checklist; stale-date warning. Stretch: stacking graph. Full shot list in `docs/DOCS.md` appendix.

## Measurable claims for the pitch
Test-case pass rate, share of extracted fields above the confidence threshold per uni, zero invented critical values on the spot-checked sample, survey numbers, and awards found / time saved in user tries. Only claim what was actually measured.

## Biggest risks & fallbacks
- A uni blocks scraping or terms are unclear → manually collect page text into `data/raw/`, still run extraction on it; reduce that uni's coverage and say so.
- Jev unavailable or slow → Claude fallback via the same interface.
- Extraction quality poor for a uni → keep only records above threshold; the rest show as "needs info".
- API down during demo → cached Advisor/Coach outputs.
- Integration slips → Tuesday-night gate guarantees a working skeleton.

## Verification
- All `tests/cases/` pass, zero false "likely meets" on critical rules.
- Manual run of the demo profiles in the local app before freeze.
- Fresh clone + README setup works on a teammate's machine.
