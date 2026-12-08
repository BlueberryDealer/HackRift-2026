# Scholaria UI polish (8 Dec 2026)

Unzip at the repo root, overwriting files. **v14** includes everything: v1-v13, Daryl's `main` from 8 Dec, the /results hotfix and the hardening pass (`scholaria-hardening.zip`, see SCHOLARIA-HARDENING.md). It is the only zip you need, and it works on today's `main` (after PR #1) and on the older bases. After unzipping, run `cd frontend && npm install`, because the hardening pass added Playwright. (Daryl moved `SCHOLARIA-BACKEND-CHANGES.md` into `docs/`. If the old copy is still at the repo root, you can delete it.)

## Changes in v14 (one dropdown design)
- **Every dropdown now looks and works the same.** A new `components/Select.tsx` replaces all 12 native `<select>`s: University, Year, Citizenship, Nationality, Gender, First degree, Housing, Race, Course cluster and GPA scale on /check, plus University and Sort on /awards. It shares its look with the programme search (`components/listbox.tsx`): the same field, chevron, rounded panel, hover row and ✓ on the chosen option. Keyboard works too (arrows, Home/End, Enter/Space, Esc, and typing a letter jumps to it), and so do screen readers (ARIA select-only combobox).
- "More details (optional)" is now 2 columns, so "Prefer not to say" isn't cut off.
- Fixed: the global `.field` padding beat Tailwind's `pr-*`, so long values ran under the arrow. The padding is now set inline.
- Playwright: the form test picks options through the new dropdowns (`choose()` in e2e/helpers.ts). A new regression test checks that no native select is left, plus keyboard use, Esc and click-outside. That makes 22 tests per mode.

## Changes in v13 (small patch on top of v12: scholaria-v13-programme-labels.zip)
- SIT has 2 Applied Computing degrees. They are now labelled **Applied Computing (Fintech)**, the full-time BSc (Hons) with a Fintech specialisation, and **Applied Computing (CSM pathway for working adults)**, the Competency-based Stackable Micro-credential route. EEE's CSM route and Infrastructure and Systems Engineering (CSM only) get the same label. Computing Science is now **Computing Science (with University of Glasgow)**.
- Awards follow the split. EnGro's "BSc (Hons) Applied Computing" says full-time, so it maps to Fintech. OCBC's Applied Computing and the Kilowatts EEE awards name the CSM route, so they map to CSM only. That means full-time EEE students no longer match the Kilowatts CSM-only line.

## Changes in v12 (programmes)
- **Fixed: /results crashed after "not listed / skip"** with "biggestAward is not defined". `git merge origin/main -X ours` brought in one line from Daryl that calls a helper whose import was gone. The line is removed. New `frontend/lib/typecheck.test.ts` runs `tsc --noEmit` inside `npm test`, so a leftover like this fails the tests.
- **Real programme lists.** New `data/programmes.json` has 155 programmes across the 6 universities, grouped by school or faculty (SIT by its clusters). They come from the MOE Graduate Employment Survey 2024 on data.gov.sg (dataset `d_3c55210de27fcccda2ed0c63fdd2b352`), with honours/non-honours and cum laude rows merged. Programmes newer than the survey were added from the official sites: NUS Computing/CDE (AI, Business AI Systems, Robotics and Machine Intelligence, Infrastructure and Project Management, Geospatial Intelligence) and SIT's current programme page (Applied AI, Applied Computing, Civil, EEE, Robotics Systems, Digital Supply Chain and others). Older SIT names stay listed for students who are already enrolled.
- **Award names mapped onto the list.** `programme_aliases` in `data/programme_clusters.json` maps 104 award spellings (for example "Bachelor of Engineering with Honours in Civil Engineering (4-year)", "Allied Health", SUTD "CSD", SMU "Computing & Law", and cross-uni "Engineering" per university) onto the form names. Both matchers (`expandProgrammes` in mockMatch.ts and `expand_programmes` in evaluator.py) swap names before the programme check, so parity holds. Every SIT programme still gets its cluster. The exception is Digital Art and Animation: SIT names no cluster for it, so it is listed under "Design and Media". Rebuild with `python3 scripts/build_programmes.py`, which fails if any award programme name has no mapping.
- **Searchable programme picker** (`components/ProgrammePicker.tsx`) replaces the native select. You type to filter it ("software eng", "nursing"). It is grouped by school, has a fixed-height scrolling list with "My programme isn't listed / skip" first, and works with the keyboard (arrow keys, Enter, Esc).
- **/check no longer shows the award count.** It now reads "Awards from 6 universities and national schemes."
- Parity profiles regenerated: 120 profiles, using the new names plus the old award spellings.

## Changes in v11
- **How it works has a diagram again**, simpler than the old one: Your profile (course, citizenship, income) → Scholaria → Likely eligible / Possible match → Top 5 (ranked, with how to apply). It has no award counts and no "Not eligible" branch. Same style as before (sage panel, white node cards, the moving light on hover), full width, with the 3 numbered steps in a row underneath. On phones the flow runs top to bottom and the steps stack.

## Changes in v10 (homepage)
- **Coverage removed:** the nav link, the section (per-university counts and the 514 / 6 / 5 stats) and the footer column are gone.
- **How it works is now 3 plain steps** instead of the Answers → Scholaria → Likely/Possible/Not eligible diagram with counts: 1) Tell us about you, 2) We check each award's rules, 3) See your top picks. They show as 3 cards on desktop and stack on mobile, with a Check my eligibility link. The footer link reads "3 steps".
- **Hero has no award count:** "Scholaria checks bursaries, grants and scholarships from 6 Singapore universities … then ranks your top 5."
- **"6", not "six"**, in the site copy (hero, share description, the /check page line). The FAQ example now says "S$3,600 for 4 people".
- The "Eligibility checked against each award's own page" section promised per-answer quotes, which the award page no longer shows. It now says: "Open an award to see who can apply, what it pays and how to apply, with a link to the university's own page. Anything you still need to check is flagged before you apply."

## Changes in v9
- **GPA stays private.** GPA ÷ scale goes into a hidden band: outstanding (≥ 0.85), above average (≥ 0.75) or average. Ranking points are the same as before (+8, +4, 0, on merit awards only). Students only ever see "strong GPA", and only in the outstanding band. Above average and average are never mentioned (3.76/5 no longer shows "your GPA"). Claude now gets `gpa_band` instead of the number and is told the same rule (prompt `rerank-v3`). `gpaBand()` / `gpa_band()` match in TS and Python, with tests on both sides.
- **No more cut-off Advisor line.** It wraps to two lines, and the rules wording is shorter: "Matches Infocomm Technology cluster, Tier 3 income, your citizenship".
- **"Edit answers" is now "Edit profile"** on the results page and in the landing-page mock.
- **Landing hero mock:** SYNthesize is gone. The mock now matches what the matcher really returns for its student (SIT Year 2 software engineering, citizen, S$900 a head = MOE Tier 1): AM Family Capital Foundation Bursary, AMPxSIT Tech Bursary, OCBC SIT, Kampung Spirit, then Sang Nila Utama and Yusof Ishak as possible matches, with 123 likely and 47 possible. "MOE Tier 1" is now shown under the profile, so the Sang Nila Utama note lines up. From 1024 to 1359px the mock drops its sidebar so names don't get squashed.
- **SYNthesize Bursary removed from `data/sit_awards.json`.** It's not in SIT's current bursary listing. Totals are now 514 awards (SIT 316), and the README, DOCS and landing fallback numbers are updated.

### Daryl's main, merged in
Kept:
- **Browse all awards** (`/awards`): search and filters, no personal details. Linked in the header, the landing nav, the hero ("Or browse all awards") and the footer.
- **Save as PDF:** a print-only plan (top 5 of each tab plus a documents checklist). The button sits next to Edit profile. "Check before applying" now uses the plain wording.
- **Chat fixed and linked again** ("Ask Scholaria"). It now has a Next `/api/chat` route with a TS port (`lib/chat.ts`), so it works with or without the backend, and it no longer clears your saved profile. Those were the two reasons I unlinked it. I changed its labels to Likely eligible / Possible match / Not eligible, its reasons to the plain wording, and its link to "How to apply".
- **Data spot check** (`docs/spot_check.md`, 20 random awards, 91% of fields match): SUTD now has 54 amounts and 32 income limits filled from the live pages, plus fixes to SMU and SUSS. `data/patches/spot_check_fixes_2026-12-08.json`.
- **Amount wording:** "Set by SIT, based on need" / "Depends on your income tier" instead of "Varies". Also kept: the new internal-note filters in `warnings.ts`, `next.config.ts` data tracing for Vercel, the "student project, not affiliated with any university or MOE" line, and `documentsFor()` (now shared with the Coach).

Dropped, in favour of Mowli's decisions:
- Award page quotes and the "page is unclear" sub-note (v2: value or "Not stated" only).
- His results-page "You likely qualify for N… the biggest pays…" line and the "Before you apply" box: the v8 summary box already shows both.
- The "Checked by team" badge (students don't see review status).
- The academic-year rewrite: our existing wording covers it, and his test was updated to match.

## Changes in v8 (results page layout + logo)
- **Summary strip:** the profile box, MOE tier line and When to apply are now one box. It shows "SIT · Year 2 · MOE bursary Tier 3" (the tier links to the MOE source), your programme, citizenship and income per person, and an Edit answers link. Three numbers sit underneath: likely eligible, possible matches, and the **highest** yearly amount among your likely awards. It's the highest single award, not a total, because most awards can't be held together.
- **Two columns on desktop (1024px and wider):** award cards on the left. A sticky right sidebar holds the Stacking Advisor and When to apply. On mobile it's one column: When to apply is a single line in the summary strip, and the Stacking Advisor comes after the list.
- **Segmented toggle** (Bursaries & grants | Scholarships, with counts) replaces the tabs, right above the list.
- **Compact cards:** name and amount on top, then one row of chips (status, type, bond). The Advisor gets one line (two on mobile), and "Check first" gets one line with "+N more". **Why it fits** opens the full Advisor note: the reason, Keep in mind, what you meet, the full Check before applying list, what they look for and the official quote. Nothing is repeated on the card.
- **Stacking Advisor tidied:** it covers only the current tab's top 5, with one row per award and a label (Can combine / Check first / Can't combine). The shared rule is stated once, plus a one-line tip.
- **Logo:** Mowli's cap icon (cropped from the logo image, background removed) replaces the three-bar mark in the app header and on the landing page's nav and footer. It's also the favicon (`favicon.png`, `favicon.svg`, `app/favicon.ico`) and the iOS home-screen icon (`apple-touch-icon.png`). The full lockup is in `public/brand/scholaria-lockup.png` for the README or slides. The site's mint accent is unchanged, because the logo green (#14A67C) is a different shade.
- Page width is now 6xl (header and footer too). Checked at 1280px and 390px.

## Changes in v7
- The "Rules" badge is gone. Agent names stay on every block, and the **AI** badge appears only when Claude actually wrote the text.

## Changes in v6
- **Stacking Advisor on the award page:** a new "✦ Stacking Advisor · Rules" card sits under How to apply. It gives the award's own combining rule in plain words (for example "You can't also hold a scholarship or sponsorship that covers more than tuition in the same academic year. Other awards are approved case by case.") and checks it against your other top picks. These are grouped as "Can't hold together" (a page names the other award, e.g. HECB vs HEB), "Check before holding together" (either page limits combining) and "Can be combined" (both pages allow it). It never says two awards combine unless both pages allow it. The "With other awards" row was removed from Who can apply.
- The results page saves your top picks (tab-only sessionStorage) so the award page can check them. The results-page note uses the same plain wording. New files: `frontend/lib/stacking.ts`, `components/StackingPanel.tsx`, `lib/stacking.test.ts`.

## Changes in v5
- The "Possible match" badge no longer has a "?" (the ✓ on "Likely eligible" stays).

## Changes in v4
- Form layout fix: the GPA box and its "/ 5.00" picker now share one row, with the box taking most of the width and the picker fixed at 6rem. On desktop the GPA field spans two columns and "Anything else about you" spans the full width. Checked at desktop (1280px) and mobile (390px) widths. The cause: the global `.field` class sets `width: 100%`, which overrode Tailwind's width classes, so the widths are now inline styles.

## Changes in v3
- **Agent names:** each block of advice now shows which agent wrote it, with a small badge. "✦ Scholaria Advisor" is on each top card, "✦ Application Coach" is on the award page's How to apply, and "✦ Stacking Advisor" is on the combining note. The badge says **AI** when Claude wrote the text and **Rules** when it came from the published rules (no API key, an award outside the top picks, and always for stacking, which is rules-only).
- **Badge:** the needs-info status is now **Possible match** (v1 said "Might be eligible", v2 said "Worth checking"). The Advisor's own "possible" fit is now "Fair match", so the two don't clash.
- **GPA:** the form asks for GPA with a scale picker (/ 5.00 or / 4.00). It defaults to the university's usual scale (SMU 4.00, the others 5.00) and resets when you change university. Merit-based awards now get ranking points for a strong GPA (GPA ÷ scale ≥ 0.85 gives +8, ≥ 0.75 gives +4), and cards say "Matches … your strong GPA". This only affects ranking: merit awards stay "Possible match", because the provider decides. The rule is in `data/ranking_rules.json` (`merit_gpa`), `frontend/lib/ranking.ts` and `backend/scholaria/rules/ranking.py` (same maths, parity passes). `gpa_scale` is a new optional profile field, and the AI sees the scale too. Eligibility rules still compare the GPA as entered.

## Changes in v2 (award page)
- No quoted evidence and no explanatory sub-notes under the criteria. Each row shows only its value, or "Not stated".
- Programmes: awards limited to course clusters now say "Programmes in the Engineering or Infocomm Technology clusters" instead of "Not stated".
- Values are capitalised ("Full-time"), and "None stated" is now "Not stated".
- Merit items in "Check before applying" now read "Chosen on merit, so the provider decides". The raw keyword ("deserving") is gone.

## Run it

```bash
cd ~/StudioProjects/HackRift-2026
unzip -o ~/Downloads/scholaria-ui-polish-v14.zip
cd frontend && npm install && cd ..

# tests (backend includes the TS/Python parity check)
source .venv/bin/activate
pytest backend/tests                 # 93 passed
cd frontend && npm test && cd ..     # 93 passed, 1 skipped
cd frontend && npm run build && npm run e2e && cd ..   # 22 Playwright tests

# run: backend in one terminal, frontend in another
uvicorn scholaria.api:app --app-dir backend --port 8000
cd frontend && BACKEND_URL=http://localhost:8000 npm run dev
```

Open http://localhost:3000. For the demo video, use http://localhost:3000/check?demo=1 to get the **Fill demo student** button.

## What changed for students

**Words**
- Status chips: "Likely meets known criteria" is now **Likely eligible**, "Needs more info" is now **Possible match**. Tabs say "118 likely · 16 possible".
- The "To confirm" list is now **Check before applying**, in plain words ("Chosen on merit, so the provider decides", "The official page doesn't say clearly which programmes qualify").
- "PCI S$1,575/month" is now "Household income per person S$1,575/month". The tier line is now one sentence with an MOE link.
- The "N awards are hidden… race (3), gender (2)" line is now "5 more awards depend on questions you skipped (race and gender). Answer them…".

**Removed (internal or debug)**
- "Ranked up for: … so fewer applicants" and the points list in "Why this?". Ranking still works the same; it just isn't explained in points.
- "⚠ Dates may be outdated" on every card. The award page says it once, in plain words.
- "Bond not stated" and "No bond" on bursaries and grants. Scholarships still show their bond.
- The AI status notes ("cached", "safety-checked by Jev", "no ANTHROPIC_API_KEY set"). There is now one line: AI notes can be wrong, so check the official page.
- The methodology paragraph under the results.
- Award page: the "Not yet checked by team" badge, the % confidence bars, and the "notes from our data check" list. Data-team notes ("income cap = …", "Page has placeholder text") are no longer shown. Only notes written as advice to the student appear, under **Good to know**.
- The **Fill demo student** button only appears at `/check?demo=1`.
- The footer no longer says "all records are still under review".

**Navigation**
- "Ask Scholaria" is gone from the header, and so is the floating chat button on the landing page. With the documented setup (`BACKEND_URL`), the chat called `/api/chat` on the frontend, which doesn't exist, so it returned "Request failed (404)". It also cleared the student's saved answers when it opened. The `/chat` page is still in the repo, just no longer linked. It needs a proxy route and that fix before it goes back in.
- "Questions" is now "FAQ". Both header links go to real sections of the landing page.

## The three agents, now visible

- **Advisor:** its reason ("✦ Strong match: …") is on each top-5 card, with "Keep in mind" for one caveat. **Why it fits** shows what you meet, how you fit what the provider looks for, and a quote from the official page. If there's no API key, the card instead shows "Matches your course cluster (Infocomm Technology), your income (government bursary Tier 3)…".
- **Application Coach:** the same single Claude call now also returns a plan for each top pick: the next step, documents to prepare and essay or interview angles. This adds no extra API calls. The results page keeps the plans in sessionStorage, and the award page shows them under **How to apply** ("✦ Written for you…"). For awards outside the top picks, or when there's no key, the page shows the checklist built from the award record. The Coach's text goes through the Jev output check along with the Advisor's.
- **Stacking (rules, no AI):** **Applying for more than one?** below the results lists the published combining rules of your top picks, each rule shown once with the awards it covers, plus the general advice to declare other awards. Only about 1 in 3 records state a rule, so it never claims two awards can be combined unless a page says so.

## Code notes

- The matchers are untouched. Student wording is done at display time (`frontend/lib/plain.ts`, `lib/warnings.ts`, `lib/evidence.ts`), so `mockMatch.ts` and `evaluator.py` still produce the same strings and parity still passes. Two constants were exported for the award page: `describe` and `CONFIDENCE_GATE`.
- Backend: `CoachPlan` in `models.py`, `LLMPick.coach` / `AIReview.coach`, prompt bumped to `rerank-v2` (the old cache is skipped), `required_documents` added to the award brief, Coach text included in the guardrail output check. There's a new test in `test_ai.py`.
- Frontend: `components/StackingNote.tsx`, `coachStore` in `lib/api.ts`, `CoachPlan` in `lib/types.ts`, and new tests in `lib/plain.test.ts`.
- The landing page (`public/home.html`) mock-ups use the new status words. The chat button was removed.
- The demo script in DOCS.md, plus README.md and frontend/README.md, were updated (the demo URL, the Coach, stacking).
