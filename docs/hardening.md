# Hardening pass (8 Dec 2026)

Goal: the site never crashes or dead-ends, whatever a student types, whatever is in sessionStorage,
and whether or not the backend, Claude or Jev answer. Built on v12 + v13. Every fix has a test:
`backend/tests/test_resilience.py`, `frontend/lib/{profile,awardData,api,routes}.test.ts`,
the parity fixtures, and the Playwright regression tests in `frontend/e2e/regression.spec.ts`.

## Bugs found and fixed

| # | Severity | Bug | Fix | Where |
|---|---|---|---|---|
| 1 | High | Odd profile values (GPA scale 0, notes over 1000 characters, household 2.5, unknown university) made the backend answer 422. The frontend then fell back to its own matcher, which gave **different** results: GPA 4.5 on SMU's 4.0 scale earned the "strong GPA" bonus, and a GPA scale of 0 divided by zero | One profile sanitiser on both sides: any blank, wrong-type or out-of-range answer becomes "not given", never a 422 and never an invented answer. A GPA above its scale is ignored | `backend/scholaria/profile.py`, `models.py`; `frontend/lib/profile.ts` |
| 2 | High | `POST /api/match` with a body that isn't an object (`null`, `[]`, a number) crashed the Next route with a 500 | The route cleans the body first | `frontend/app/api/match/route.ts` |
| 3 | High | AI timeouts didn't line up: the frontend gave up after 90 s, but one Claude call could take 60 s × 2 attempts plus 12 s of Jev checks. Slow AI answers were always thrown away | Claude 50 s per attempt (`RERANK_TIMEOUT_S`), Next route waits 120 s, browser 130 s | `config.py`, `app/api/match/route.ts`, `lib/api.ts` |
| 4 | High | Any error after the Claude call (a guardrail bug, the merge step) failed the whole search with a 500 | The AI step is wrapped: any failure returns the rules' ranking with a note | `backend/scholaria/ai/reranker.py` |
| 5 | High | Results page: if the fast rules call failed, an error replaced the page even when the AI call succeeded; a result whose award record was missing crashed the page (`.type` of undefined) | Two-step loader: an error only when both calls fail, with a **Try again** button; responses are checked before use | `frontend/lib/useMatch.ts`, `app/results/page.tsx` |
| 6 | Medium | A late rules-only answer could switch the AI status to "off" after the AI notes had arrived | The status only moves from "loading" | `frontend/lib/useMatch.ts` |
| 7 | High | sessionStorage: `"5"` or `"null"` was loaded as a profile; `"null"` picks crashed the award page's Stacking Advisor (`.filter` of null); a malformed Coach plan crashed the Coach panel (`.map`) | Every store read is validated; blocked or corrupt storage acts as empty | `frontend/lib/api.ts` |
| 8 | High | One missing or broken data file took the whole site down (every page and route reads the awards) and broke the backend | Missing or unreadable files are logged and skipped, on both sides | `backend/scholaria/data.py` (AwardRepository), `frontend/lib/awards.ts` |
| 9 | High | Bad award data: `warnings: null` crashed the matcher, deadline badges and award page; an unknown amount basis showed "S$500undefined"; a bad date showed "Invalid Date"; an unreadable rule tree could crash or silently drop an income cap | Every record is repaired at load, identically on both sides. A record without id, name, institution, type or official link is skipped; an unreadable rule tree shows "rules unclear" (possible match, never likely eligible) | `backend/scholaria/normalise.py`, `frontend/lib/awardData.ts`, `lib/format.ts` |
| 10 | Medium | No error boundary or not-found page: a render error showed a blank screen; unknown award ids showed the bare default 404 | `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` with ways back | `frontend/app/` |
| 11 | Medium | Browser calls had no timeout, and students saw raw errors ("Request failed (500)", "Failed to fetch") | `ApiError` with plain messages; every call has a timeout | `frontend/lib/api.ts` |
| 12 | Medium | Chat: the backend accepted blank and unlimited messages; a non-object profile was spread into the chat profile | Same 1-1000 character rule on both sides; profiles cleaned | `backend/scholaria/chat.py`, `api.py`; `frontend/lib/chat.ts`, `app/api/chat/route.ts` |
| 13 | Medium | `/awards?q=a&q=b` crashed (the query arrives as an array) | Only a single string is used | `frontend/app/awards/page.tsx` |
| 14 | Low | Award links weren't URL-encoded | `encodeURIComponent` on every award link; `getAward` decodes and uses a Map | components, `lib/awards.ts` |
| 15 | Low | A new Anthropic client per search | One cached client | `ai/reranker.py` |

## Refactor (no behaviour change for valid input)

- **Backend layers:** `api.py` is HTTP only. `MatchService` and `ChatService` do the work and get an
  `AwardRepository` and an `Advisor` injected (FastAPI dependencies, so tests swap them with
  `app.dependency_overrides`). The chat logic moved out of `api.py`, and its three copies of the
  "scheme" builder are now one.
- **AI behind one interface:** `Advisor(call, guardrail)`. `AI_PROVIDER=fake` and `GUARDRAIL=fake`
  use offline stand-ins (`ai/fakes.py`) for CI and end-to-end tests, so no keys are ever needed there.
- **Frontend:** `lib/backend.ts` (one place for forwarding to the backend and falling back),
  `lib/useMatch.ts` (the results loader), `lib/profile.ts` and `lib/awardData.ts` (input and data
  cleaning, mirrored in Python).

## Decisions taken (easy to change)

- A GPA above its scale (e.g. 4.5 when the scale is 4.0) is ignored, as if not given. The form already blocks it.
- A record that can't be repaired is skipped and logged, rather than shown with blanks.
- An award whose rule tree can't be read shows as a possible match with "rules unclear".

## Tests and CI

- `pytest backend/tests`: 93 tests, including parity with the TypeScript matcher on 120 profiles,
  46 odd profiles, 38 malformed award records and 13 chat messages.
- `cd frontend && npm test`: 93 tests, including `tsc --noEmit` and the API routes' fallbacks
  (backend down, slow, erroring, wrong shape).
- `npm run e2e` / `npm run e2e:backend`: 21 Playwright tests (core flows on desktop and mobile,
  regression cases on desktop), with the backend down and with the backend plus offline AI.
- `.github/workflows/ci.yml` runs all of it on every push and pull request to `main` and `feature/**`,
  and uploads the Playwright report when a run fails.
