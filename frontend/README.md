# Scholaria frontend (draft)

Next.js 15 (App Router, TypeScript, Tailwind v4). It runs on its own: it reads the award JSON files in `../data/` and uses a **mock matcher** until the FastAPI backend and database are ready.

```bash
cd frontend
npm install
npm run dev      # http://localhost:3000
```

Click **Fill demo student** on the form to load the synthetic SIT demo profile (PCI S$900).

## Pages

| Route | What it shows |
|---|---|
| `/` | Landing page: static HTML in `public/home.html`, built with taste-skill (kit files in `public/assets`), served through a rewrite in `next.config.ts`. Edit it as plain HTML. |
| `/check` | One-page form (uni, programme, year, citizenship, mode, income, household size, optional first degree / housing / race). Live PCI. |
| `/results` | Top 5 (likely meets ranked above needs info), "more that might fit", and "don't meet" with reasons. Advisor preview per card. |
| `/awards/[id]` | Full record: criteria with source quotes and confidence bars, warnings, official links, Application Coach preview. |

The app pages use the landing page's palette and type (white, mint `#a1ffcb`, ink `#232323`; Manrope) via `app/globals.css` and `app/layout.tsx`.

The landing page's counts (153 awards; 5 likely, 11 needs info, 137 don't meet) are the demo student's real results from the mock matcher; update them if the data or rules change.

The profile is kept in `sessionStorage` (this tab only) and is never put in a URL.

## How it connects to the backend later

| Today (mock) | Later (backend) |
|---|---|
| `app/api/match` → `lib/mockMatch.ts` | FastAPI `POST /api/match` |
| `app/api/awards/[id]`, `app/api/options` → `lib/awards.ts` (reads `../data/*_awards.json`) | FastAPI reading the database |
| `app/awards/[id]/page.tsx` calls `getAward()` directly | `fetch` from `GET /api/awards/{id}` |

The response shapes are defined in `lib/types.ts` (`AwardRecord`, `StudentProfile`, `MatchResponse`). The backend should return the same shapes, then set `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env.local`.

`lib/types.ts` mirrors `scripts/award_schema.py`. If the schema changes, update both.

## Mock matcher rules (`lib/mockMatch.ts`)

- PCI = monthly household income ÷ household size.
- Each check is meets / doesn't meet / unknown. Any "doesn't meet" → **doesn't meet**; otherwise any unknown → **needs more info**; only all-known → **likely meets**.
- Citizenship not stated on the source → needs info. Programme, year and enrolment are only checked when the source states them.
- Merit-based awards and fields with confidence below 0.6 are always "needs info".
- Ranking: fit first, then yearly amount, minus bond years, plus/minus for open/closed deadlines.
- `TODAY` is fixed to 2026-12-07 so deadline badges are the same in every demo.

## Not built yet

- Advisor and Coach panels (`components/AgentPanels.tsx`) show template text marked "Preview". Replace the body with Claude responses from the backend.
- No tests for the mock matcher. The real rules engine and `tests/cases/` belong to the backend.
