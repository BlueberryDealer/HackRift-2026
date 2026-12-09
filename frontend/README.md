# Scholaria frontend (draft)

Next.js 15 (App Router, TypeScript, Tailwind v4). It runs on its own: it reads the award JSON files in `../data/` and uses a **mock matcher** until the FastAPI backend and database are ready.

```bash
cd frontend
npm install
npm run dev      # http://localhost:3000
```

Open `/check?demo=1` and click **Fill demo student** to load the synthetic SIT demo profile (PCI S$900). The button is hidden without `?demo=1`, so real users never see it.

## Pages

| Route | What it shows |
|---|---|
| `/` | Landing page: static HTML in `public/home.html`, built with taste-skill (kit files in `public/assets`), served through a rewrite in `next.config.ts`. Edit it as plain HTML. |
| `/check` | One-page form (uni, programme, year, citizenship, nationality for international students, mode, income, household size, optional first degree / housing / race / course cluster / GPA). Live PCI. |
| `/results` | Top 5 (likely meets ranked above needs info), "more that might fit", and how many don't meet. Advisor preview per card. |
| `/awards/[id]` | Full record: criteria with source quotes and confidence bars, warnings, official links, Application Coach preview. |

The app pages use the landing page's palette and type (white, mint `#a1ffcb`, ink `#232323`; Manrope) via `app/globals.css` and `app/layout.tsx`.

The landing page's award counts (total and per university) are filled in from `GET /api/stats`, so they follow the data; the numbers written in `home.html` are only a fallback. The demo student's split shown in the hero and diagram (6 likely, 203 needs info, 306 don't meet, of 515) is a snapshot from the mock matcher on 7 Dec: re-check it with **Fill demo student** if the data or rules change.

The profile is kept in `sessionStorage` (this tab only) and is never put in a URL.

## How it connects to the backend later

| Today (mock) | Later (backend) |
|---|---|
| `app/api/match` → `lib/mockMatch.ts` | FastAPI `POST /api/match` |
| `app/api/awards/[id]`, `app/api/options` → `lib/awards.ts` (reads `../data/*_awards.json`) | FastAPI reading the database |
| `app/awards/[id]/page.tsx` calls `getAward()` directly | `fetch` from `GET /api/awards/{id}` |

The response shapes are defined in `lib/types.ts` (`AwardRecord`, `StudentProfile`, `MatchResponse`).

**The backend exists now** (`backend/`). Set `BACKEND_URL=http://localhost:8000` (shell or `frontend/.env.local`) and `app/api/match` forwards to FastAPI; without it, or if the backend is unreachable, it falls back to `lib/mockMatch.ts`. The results page asks for the rules-only ranking first (`?ai=0`), then the Claude-reranked one (`?ai=1`), and shows Claude's reason on each card. Use `BACKEND_URL`, not `NEXT_PUBLIC_API_URL`: the backend doesn't serve `/api/options`.

`lib/mockMatch.ts` and `backend/scholaria/rules/` must give identical results. `lib/parity.dump.test.ts` writes the fixture the backend's parity test checks (`PARITY=1 npx vitest run lib/parity.dump.test.ts`).

`lib/types.ts` mirrors `scripts/award_schema.py`. If the schema changes, update both.

## Mock matcher rules (`lib/mockMatch.ts`)

- PCI = monthly household income ÷ household size.
- Each check is meets / doesn't meet / unknown. Any "doesn't meet" → **doesn't meet**; otherwise any unknown → **needs more info**; only all-known → **likely meets**.
- Citizenship or programme not stated on the source (`null`) → needs info, never likely meets. Year, enrolment and course cluster are only checked when the source states them.
- Citizenship labels are parsed one by one: Singapore Citizen / Singaporean, PR / Permanent Resident, a named nationality (e.g. Malaysian), ASEAN, Asian, or any international student. International students pick a nationality on the form; if it isn't given, nationality-specific awards are needs info. A label the matcher can't read (e.g. a bare "Indian") is needs info for everyone.
- Course clusters: an award with no named programmes but named clusters ("any Engineering programme") is decided by the student's cluster: match → can be likely meets, other cluster → doesn't meet. The student's cluster is the one they picked, else worked out from their programme with `data/programme_clusters.json` (shared with the backend); only if neither is available is the award hidden. A programme in two clusters (Computer Engineering) against a one-cluster award gives needs info. If the page says "selected" programmes, a matching cluster still gives needs info. Cluster labels are normalised ("ICT" = "Infocomm Technology").
- Housing labels are compared by flat type ("HDB 3 room" on the form matches "HDB 3-room" in the data).
- Gender is optional. Gender-restricted awards (e.g. female-only, field `gender`) don't meet for other genders, and are left out entirely if the student doesn't give a gender.
- GPA and course cluster are optional form fields. Left blank, awards that need them are needs info.
- Merit-based awards and fields with confidence below 0.6 are always "needs info".
- Ranking: every likely meets comes before every needs info (whatever the bond or amount). Within each group: yearly amount, minus bond years, plus/minus for open/closed deadlines.
- `/api/match` returns only the awards that aren't "does not meet", plus `counts` for all of them.
- `TODAY` is fixed to 2026-12-07 so deadline badges are the same in every demo.

## Not built yet

- Advisor and Coach panels (`components/AgentPanels.tsx`) show template text marked "Preview". Replace the body with Claude responses from the backend.
- The real rules engine and its tests (`backend/tests/`) belong to the backend. The mock matcher has Vitest tests in `lib/mockMatch.test.ts` (`npm test`).
