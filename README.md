# Scholaria

> Find the financial aid you actually qualify for, across every Singapore autonomous university, in one page and under two minutes.

**Demo video:** TODO (link) · **Live demo:** TODO (link, if hosted) · **Docs:** [docs/DOCS.md](docs/DOCS.md) · **Spec:** [docs/spec.md](docs/spec.md) · **Plan:** [docs/execution-plan.md](docs/execution-plan.md)

**Feature freeze: Wed 9 Dec 2026, 9 PM. Submission: Thu 10 Dec 2026.**

## The problem

Singapore's autonomous universities (NUS, NTU, SMU, SUTD, SIT, SUSS) offer 2,000+ scholarships, bursaries and grants. SIT alone lists about 330-350. Each has its own criteria, deadlines and bonds, spread across separate pages. Existing sites (BrightSparks, ScholarshipGuide, uni portals) are listings you have to search and read yourself, so students who need aid most often miss awards they qualify for.

TODO: one line of evidence from our student survey (e.g. "X of Y students surveyed didn't know they qualified for ...").

## What it does

1. **One page, no sign-up.** Enter uni, course/cluster, year of study, citizenship, household income and household size. Race is optional and only used for community bursaries.
2. **Per capita income (PCI)** is calculated for you (monthly household income / household size).
3. **Deterministic eligibility rules** mark every award as *likely meets*, *needs info* or *does not meet*.
4. **A transparent scoring formula** (fit, amount, deadline, bond) ranks your **top 5**. No LLM is involved in ranking.
5. **Advisor agent** explains each pick in plain language, cites the source page and flags bonds.
6. **Application Coach** gives a document checklist, deadlines, and essay angles with feedback.
7. *(Stretch)* **Stacking advisor + knowledge graph** shows which awards can be combined.
8. *(Optional)* Email me my results.

Every result links back to the official source. Unknown is never shown as eligible, and the award provider makes the final decision.

## Quickstart

> TODO: the app is not built yet. The commands below are the target setup for judges; update them once `backend/` and `frontend/` exist.

**Prerequisites:** Docker (or Python 3.11+ and Node 20+), an Anthropic API key.

```bash
git clone TODO-repo-url && cd TODO-repo-name
cp .env.example .env          # add ANTHROPIC_API_KEY (and TYPESAFE_API_KEY for the Jev guardrail)
docker compose up             # frontend http://localhost:3000, API http://localhost:8000
```

Seed data (`data/awards.db`) will be included, so no scraping is needed to try the app.

<details open><summary>Without Docker (works today)</summary>

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate   macOS/Linux: source .venv/bin/activate

# backend (from the repo root)
pip install -r backend/requirements.txt
uvicorn scholaria.api:app --app-dir backend --reload --port 8000
# frontend (new terminal)
cd frontend && npm install && BACKEND_URL=http://localhost:8000 npm run dev
```

Without `BACKEND_URL` (or if the backend is down) the frontend uses its built-in matcher: same rules, no AI. See [backend/README.md](backend/README.md).
</details>

### Environment variables (`.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Advisor, Coach, and messy-page extraction in the pipeline |
| `TYPESAFE_API_KEY` | Recommended | TypeSafe AI's Jev model: guardrail on the student's notes and the AI's explanations (without it they show a disclaimer), and typed field classification in the pipeline |
| `MODEL` | No | Defaults to `claude-sonnet-5-5` |
| `BACKEND_URL` | No | Frontend only (`frontend/.env.local` or the shell): where the Next.js `/api/match` route forwards to |
| `RERANK_PER_TAB`, `RERANK_EFFORT`, `AI_ENABLED`, `GUARDRAIL` | No | Claude rerank settings, see `backend/README.md` |
| `DB_PATH` | No | Defaults to `data/awards.db` |
| TODO | | Email results (if built) |

Never commit `.env`. It is git-ignored.

### Rebuilding the data (optional)

```bash
TODO: python -m pipeline.extract --uni sit   # fetch + extract + classify into SQLite
```

The SIT pilot fetcher already exists. Run it only after SIT's terms and robots.txt have been checked:

```bash
pip install requests beautifulsoup4
python scripts/pilot_scrape.py --terms-reviewed
```

## Tech stack

| Part | Choice |
|---|---|
| Frontend | Next.js (single page) |
| Backend | Python, FastAPI, Pydantic |
| Data | SQLite (`data/awards.db`), no hosted DB |
| Eligibility | Deterministic rules engine (no LLM); MOE AY2026 bursary tiers for need-based awards |
| Ranking | Rule-based points from `data/ranking_rules.json` (fit, amount, bond, deadline, merit); each result lists the rules behind its rank. One Claude call explains the top 5 of each tab but doesn't reorder them (`AI_REORDER=1` to compare). Try weights with `python scripts/compare_ranking.py` |
| Agents | Claude Sonnet 5.5 (`claude-sonnet-5-5`) with Pydantic structured outputs |
| Extraction | Claude for messy pages; TypeSafe AI Jev for typed field classification with confidence (Claude fallback) |
| Graph (stretch) | NetworkX, built from SQLite |

## Project structure

```
docs/spec.md              product and data spec
docs/execution-plan.md    timeline, roles, demo script
docs/DOCS.md              submission documentation (decisions, architecture, next steps)
scripts/pilot_scrape.py   polite SIT pilot fetcher (run only after checking terms)
data/sit_sample.json      4 hand-made sample records (needs_review), current schema
tests/cases/              hand-written test cases (expected answers written before running)

To build:
backend/
  app/           FastAPI routes
  schema.py      shared Pydantic models (data contract in docs/spec.md §5)
  rules/         deterministic eligibility rules + PCI
  ranking/       weighted scoring formula
  agents/        Advisor, Coach (+ Stacking)
pipeline/        fetch + extraction + classification with per-field confidence
frontend/        Next.js app (draft running on JSON + mock matcher, see frontend/README.md)
data/awards.db   SQLite seed data
```

## Data conventions (read before touching `data/`)

- `null` = **unknown**, never "no restriction".
- `["ANY"]` = the source **explicitly** says no restriction (e.g. all nationalities).
- Money is a structured `amount` object: `{"value": 5000, "currency": "SGD", "basis": "per_year"}`. `value` may be `null` when the source gives no fixed figure; `note` keeps the source wording.
- Eligibility rules that combine conditions use a rule tree with `all` (AND) / `any` (OR). See `docs/spec.md` §5.
- Every record keeps `source_url`, `source_retrieved_at`, `review_status` (`needs_review` → `approved`) and `warnings` for stale dates or vague criteria.
- `evidence_by_field` holds a short quote from the source per field, and `confidence_by_field` the extraction confidence (0-1). Low-confidence fields are treated as unknown ("needs info").
- Don't commit full copies of award pages. Raw fetched text goes in `data/raw/`, which is git-ignored.

## Tests

Hand-written cases live in [`tests/cases/`](tests/cases/README.md). Write the expected answer **before** running the code.

```bash
cd frontend && npm test       # mock matcher tests (Vitest): unknowns, nationality, ranking
pytest backend/tests          # rules engine, parity with the frontend matcher, MOE tiers, mocked Claude step
```

## Working together

- Each person works on their own branch: `feature/daryl`, `feature/derrick`, `feature/jordan`, `feature/mowli`, `feature/russell`.
- Pull `main` often, keep PRs small, and open a PR into `main` when something works.
- Don't change the shared schema (`backend/schema.py`, `docs/spec.md` §5) without telling the team; everything depends on it.
- Never commit `.env`, API keys or real student data. Use synthetic profiles only.

## Team

| Name | Role |
|---|---|
| Daryl | TODO |
| Derrick | TODO |
| Jordan | TODO |
| Mowli | TODO |
| Russell | TODO |

<!-- TODO: confirm names and roles -->

Built for HackRift 2026, Singapore.
