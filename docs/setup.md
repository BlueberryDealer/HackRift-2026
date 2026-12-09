# Scholaria: setup and developer guide

Everything a developer needs to run, test and change Scholaria. For what Scholaria is and why, see the [README](../README.md); for design decisions, see [DOCS.md](DOCS.md).

## Run it locally

**Prerequisites:** Node 20+ and Python 3.11+. An Anthropic API key is optional (only for AI explanations).

```bash
git clone https://github.com/BlueberryDealer/HackRift-2026.git
cd HackRift-2026/frontend
npm install
npm run dev                  # http://localhost:3000
```

That's enough to try everything except the AI explanations: the frontend has the same rules built in. Open http://localhost:3000/check?demo=1 and click **Fill demo student** (the button only shows with `?demo=1`).

<details><summary>With the backend and AI explanations</summary>

```bash
# from the repo root
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env          # add ANTHROPIC_API_KEY (optional: TYPESAFE_API_KEY for the Jev guardrail)
uvicorn scholaria.api:app --app-dir backend --port 8000
```

Then start the frontend pointing at it (new terminal):

```bash
cd frontend
BACKEND_URL=http://localhost:8000 npm run dev          # macOS/Linux
$env:BACKEND_URL="http://localhost:8000"; npm run dev  # Windows PowerShell
```

If the backend is down, the frontend falls back to its built-in matcher. See [backend/README.md](../backend/README.md).
</details>

<details><summary>Deploy (Vercel)</summary>

Two Vercel projects from this repo: the FastAPI backend (Root Directory = repo root, `ANTHROPIC_API_KEY` and `TYPESAFE_API_KEY`) and the site (Root Directory = `frontend`, `BACKEND_URL` = the backend's URL). Full steps and settings: [docs/deploy.md](deploy.md).

The site also runs on its own with no environment variables: the rules, the chat and the award data are built in, so you just don't get the AI explanations.
</details>

### Environment variables (`.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | No | AI explanations on the top picks. Without it you get the rule-based explanations only |
| `TYPESAFE_API_KEY` | No | TypeSafe AI's Jev guardrail on the student's notes and the AI's text (without it the AI text carries a disclaimer) |
| `MODEL` | No | Defaults to `claude-sonnet-5-5` |
| `BACKEND_URL` | No | Frontend only: where `/api/match` forwards to |
| `RERANK_PER_TAB`, `RERANK_EFFORT`, `AI_ENABLED`, `AI_REORDER`, `GUARDRAIL` | No | AI step settings, see `backend/README.md` |

Never commit `.env`. It is git-ignored.

### Tests

```bash
cd frontend && npm test                         # Vitest, including tsc --noEmit and the API route fallbacks
pytest backend/tests                            # from the repo root; includes the parity test (needs frontend/node_modules)
cd frontend && npx playwright install chromium && npm run build
npm run e2e                                     # Playwright with the backend down (every route must fall back)
npm run e2e:backend                             # Playwright with the backend and offline AI stand-ins (needs the Python venv active)
python scripts/compare_ranking.py --why 3       # top 5 for four synthetic students, with the points behind each pick
python scripts/spot_check_sample.py             # the 20-award sample for the accuracy spot check (docs/spot_check.md)
```

## Project structure

```
frontend/
  public/home.html          landing page (served at /)
  app/check, app/results    the form and results pages
  app/awards                browse and search every award; [id] is the award page with evidence
  app/chat                  Ask Scholaria, the rule-based chat (lib/chat.ts mirrors the backend's)
  app/api/                  /api/match (forwards to the backend, else the built-in matcher), awards, stats
  app/error.tsx, not-found  error boundary and not-found page
  lib/mockMatch.ts          built-in rules engine (mirrors the backend)
  lib/profile.ts            cleans a profile (mirrors backend/scholaria/profile.py)
  lib/awardData.ts          repairs award records at load (mirrors backend/scholaria/normalise.py)
  lib/api.ts, useMatch.ts   client calls with timeouts, safe tab storage, the two-step results loader
  e2e/                      Playwright end-to-end and regression tests
  lib/ranking.ts            rule-based ranking
backend/scholaria/
  api.py                    FastAPI routes only; services injected as dependencies
  services.py, chat.py      MatchService and ChatService (the work, without HTTP)
  data.py                   AwardRepository: loads and repairs data/ (normalise.py)
  profile.py                cleans a profile: odd values become "not given", never a 422
  rules/                    eligibility evaluator, MOE tiers, ranking
  ai/                       Advisor (Claude explanation step), Jev guardrail, offline fakes for CI
data/
  *_awards.json             award records, one file per university
  ranking_rules.json        ranking points
  moe_bursary_tiers.json    MOE AY2026 tiers
  patches/                  merge-safe data fixes
scripts/                    extraction, patching, ranking comparison
docs/                       spec, execution plan, submission docs
```

## One search, end to end

```mermaid
sequenceDiagram
  participant S as Student
  participant W as Next.js site
  participant A as FastAPI
  participant C as Claude
  participant J as Jev
  S->>W: Fill the form (kept in this tab only)
  W->>A: POST /api/match?ai=0
  A-->>W: Rules result + top 5 (under 1 s)
  W-->>S: Results shown straight away
  W->>A: POST /api/match?ai=1
  A->>J: Screen the student's free-text notes
  A->>C: One structured call over the top 5 of each tab
  C-->>A: Reasons, soft criteria, Coach plans (Pydantic)
  A->>J: Check everything Claude wrote
  A->>A: Drop unknown IDs, verify quotes, never promote a status
  A-->>W: Explanations
  W-->>S: AI text replaces the rule-only text
```

## Testing and quality checks

- **207 automated tests, run by GitHub Actions on every push and PR** ([.github/workflows/ci.yml](../.github/workflows/ci.yml)): 93 backend (rules, MOE tiers, ranking, the AI step with a mocked model, guardrail, resilience), 93 frontend unit tests (including a full `tsc` typecheck and the API routes' fallbacks), and 21 Playwright end-to-end tests run twice: once with the backend down and once with the backend and offline AI stand-ins. No API keys are used in CI.
- **Blind test against an independent answer key** ([docs/blind-test.md](blind-test.md)): 30 fictional students, 5 per university, each with an edge case. The expected awards were researched from official pages only, never from our data. Scholaria's top 5 now contains **68 of 117 expected awards (58%, up from 32%)** with **3 borderline wrong picks (down from 13)**. Most remaining misses are awards not yet in our data.
- **Accuracy spot check** ([docs/spot_check.md](spot_check.md)): 20 random awards checked by hand against their official pages. **105 of 116 checkable fields match (91%)**; only 1 was wrong (the page had changed). Most errors are blanks, which show as "needs more info", never a false match. All of them are now fixed, and a follow-up re-read of every SUTD page filled 54 missing amounts and 32 income limits.
- **Parity test**: the frontend matcher (TypeScript) and the backend (Python) must give the same status, score and reasons for every award × 120 varied student profiles, plus 46 odd profiles (negative income, household of 0, GPA above its scale, wrong types), 38 malformed award records and 13 chat messages. It runs on the current data every time.
- **Merge-safe data patches** in [`data/patches/`](../data/patches/): they only fill empty fields, never overwrite a checked value, validate every record, and change nothing when run twice.
- **Graceful fallback**: without the backend or an API key, the site still works with the same rules, just without AI text. Odd answers are cleaned rather than rejected, bad award records are repaired or skipped at load time, a slow or failing Claude or Jev call falls back to the rules' ranking, and every page has an error boundary ([docs/hardening.md](hardening.md)).

## Data conventions

- `null` = **unknown**, never "no restriction". `["ANY"]` = the source **explicitly** says no restriction.
- Money is an `amount` object: `{"value": 5000, "currency": "SGD", "basis": "per_year"}`; `value` may be `null`, and `note` keeps the source wording.
- Rules that combine conditions use a tree with `all` (AND) / `any` (OR). See `docs/spec.md` §5.
- Every record keeps `source_url`, `source_retrieved_at`, `review_status`, `warnings`, `evidence_by_field` and `confidence_by_field`.
- Fix data with a patch in `data/patches/` and `scripts/apply_field_patch.py`, not by hand.
- Don't commit copies of award pages. Raw fetched text goes in `data/raw/`, which is git-ignored. Never commit `.env`, API keys or real student data.
