# Scholaria: Project Documentation

Contents: [Problem and users](#1-problem-and-users) · [Existing solutions](#2-existing-solutions) · [Architecture](#3-architecture) · [AI design](#4-ai-design-and-why-its-meaningful) · [Data pipeline](#5-data-pipeline) · [Key decisions](#6-key-decisions) · [Limitations](#7-limitations) · [Impact evidence](#8-impact-evidence) · [Next steps](#9-next-steps) · [Demo script](#appendix-demo-script-3-min-live-or-recorded)

## 1. Problem and users

**Who it's for:** undergraduates at Singapore's six autonomous universities (NUS, NTU, SMU, SUTD, SIT, SUSS), especially students from lower-income households and first-generation students who don't know what to search for.

**The problem:** financial aid is spread across hundreds of separate pages, each with its own criteria (per capita income caps, citizenship, programme, year, race for community bursaries), deadlines and bonds. Students give up, or apply only to the awards they've heard of.

What our own data shows (collected 8 Oct to 9 Dec 2026):
- **916 awards** across six universities plus national schemes; **SIT alone lists 317**.
- Only **498** give a dollar amount and only **18** publish an application deadline.
- 288 of 457 bursaries state no income limit, and most scholarships are judged on merit, so a student can't tell from the page whether to apply.

Survey (5 students so far; details in section 8):
- 3 of 5 aren't sure they got every award they qualified for; one found out about a scholarship they met only after it closed.
- 2 of 5 found at least one award only through a link a senior or coursemate sent them.
- One gave up after 40 minutes because they couldn't work out how to count household income.

## 2. Existing solutions

| Option | What it does | Gap we fill |
|---|---|---|
| BrightSparks | Scholarship listings and articles | You search and read yourself; no eligibility check against your situation |
| ScholarshipGuide | Directory of scholarships | Same; little coverage of bursaries and grants |
| University portals | Each uni's own award list | One uni at a time, inconsistent formats, no ranking |
| **Scholaria** | Checks eligibility for you across all six unis, ranks a top 5, explains and coaches | |

## 3. Architecture

```mermaid
flowchart LR
  subgraph Offline data pipeline
    P[Award web pages] --> X[Messy-page extraction<br/>Claude Sonnet 5.5]
    X --> J[Typed field cross-check<br/>Claude classifier<br/>Jev slot, optional]
    J --> V{Per-field confidence<br/>+ source quote}
    V --> D[(data/*_awards.json<br/>+ awards.db)]
    PT[Merge-safe patches] --> D
  end
  subgraph App
    U[Student: one-page form] --> FE[Next.js frontend]
    FE --> API[FastAPI /api/match]
    FE -. backend down .-> MM[Built-in matcher<br/>same rules]
    API --> PCI[PCI + MOE tier]
    PCI --> R[Eligibility rules<br/>likely / needs info / doesn't meet]
    D --> R
    R --> RK[Rule-based ranking<br/>data/ranking_rules.json]
    RK --> T5[Top 5 per tab + rank factors]
    T5 --> AI[Claude: Advisor + Coach<br/>one call, structured output, cached]
    AI --> JV[Jev checks the AI text]
    JV --> VAL[Code checks IDs and quotes]
    VAL --> FE
  end
```

**One request, end to end:** the form saves the profile in the browser tab (sessionStorage, never the URL) and posts it to `/api/match`. The rules check all 916 awards and rank them in well under a second, and the results page shows them straight away. If the backend has an API key, a second request asks Claude to explain the top 5 of each tab; the explanations replace the rule-only text a few seconds later. Nothing about the student is stored or logged.

## 4. AI design and why it's meaningful

**Orchestration:** a sequential pipeline. Per search: profile cleaning → eligibility rules → points ranking → **one** Claude Sonnet 5.5 call (`client.beta.messages.parse` with a Pydantic `RerankOutput`) that writes the Advisor reasons and the Application Coach plans together → Jev checks the text → code validates every award ID and quote. The "Advisor", "Coach" and "Stacking Advisor" are labels for parts of that one flow; the Stacking Advisor and the chat are rules only. Code: `backend/scholaria/services.py`, `backend/scholaria/ai/reranker.py`.

- **Extraction (offline):** turned hundreds of unstructured award pages into 916 structured records, each field with a source quote and a confidence score. Without it, covering six universities in a hackathon isn't possible. This is where AI does work a human team can't do at this scale.
- **Advisor (live, optional):** one Claude call per search reviews the top 5 of each results tab. For each pick it judges the soft criteria (e.g. "selected programmes", preferences) against the profile, writes a 1-2 sentence reason, and notes one caveat. It also re-reads the stored evidence for any hard rule the code missed.
- **Application Coach (live, optional):** the same Claude call also writes an application plan for each top pick: the next step given the deadline, documents to prepare (the award's own list when published) and 2-3 essay or interview angles drawn from the profile. It shows under **How to apply** on the award page and is safety-checked with the rest of the AI text. Without a key, or for awards outside the top picks, the page falls back to a checklist built from the record.
- **Agent labels in the UI:** every block of advice names its agent ("Scholaria Advisor", "Application Coach", "Stacking Advisor") and shows an **AI** badge only when Claude wrote the text, so students (and judges) can see what the AI wrote.
- **GPA (ranking only):** students give GPA with its scale (/5.00 or /4.00, defaulting by university). GPA ÷ scale falls in a hidden band: outstanding (≥ 0.85, +8 points on merit awards), above average (≥ 0.75, +4) or average (no points), from `merit_gpa` in data/ranking_rules.json. Status never changes, because the provider decides. Students never see the band or a grade of their GPA: only the outstanding band is named, as "strong GPA". Claude gets the band, not the number, and is told the same rule.
- **Stacking note (rules):** below the results, the published "can it be combined" rules of the student's top picks, grouped by rule, plus the general advice to declare other awards to the financial aid office. No AI: few awards publish a rule, so it never guesses that two awards combine.
- **Rule-based explanations:** every card also explains its rank from the ranking rules, so explanations work with no API key at all.

**Guardrails ("AI picks, code validates"):**
- The LLM never decides eligibility or ranking. Rules and the points in `data/ranking_rules.json` do, so results are reproducible and explainable. (`AI_REORDER=1` lets the AI reorder within a status, for comparison only.)
- The AI can only move an award *down* to "needs more info", and only when its quote is found word for word in that award's stored evidence. It can never mark an award eligible.
- Race, gender and raw income are never sent to the AI. The student's free-text notes go through the Jev guardrail first when `TYPESAFE_API_KEY` is set.
- Claude only sees the shortlist code sends it, and any award ID it returns that isn't in that shortlist is dropped before display.
- Extracted fields carry a confidence score and a source quote; low-confidence fields show as "needs info" instead of guessing.

**Model settings:** `claude-sonnet-5-5`, structured output (Pydantic), effort `low`, one call per search, LRU-cached by profile and shortlist, 50 s timeout per attempt (one retry) with fallback to the rule-only explanations. Shortlist: top 5 per tab (`RERANK_PER_TAB`).

## 5. Data pipeline

1. **Collect:** official university and agency pages, fetched politely (SIT pilot fetcher in `scripts/pilot_scrape.py`, the rest read in a browser), 8 Oct to 9 Dec 2026. Raw page text stays out of git (`data/raw/`).
2. **Extract:** Claude Sonnet 5.5 reads each messy page and fills a Pydantic schema per award (structured output): name, provider, amount (value, currency, basis), PCI cap, citizenship, eligible courses/years, race (community bursaries only), deadline, bond, stacking rules, documents, source URL. Combined criteria are stored as AND/OR rule trees.
3. **Classify + confidence gate:** a second Claude pass classifies key fields into fixed types with a confidence score (for example citizenship category, course cluster, award type, bond yes/no) and flags disagreements with the extractor. The classifier sits behind one `FieldClassifier` interface (`scripts/extract_awards.py`) with an optional Jev implementation; Jev was not used for the shipped data, where it runs live as the guardrail instead (section 4). Most SIT, SMU and NUS records were read in a browser rather than fetched, because some sites block bots. Each field keeps a supporting quote. Below 0.6 the field counts as unknown and the award shows "needs more info".
4. **Store:** one JSON file per university in `data/`, loaded into SQLite (`data/awards.db`). `null` = unknown, `["ANY"]` = explicitly unrestricted. Corrections go in as merge-safe patches (`data/patches/`, `scripts/apply_field_patch.py`): they only fill empty fields and validate every record.

**Coverage:** 6,288 extracted fields, **97.5%** at or above the 0.6 confidence gate.

| Source | Awards | Checked by the team | Still needs review | Amount known |
|---|---|---|---|---|
| National schemes (any uni) | 13 | 0 | 13 | 9 |
| NUS | 55 | 6 | 49 | 15 |
| NTU | 38 | 27 | 11 | 36 |
| SMU | 345 | 221 | 124 | 324 |
| SUTD | 114 | 4 | 110 | 57 |
| SIT | 317 | 264 | 53 | 75 |
| SUSS | 34 | 14 | 20 | 32 |
| **Total** | **916** | **536** | **380** | **548** |

"Amount known" includes awards that cover tuition fees without a dollar figure.

## 6. Key decisions

| Decision | Why | Alternative considered |
|---|---|---|
| Rules + AI, not a trained model | No labelled outcome data; eligibility is rule-based by nature; must be explainable | Trained classifier/recommender |
| No GNN (yet) | No outcome data to learn from; pitched as future work once outcomes are collected | GNN over the award graph |
| No LLM in ranking | Reproducible, testable, auditable results; weights in one file | LLM-ranked results (built, then switched off by default) |
| One page, no sign-up | Lowest friction; no personal data stored | Accounts + profile |
| Income + household size, PCI computed | Students rarely know their PCI; no document upload | Ask for PCI / upload payslips |
| Race optional, used only for community bursaries | Inclusion and privacy | Required field |
| All six autonomous unis | Bigger impact; made feasible by the extraction pipeline | SIT only |
| JSON + SQLite, no hosted DB | Judges can run it locally; the frontend alone works without the backend | Hosted Postgres |
| Sequential pipeline, Pydantic structured outputs, "AI picks, code validates IDs" | The flow never branches, so plain code is simpler to test and debug; output is typed; every award ID is checked against the shortlist before display | Free-text AI output |
| Claude for extraction; Jev as the live guardrail | Claude handles messy pages and typed field checks; Jev, a typed-decision model, screens the student's notes and checks Claude's text before students see it. Extraction keeps an optional Jev classifier slot | Jev for extraction classification (built, not used for the shipped data) |
| Hand-written test cases, answers written before running | Catches rule bugs honestly; added progressively as rules are built | Large generated test set |

## 7. Limitations

- Extraction can be wrong; mitigated by confidence gating and source quotes, not eliminated.
- Data is a snapshot (8 Oct to 9 Dec 2026); awards and deadlines change.
- "Likely meets" is not a guarantee; final decisions rest with each provider.
- Interview, merit and essay-based criteria can't be fully checked by rules.
- 380 of 916 records haven't been checked by the team yet (they get a small ranking penalty; students don't see a badge).
- Many SIT bursaries have identical records (no amount, no deadline, open to all programmes), so they tie in the ranking.

## 8. Impact evidence

- **Survey (5 students, Dec 2026; small sample, add more if responses come in):**
  - Questions: Have you applied? How did you find them? Roughly how long did it take? Did you later find out you'd qualified for one you missed? Would a one-page checker help?
  - **Applied:** 3 of 5. One looked but never applied; one never looked ("I assumed scholarships were mainly for people with very high grades").
  - **How they found awards:** 2 of 5 found at least one award only through a link a senior or coursemate sent; the others through school emails or searching online. One scrolls past school financial aid emails.
  - **Time:** from under 10 minutes (with a direct link) to about two hours over several evenings comparing requirements and deadlines. One gave up after 40 minutes, unsure how to count household income.
  - **Missed awards:** 1 of 5 found out after the deadline that they qualified for a scholarship; 2 don't know whether they qualified.
  - **Would a one-page checker help:** 3 yes, 1 maybe ("without creating an account or entering my exact family income"), 1 probably not unless it showed other awards too.
  - **What they asked for, and where Scholaria stands:**

    | Asked for | In Scholaria |
    |---|---|
    | Which awards are still open, and when they close | Deadline badges and a "When to apply" line; only 18 of 916 awards publish a deadline |
    | What documents to prepare before starting | Document checklist on every award page |
    | What counts as household income, in plain English | Hint on the form ("Gross, before CPF, everyone in the household combined") |
    | No account, no exact income | No account and nothing stored; income is needed for need-based awards but never saved or put in a URL |
    | Other awards I could apply for too | Top 5 per tab plus the full list of other matches |
- **Blind test (9 Dec 2026):** 30 fictional students (5 per university, with edge cases such as nett vs gross income, part-time study and private property). The expected awards for each were researched from official university, MOE and community pages only, never from Scholaria's data or matcher. We compared Scholaria's top 5 in each tab with that key: before fixes it found 37 of 117 expected awards (32%) and showed 13 awards the student does not qualify for. The fixes it pointed to (no-income-rule bursaries as "needs info", the MOE bursary tier amount, the HEB lower income bound, dropping long-closed awards, nett income for SINDA) brought it to **68 of 117 (58%) with 3 borderline wrong picks**. Most remaining misses are awards not yet in our data (external community bursaries, SUSS study grants). Method and results: [blind-test.md](blind-test.md).
- **Extraction quality:** 97.5% of 6,288 fields at or above the 0.6 confidence gate; 536 records checked by the team.
- **Tests:** 207 automated tests in GitHub Actions on every push (93 backend, 93 frontend, 21 Playwright end-to-end), plus a parity test (TypeScript and Python agree on every award × 120 profiles).
- **Accuracy spot check (8 Dec 2026):** 20 random awards checked by hand against their official pages ([spot_check.md](spot_check.md)). 105 of 116 checkable fields match (91%). 1 was wrong (the page had changed since collection), 7 were left blank where the page states a value (shown to students as "needs more info"), and 3 SIT citizenships were inferred. The wrong value and the blanks are fixed (`data/patches/spot_check_fixes_2026-12-08.json`), and because the blanks pointed to a SUTD-wide gap, every SUTD page was re-read: 54 amounts and 32 income limits filled.

## 9. Next steps

- Accounts with deadline reminders, on Supabase (Postgres + auth). Today the site stores nothing and reads awards from the repo.
- An admin page on Supabase where financial aid offices correct their own records.
- More institutions (polytechnics, ITE, private unis) and external scholarships.
- Collect application outcomes, then train a GNN or recommender on them.
- Scheduled re-scraping to keep data fresh.
- Financial aid offices correct their own records through the patch files.
- Stacking advisor: a full "which combination pays most" plan, once more awards publish their stacking rules, possibly over a graph of awards, donors and criteria.

---

## Appendix: Demo script (3 min, live or recorded)

Before you start: run the frontend (and the backend with an API key if you want the AI text), open http://localhost:3000 in a fresh tab, browser zoom 100%.

| Time | Scene | Click / show | Say |
|---|---|---|---|
| 0:00-0:20 | Hook | Landing page hero | "916 bursaries, grants and scholarships across six universities. SIT alone has 317. Only 18 publish a deadline. Most students check two." |
| 0:20-0:35 | Problem | Survey slide (or an SIT award page) | "In our survey, 3 of 5 students weren't sure they got every award they qualified for. One found out about a scholarship after it closed. Two found an award only because a friend sent the link." |
| 0:35-1:00 | The form | Open **/check?demo=1** → **Fill demo student** → point at the PCI line → **Show my matches** | "One page, no sign-up. We work out per capita income and your government bursary tier for you." |
| 1:00-1:30 | Top 5 | Summary box (likely, possible, highest award) → #1 card: the "✦ Scholaria Advisor · AI" line → **Why it fits** | "Rules decide who's eligible; the AI Advisor only explains why each pick fits you." |
| 1:30-1:50 | Honesty | **Scholarships** toggle → Sang Nila Utama: "Possible match" + "Check first" | "S$15,000, but SIT picks 'deserving' students, so we never call it a sure match." |
| 1:50-2:10 | Coach + stacking | **How to apply** on a top card → the Coach's plan and the Stacking Advisor; back on results, **Save as PDF** | "The Coach plans your application, we flag awards you can't hold together, and you can take the plan with you." |
| (optional, +10 s) | Browse | **Browse awards** in the top bar → search "engineering" → tick **Deadline still open** | "No details at all? Search all 916 awards and filter by uni, type, open deadline or bond." |
| 2:10-2:35 | How it's built | Architecture diagram (section 3) | "Claude extracted the data; rules decide; Claude only explains, and code checks every ID and quote. 207 tests; the frontend and backend agree on every award × 120 students; and a hand check of 20 random awards found 91% of fields match the official page." |
| 2:35-3:00 | Impact + next | Slide | User-try numbers, next steps (polytechnics, reminders, aid offices editing their own data), team. |
