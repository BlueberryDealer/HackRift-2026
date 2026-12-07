# Scholaria backend (FastAPI)

Rules decide eligibility. Claude only reranks and explains.

```
POST /api/match?ai=true   profile JSON (frontend/lib/types.ts StudentProfile)
  1. rules engine   scholaria/rules/   every award -> likely meets / needs info / does not meet (no LLM)
  2. formula rank   every likely meets above every needs info; then amount, bond, deadline, MOE need tier
  3. Claude step    scholaria/ai/      ONE batched call over the top 20 (RERANK_SHORTLIST):
                    - judges soft criteria (merit, "selected programmes", preferences) against the profile
                    - reorders inside each status tier and writes a reason per pick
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
| `scholaria/ai/guardrail.py` | Optional Jev (TypeSafe AI) hook, off by default |
| `scholaria/api.py` | FastAPI routes |
| `tests/` | Evaluator rules, parity with the TS matcher on 80 profiles, MOE tiers, mocked Claude, API |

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
| `RERANK_SHORTLIST` | `20` | How many top awards Claude reviews |
| `RERANK_EFFORT` | `low` | Claude effort; `medium` is slower and more thorough |
| `AI_ENABLED` | `1` | `0` turns the Claude step off |
| `GUARDRAIL` | `off` | `jev` screens the student's notes and checks Claude's text (needs `TYPESAFE_API_KEY` and `TYPESAFE_API_URL`, the decisions endpoint from your TypeSafe dashboard) |
| `CORS_ORIGINS` | `http://localhost:3000` | Only needed if the browser calls the API directly |

Claude calls use server-side refusal fallback (`fallbacks: "default"`); if the model declines or the
API fails, the formula ranking is returned. Results are cached in memory by a hash of the profile
and shortlist, so repeat requests are instant. Race, gender and raw income are never sent to Claude.
