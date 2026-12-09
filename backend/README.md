# Scholaria backend (FastAPI)

Rules decide eligibility and order. Claude only explains (Advisor reasons + Application Coach plans, one call).

```
POST /api/match?ai=true   profile JSON (frontend/lib/types.ts StudentProfile)
  1. rules engine   scholaria/rules/   every award -> likely meets / needs info / does not meet (no LLM)
  2. rule rank      every likely meets above every needs info; then points from data/ranking_rules.json (rules/ranking.py)
  3. Claude step    scholaria/ai/      ONE batched call over the top 5 of each results tab (RERANK_PER_TAB):
                    - judges soft criteria (merit, "selected programmes", preferences) against the profile
                    - writes a reason per pick (order stays as ranked by the rules; AI_REORDER=1 lets it reorder within a tier)
                    - re-reads each award's stored evidence for hard rules the code missed
  4. code validates award ids not in the shortlist are dropped; statuses are never promoted;
                    likely meets -> needs info only if Claude's quote is found in the award's evidence
GET  /api/awards/{id}     one award record
GET  /api/stats           counts for the landing page
GET  /health              {"ai": true} when a key is set
```

`?ai=false` returns the rules-only result (fast). The results page calls both: it shows the
rules ranking at once, then swaps in the AI ranking when it arrives.

## Run (from the repo root)

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
cp .env.example .env                                  # add ANTHROPIC_API_KEY
uvicorn scholaria.api:app --app-dir backend --reload --port 8000
pytest backend/tests                                  # no key or network needed
```

## Files

| Path | What |
|---|---|
| `scholaria/rules/fields.py` | Field registry: how each profile answer is read and compared (citizenship and housing parsers) |
| `scholaria/rules/evaluator.py` | The generic evaluator. Flat award fields become criteria through `FLAT_CRITERIA`; the `eligibility` rule tree is evaluated as data. Port of `frontend/lib/mockMatch.ts`, same results |
| `scholaria/rules/moe.py` | MOE AY2026 bursary tiers (`data/moe_bursary_tiers.json`) |
| `scholaria/ai/reranker.py` | Prompt, Pydantic structured output, id validation, quote check, cache, fallback |
| `scholaria/ai/guardrail.py` | Jev (TypeSafe AI) guardrail: input screening + output check, fail-open with a disclaimer |
| `scholaria/api.py` | FastAPI routes |
| `tests/` | Evaluator rules, parity with the TS matcher on 120 profiles, MOE tiers, mocked Claude, API |

Shared data files: `data/*_awards.json`, `data/programme_clusters.json`, `data/moe_bursary_tiers.json`.

## Adding a rule

- A new hard rule on an existing field (e.g. "GPA at least 3.5", "PCI at most 1,200") is data only:
  add it to the award's `eligibility` tree. No code change.
- A new flat award field checked against an existing profile answer: one `FlatCriterion` row in `evaluator.py`.
- A new profile question: one `FieldSpec` row in `fields.py`, plus the form.
- Change rules on both sides (Python and `frontend/lib/mockMatch.ts`), then regenerate the parity fixture:
  `cd frontend && PARITY=1 npx vitest run lib/parity.dump.test.ts`, and run `pytest backend/tests`.

## Settings (`.env`)

| Variable | Default | |
|---|---|---|
| `ANTHROPIC_API_KEY` | none | Without it the API returns the formula ranking with a note |
| `MODEL` | `claude-sonnet-5-5` | |
| `RERANK_PER_TAB` | `5` | How many top awards of each results tab (bursaries & grants, scholarships) Claude reviews in its one call. 5 = only the picks the student sees, to save credits. The old `RERANK_SHORTLIST` (a total) still works and is split in two. |
| `RERANK_EFFORT` | `low` | Claude effort; `medium` is slower and more thorough |
| `AI_ENABLED` | `1` | `0` turns the Claude step off |
| `AI_PROVIDER` | `anthropic` | `fake` = an offline stand-in (`ai/fakes.py`) that writes demo notes without a key. For CI and e2e tests only |
| `RERANK_TIMEOUT_S` | `50` | Per Claude attempt (the SDK retries once). Keep 2 x this + 2 x `TYPESAFE_TIMEOUT_S` under the frontend's 120 s AI wait |
| `TYPESAFE_API_KEY` | none | Turns on the Jev guardrail: screens the student's notes before Claude, checks Claude's text before the student. Without it the AI text carries a disclaimer |
| `GUARDRAIL` | `auto` | `auto` = Jev on when the key is set; `off` = never; `fake` = always passes (CI only) |
| `TYPESAFE_BASE_URL` | `https://api.typesafe.ai` | Calls `POST {base}/v1/systemone` (TypeSafe quickstart) |
| `TYPESAFE_DEFAULT_MODEL` | `jev-latest` | |
| `CORS_ORIGINS` | `http://localhost:3000` | Only needed if the browser calls the API directly |

Claude calls use server-side refusal fallback (`fallbacks: "default"`); if the model declines or the
API fails, the formula ranking is returned. Results are cached in memory by a hash of the profile
and shortlist, so repeat requests are instant. Race, gender and raw income are never sent to Claude.
