<div align="center">

<img src="frontend/public/brand/scholaria-icon.png" alt="" width="72" />

# Scholaria

**Find the financial aid you actually qualify for, across Singapore's six autonomous universities, in one page and under two minutes.**

[**Live demo**](https://scholaria-sg.vercel.app/) · [**Demo video**](https://youtu.be/w8fSIrtg0WQ) · [**Pitch deck**](slides/Scholaria-pitch-deck.pdf) · [**Project docs**](docs/DOCS.md) · [API health](https://scholaria-api.vercel.app/health)

HackRift 2026, Singapore · Team **ByteMe 2.0**

</div>

![Scholaria landing page](docs/img/hero.png)

> **Try it in 30 seconds:** open [the checker with the demo student](https://scholaria-sg.vercel.app/check?demo=1), click **Fill demo student**, then **Show my matches**. No sign-up, nothing stored.

> Scholaria is a student project, not affiliated with any university or MOE. Results show whether you *likely* meet an award's published criteria; the provider makes the final decision. Always check the official page.

**Contents:** [Problem](#1-the-problem) · [Solution](#2-our-solution) · [How it works](#3-how-it-works) · [What's different](#4-whats-different) · [Evidence](#5-evidence-it-works) · [Run it](#6-run-it-locally) · [Tech stack](#7-tech-stack) · [Structure](#8-project-structure) · [Next steps](#9-limits-and-next-steps) · [Team](#team)

## 1. The problem

Financial aid in Singapore's universities is easy to miss. It is spread across hundreds of separate pages: each university lists its own awards, donors add their own conditions, and national schemes (MOE, MENDAKI, SINDA) sit somewhere else again. To find out what you qualify for, you have to open every page, read the criteria, and work out your per capita income yourself. Listing sites (BrightSparks, ScholarshipGuide, university portals) only collect the pages; you still do all the reading.

What we found while collecting the data (`data/`, collected 8 Oct to 9 Dec 2026):

- **916 awards** from six universities plus national schemes. **SIT alone lists 317.**
- Only **498 of 916** give a dollar amount, and only **18** publish an application deadline.
- 330 are scholarships, mostly judged on merit, and 288 of 457 bursaries state no income limit. The rules are often vague, so a student can't tell at a glance whether an award is worth applying for.

The students who need aid most are the least likely to have time to read 300 pages.

From our student survey (5 students so far, Dec 2026):
- **3 of 5 aren't sure they got everything they qualified for.** One found out about a scholarship they met the criteria for only after it closed; two still don't know.
- **2 of 5 found at least one award only because a senior or coursemate sent them the link.** One gave up after 40 minutes because they couldn't work out how to count household income.
- **3 of 5 said a one-page checker would help**, especially one that shows which awards are still open, what documents to prepare, and needs no account.

## 2. Our solution

One page, no account. A student enters their university, programme, year, citizenship and household income; Scholaria checks every award's published rules, ranks a **top 5** in each tab, explains each pick, and tells them what to prepare.

| 1. Tell us about you | 2. Get your top 5, with reasons |
|---|---|
| ![The one-page form with the demo student](docs/img/check.png) | ![Results: top 5 bursaries and grants with the Stacking Advisor](docs/img/results.png) |
| **3. See the rules and how to apply** | **4. Or browse every award** |
| ![Award page: who can apply, with the Application Coach](docs/img/award.png) | ![Browse and filter all 916 awards](docs/img/browse.png) |

### Features

1. **One page, no sign-up.** Enter your university, programme, year, citizenship, study mode, household income and household size. Optional questions (race, gender, first degree, housing) only matter for the few awards that use them.
2. **Per capita income** is worked out for you, and need-based awards are checked against the **MOE AY2026 bursary tiers**.
3. **Fixed eligibility rules** sort every award into *likely meets*, *needs more info* or *doesn't meet*. Unknown is never shown as eligible.
4. **Rule-based ranking** gives your **top 5** in each tab (bursaries & grants, scholarships). Every card says why it ranks where it does ("Only for your programme +12", "2-year bond −10").
5. **Award pages** show each rule with the quote from the official page it came from, plus a document checklist and timing advice.
6. **AI Advisor and Coach (optional).** With an API key, one Claude call writes a plain-language reason for each top pick, judges soft criteria, and writes an application plan (documents, essay angles, next step). TypeSafe AI's Jev checks that text before students see it. The AI never decides eligibility or order.
7. **Save my plan**: one click prints or saves a PDF of your top picks in both tabs, what to confirm, a combined document checklist and every official link. Nothing is stored.
8. **Browse all awards** at `/awards`: search all 916 by name, provider or course, and filter by university, type, published amount, open deadline or no bond. No personal details needed.
9. **Ask Scholaria** at `/chat`: a rule-based chat (no AI) that asks for your university and programme and shows matching awards, or answers "tell me about…" questions about one award.

Every result links to the official source. The award provider makes the final decision.

## 3. How it works

![How it works: profile, rules, top 5, then the Advisor, Coach and Stacking Advisor](docs/img/how-it-works.png)

**Rules decide, AI explains.** Eligibility and order come from fixed rules and a points file anyone can read. Claude only explains the top picks and writes the application plan, and code checks everything it writes.

**Orchestration:** a sequential pipeline: profile cleaning → eligibility rules → points ranking → one Claude call → Jev check → code validation. "Scholaria Advisor", "Application Coach" and "Stacking Advisor" are labels for parts of one flow: the first two come from a **single** Claude call with a Pydantic structured output (`backend/scholaria/ai/reranker.py`); the Stacking Advisor and the chat are rules only.

### Architecture

```mermaid
flowchart LR
  subgraph Offline["Offline data pipeline"]
    P[Official award pages] --> X[Claude extraction<br/>Pydantic schema]
    X --> V{Per-field confidence<br/>+ source quote}
    V --> D[(data/*_awards.json<br/>916 awards)]
    PT[Merge-safe patches] --> D
  end
  subgraph App["Live app, one request"]
    U[One-page form] --> FE[Next.js site]
    FE --> API[FastAPI /api/match]
    FE -. backend down .-> MM[Built-in matcher<br/>same rules]
    API --> R[Eligibility rules<br/>+ MOE tiers]
    D --> R
    R --> RK[Points ranking<br/>ranking_rules.json]
    RK --> T5[Top 5 per tab]
    T5 --> AI[Claude Sonnet 5.5<br/>Advisor + Coach, one call]
    AI --> JV[Jev checks the AI text]
    JV --> VAL[Code checks IDs + quotes]
    VAL --> FE
  end
```

### One search, end to end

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

More detail (AI design, guardrails, data pipeline, key decisions): [docs/DOCS.md](docs/DOCS.md).

## 4. What's different

- **Honest by design.** Three outcomes, not two. If a rule isn't clear on the source page, the award is "needs more info", never a match. Merit-based awards are always "needs more info" because the provider decides.
- **Explains its own ranking.** Ranking is points from [`data/ranking_rules.json`](data/ranking_rules.json), a file anyone can read and change. Each card lists the rules that moved it up or down.
- **AI explains, rules decide.** Claude only writes explanations. It can move an award *down* to "needs more info", and only when it quotes a rule that code then finds word for word in the award's stored evidence. It can never mark an award eligible.
- **Evidence for every field.** Each award field keeps a quote from the official page and a confidence score; low-confidence fields count as unknown.
- **Private.** No account, nothing stored, and your income never goes in a URL. Race, gender and raw income are never sent to the AI.

## 5. Evidence it works

- **207 automated tests, run by GitHub Actions on every push and PR** ([.github/workflows/ci.yml](.github/workflows/ci.yml)): 93 backend (rules, MOE tiers, ranking, the AI step with a mocked model, guardrail, resilience), 93 frontend unit tests (including a full `tsc` typecheck and the API routes' fallbacks), and 21 Playwright end-to-end tests run twice: once with the backend down and once with the backend and offline AI stand-ins. No API keys are used in CI.
- **Blind test against an independent answer key** ([docs/blind-test.md](docs/blind-test.md)): 30 fictional students, 5 per university, each with an edge case. The expected awards were researched from official pages only, never from our data. Scholaria's top 5 now contains **68 of 117 expected awards (58%, up from 32%)** with **3 borderline wrong picks (down from 13)**. Most remaining misses are awards not yet in our data.
- **Accuracy spot check** ([docs/spot_check.md](docs/spot_check.md)): 20 random awards checked by hand against their official pages. **105 of 116 checkable fields match (91%)**; only 1 was wrong (the page had changed). Most errors are blanks, which show as "needs more info", never a false match. All of them are now fixed, and a follow-up re-read of every SUTD page filled 54 missing amounts and 32 income limits.
- **Parity test**: the frontend matcher (TypeScript) and the backend (Python) must give the same status, score and reasons for every award × 120 varied student profiles, plus 46 odd profiles (negative income, household of 0, GPA above its scale, wrong types), 38 malformed award records and 13 chat messages. It runs on the current data every time.
- **Merge-safe data patches** in [`data/patches/`](data/patches/): they only fill empty fields, never overwrite a checked value, validate every record, and change nothing when run twice.
- **Graceful fallback**: without the backend or an API key, the site still works with the same rules, just without AI text. Odd answers are cleaned rather than rejected, bad award records are repaired or skipped at load time, a slow or failing Claude or Jev call falls back to the rules' ranking, and every page has an error boundary ([docs/hardening.md](docs/hardening.md)).

## 6. Run it locally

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

If the backend is down, the frontend falls back to its built-in matcher. See [backend/README.md](backend/README.md).
</details>

<details><summary>Deploy (Vercel)</summary>

Two Vercel projects from this repo: the FastAPI backend (Root Directory = repo root, `ANTHROPIC_API_KEY` and `TYPESAFE_API_KEY`) and the site (Root Directory = `frontend`, `BACKEND_URL` = the backend's URL). Full steps and settings: [docs/deploy.md](docs/deploy.md).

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

## 7. Tech stack

| Part | Choice |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, Tailwind v4; landing page built with the taste-skill kit |
| Backend | Python, FastAPI, Pydantic |
| Data | Award JSON in `data/` (one file per university), loaded into SQLite (`data/awards.db`) for the pipeline |
| Eligibility | Fixed rules engine, no LLM; MOE AY2026 bursary tiers for need-based awards |
| Ranking | Points from `data/ranking_rules.json`; the same maths in `frontend/lib/ranking.ts` and `backend/scholaria/rules/ranking.py` |
| AI | Claude Sonnet 5.5 (`claude-sonnet-5-5`) with Pydantic structured outputs: one call per search, cached; explains only. TypeSafe AI Jev checks the student's notes before Claude and Claude's text before the student |
| Orchestration | Sequential pipeline (rules → ranking → one Claude call → Jev check → code validation) |
| Extraction | Claude for messy pages plus a typed field cross-check with confidence (optional Jev slot, not used for the shipped data) |

## 8. Project structure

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

## 9. Limits and next steps

- **Limits:** merit, interviews and essays are judged by the provider, so those awards stay "needs more info". Many records have no published amount or deadline. The data is a snapshot (collected 8 Oct to 9 Dec 2026).
- **Next:** polytechnics and ITE; deadline reminder emails; Supabase (Postgres + auth) for saved profiles and an admin page where aid offices edit their own records; a way for financial aid offices to correct their own records through the patch files; a fuller stacking advisor (which combination of awards pays most).
- **Running cost:** the rules run on our own server; the AI step is one cached Claude call per search and is optional.

## 10. Data conventions (read before touching `data/`)

- `null` = **unknown**, never "no restriction". `["ANY"]` = the source **explicitly** says no restriction.
- Money is an `amount` object: `{"value": 5000, "currency": "SGD", "basis": "per_year"}`; `value` may be `null`, and `note` keeps the source wording.
- Rules that combine conditions use a tree with `all` (AND) / `any` (OR). See `docs/spec.md` §5.
- Every record keeps `source_url`, `source_retrieved_at`, `review_status`, `warnings`, `evidence_by_field` and `confidence_by_field`.
- Fix data with a patch in `data/patches/` and `scripts/apply_field_patch.py`, not by hand.
- Don't commit copies of award pages. Raw fetched text goes in `data/raw/`, which is git-ignored. Never commit `.env`, API keys or real student data.

## Team

Team **ByteMe 2.0**: Daryl, Derrick, Jordan, Mowli, Russell.
