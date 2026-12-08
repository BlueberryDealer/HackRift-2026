# Deploying Scholaria (Vercel)

Scholaria runs as **two Vercel projects from the same GitHub repo**, both on the free Hobby plan:

| Project | Root Directory | What it is | Environment variables |
|---|---|---|---|
| `scholaria-api` | repo root (leave blank) | FastAPI backend: rules engine, Claude explanations, Jev guardrail | `ANTHROPIC_API_KEY`, `TYPESAFE_API_KEY` |
| `scholaria` | `frontend` | Next.js site: the link judges open | `BACKEND_URL` = the API's production URL |

```
student's browser ──> scholaria.vercel.app (Next.js, sin1)
                          │  /api/match, /api/chat (server side)
                          ▼
                      scholaria-api.vercel.app (FastAPI, sin1) ──> Claude API, TypeSafe Jev
                          │
                          └─ reads data/*_awards.json bundled with the function (no database)
```

Both projects deploy production from `main` (Settings -> Git -> Production Branch); other branches get
private preview builds only.

If the API is down or slow, the site falls back to its built-in matcher (same rules, no AI), so the
judges' link keeps working either way.

## Files that drive the deploy

| File | Used by | What it does |
|---|---|---|
| `pyproject.toml` | API project | Python dependencies and `[tool.vercel] entrypoint = "backend.scholaria.api:app"` |
| `.python-version` | API project | Python 3.13 |
| `vercel.json` (repo root) | API project | Singapore region, 150 s max duration, keeps `frontend/`, `docs/`, tests out of the bundle |
| `frontend/vercel.json` | Site project | Singapore region |
| `frontend/next.config.ts` | Site project | Bundles `../data/*.json` for the built-in matcher |

`backend/requirements.txt` is still what you install locally. Keep `pyproject.toml`'s dependency
list in step with it (it leaves out the dev-only `uvicorn` and `pytest`).

## Timeouts

The AI step can take up to about 112 s (2 x `RERANK_TIMEOUT_S` 50 s + Jev). The site's `/api/match`
waits 120 s and the API function may run 150 s. Vercel Hobby with Fluid compute (on by default for
new projects) allows up to 300 s, so nothing is cut short.

## Data

Awards are read from the committed JSON in `data/` and cached in memory per function instance.
They are read-only, about 5 MB, and change only when we commit new data, so a database would add a
network hop and a failure point without making anything faster. Pushing new data to `main`
redeploys both projects.

## Checks after a deploy

- `https://<api>.vercel.app/health` shows `"awards": 514` (or the current count), `"ai": true`,
  `"ai_provider": "anthropic"` and `"guardrail": "checked"`.
- On the site, results show the AI explanations without the "Demo mode" or "AI unavailable" note.

## Next step: Supabase

Planned after the hackathon, not needed for the demo:
- Postgres for awards, so financial aid offices can correct their own records through an admin page
  instead of patch files.
- Auth and saved profiles for deadline reminder emails (the only feature that needs user data).
