# OpenDoors AI — HackRift 2026

Helps SIT undergraduates find scholarships, bursaries and study grants they may qualify for, explains *why* (or what's missing), and always links back to the official source.

The AI pulls award details out of official SIT pages; a fixed set of rules decides eligibility. Every result is one of **likely meets known criteria**, **needs more info / review**, or **does not meet explicit criteria**. Unknown is never shown as eligible, and the award provider makes the final decision.

- Full spec: [docs/spec.md](docs/spec.md)
- Day-by-day plan, roles and demo script: [docs/execution-plan.md](docs/execution-plan.md)
- **Submission: Thursday 10 Dec 2026. Feature freeze: Wednesday 9 PM.**

## Stack

| Part | Choice |
|---|---|
| Backend | Python, FastAPI, Pydantic |
| Frontend | Next.js |
| Data | JSON / SQLite file (no hosted DB) |
| LLM | Claude API (`claude-sonnet-5-5`) for extraction + explanation text |

## Repo layout

```
docs/spec.md              full product/data spec
docs/execution-plan.md    timeline, roles, demo script
scripts/pilot_scrape.py   polite fetcher for a few SIT pages (run only after checking terms)
data/sit_sample.json      4 hand-made sample records (needs_review)
backend/                  schema.py, extract.py, match.py, api.py   (to build)
frontend/                 Next.js app                               (to build)
tests/                    pytest matching cases                     (to build)
```

## Data conventions (read before touching `data/`)

- `null` = **unknown**, never "no restriction".
- `["ANY"]` = the source **explicitly** says no restriction (e.g. all nationalities).
- Money is SGD; `amount_basis` says per year / one-off / tuition-based.
- Every record keeps `source_url`, `source_retrieved_at`, `review_status` (`needs_review` → `approved`) and `warnings` for stale dates or vague criteria.
- `evidence_by_field` holds a short quote from the source per field, filled in by extraction.
- Don't commit full copies of SIT pages. Raw fetched text goes in `data/raw/`, which is git-ignored.

## Getting started

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate   macOS/Linux: source .venv/bin/activate
pip install requests beautifulsoup4

cp .env.example .env   # then put your ANTHROPIC_API_KEY in .env (never commit it)

# Only after SIT's terms and robots.txt have been checked:
python scripts/pilot_scrape.py --terms-reviewed
```

## Working together

- Each person works on their own branch: `feature/daryl`, `feature/derrick`, `feature/jordan`, `feature/mowli`, `feature/russell`.
- Pull `main` often, keep PRs small, and open a PR into `main` when something works.
- Don't change the shared schema (`backend/schema.py`) without telling the team; everything depends on it.
- Never commit `.env`, API keys or real student data. Use synthetic profiles only.
