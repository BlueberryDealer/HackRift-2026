# Scholaria: Project Documentation

Contents: [Problem and users](#1-problem-and-users) · [Existing solutions](#2-existing-solutions) · [Architecture](#3-architecture) · [AI design](#4-ai-design-and-why-its-meaningful) · [Data pipeline](#5-data-pipeline) · [Key decisions](#6-key-decisions) · [Limitations](#7-limitations) · [Impact evidence](#8-impact-evidence) · [Next steps](#9-next-steps) · [Demo script](#appendix-demo-script-3-min-live-or-recorded)

## 1. Problem and users

**Who it's for:** undergraduates at Singapore's six autonomous universities (NUS, NTU, SMU, SUTD, SIT, SUSS), especially students from lower-income households and first-generation students who don't know what to search for.

**The problem:** financial aid is spread across hundreds of separate pages, each with its own criteria (per capita income caps, citizenship, programme, year, race for community bursaries), deadlines and bonds. Students give up, or apply only to the awards they've heard of.

What our own data shows (collected 8 Oct to 7 Dec 2026):
- **514 awards** across six universities plus national schemes; **SIT alone lists 316**.
- Only **130** give a dollar amount and only **16** publish an application deadline.
- 296 bursaries state no income limit, and most scholarships are judged on merit, so a student can't tell from the page whether to apply.

Survey (20 students; details in section 8):
- 8 of 20 missed an award or aren't sure they got every award they qualified for; 3 found out about one they met only after it closed.
- 8 of 20 found at least one award only because someone told them (a friend, parent, adviser or lecturer).
- 3 of 20 got stuck on household income; one gave up after 40 minutes.

## 2. Existing solutions

| Option | What it does | Gap we fill |
|---|---|---|
| BrightSparks | Scholarship listings and articles | You search and read yourself; no eligibility check against your situation |
| ScholarshipGuide | Directory of scholarships | Same; little coverage of bursaries and grants |
| University portals | Each uni's own award list | One uni at a time, inconsistent formats, no ranking |
| **Scholaria** | Checks eligibility for you across all six unis, ranks a top 5, explains and coaches | |

_Checked against each site before submission: confirm the gaps above are still true on the day._

## 3. Architecture

```mermaid
flowchart LR
  subgraph Offline data pipeline
    P[Award web pages] --> X[Messy-page extraction<br/>Claude Sonnet 5.5]
    X --> J[Typed field classification<br/>TypeSafe AI Jev<br/>Claude fallback]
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
    T5 --> AI[Claude: explain only<br/>structured output, cached]
    AI --> VAL[Code checks IDs and quotes]
    VAL --> FE
  end
```

**One request, end to end:** the form saves the profile in the browser tab (sessionStorage, never the URL) and posts it to `/api/match`. The rules check all 514 awards and rank them in well under a second, and the results page shows them straight away. If the backend has an API key, a second request asks Claude to explain the top 5 of each tab; the explanations replace the rule-only text a few seconds later. Nothing about the student is stored or logged.

## 4. AI design and why it's meaningful

- **Extraction (offline):** turned hundreds of unstructured award pages into 515 structured records, each field with a source quote and a confidence score. Without it, covering six universities in a hackathon isn't possible. This is where AI does work a human team can't do at this scale.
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
- Agents only receive award IDs from code, and every ID they mention is validated against the database before display.
- Extracted fields carry a confidence score and a source quote; low-confidence fields show as "needs info" instead of guessing.

**Model settings:** `claude-sonnet-5-5`, structured output (Pydantic), effort `low`, one call per search, LRU-cached by profile and shortlist, 60 s timeout with fallback to the rule-only explanations. Shortlist: top 5 per tab (`RERANK_PER_TAB`).

## 5. Data pipeline

1. **Collect:** official university and agency pages, fetched politely (SIT pilot fetcher in `scripts/pilot_scrape.py`, the rest read in a browser), 8 Oct to 7 Dec 2026. Raw page text stays out of git (`data/raw/`).
2. **Extract:** Claude Sonnet 5.5 reads each messy page and fills a Pydantic schema per award (structured output): name, provider, amount (value, currency, basis), PCI cap, citizenship, eligible courses/years, race (community bursaries only), deadline, bond, stacking rules, documents, source URL. Combined criteria are stored as AND/OR rule trees.
3. **Classify + confidence gate:** TypeSafe AI's Jev model (a typed-decision model, no text generation) classifies fields into fixed types with a confidence score, for example citizenship category, course cluster, award type, bond yes/no. It sits behind one `FieldClassifier` interface with a Claude fallback, so the pipeline still runs without a Jev key. Each field keeps a supporting quote. Below 0.6 the field counts as unknown and the award shows "needs more info".
4. **Store:** one JSON file per university in `data/`, loaded into SQLite (`data/awards.db`). `null` = unknown, `["ANY"]` = explicitly unrestricted. Corrections go in as merge-safe patches (`data/patches/`, `scripts/apply_field_patch.py`): they only fill empty fields and validate every record.
5. **Graph (stretch):** NetworkX graph of awards, donors and criteria, built from SQLite.

**Coverage:** 4,620 extracted fields, **96.5%** at or above the 0.6 confidence gate.

| Source | Awards | Checked by the team | Still needs review | Amount known |
|---|---|---|---|---|
| National schemes (any uni) | 8 | 0 | 8 | 6 |
| NUS | 16 | 6 | 10 | 15 |
| NTU | 5 | 0 | 5 | 2 |
| SMU | 45 | 23 | 22 | 44 |
| SUTD | 115 | 4 | 111 | 57 |
| SIT | 316 | 264 | 52 | 74 |
| SUSS | 9 | 0 | 9 | 9 |
| **Total** | **514** | **297** | **217** | **207** |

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
| Pydantic structured outputs, "AI picks, code validates IDs" | Agent output is typed; every award ID is checked against the DB before display | Free-text agent output; LangGraph orchestration (not needed for a fixed flow) |
| Claude for extraction, Jev for typed classification | Claude handles messy pages; Jev gives typed answers with a confidence score for gating. One interface with a Claude fallback | Claude only |
| Hand-written test cases, answers written before running | Catches rule bugs honestly; added progressively as rules are built | Large generated test set |

## 7. Limitations

- Extraction can be wrong; mitigated by confidence gating and source quotes, not eliminated.
- Data is a snapshot (8 Oct to 7 Dec 2026); awards and deadlines change.
- "Likely meets" is not a guarantee; final decisions rest with each provider.
- Interview, merit and essay-based criteria can't be fully checked by rules.
- 217 of 514 records haven't been checked by the team yet (they get a small ranking penalty; students don't see a badge).
- Many SIT bursaries have identical records (no amount, no deadline, open to all programmes), so they tie in the ranking.

## 8. Impact evidence

- **Survey (20 students, Dec 2026):**
  - Questions: Have you applied? How did you find them? Roughly how long did it take? Did you later find out you'd qualified for one you missed? Would a one-page checker help?
  - **Applied:** 12 of 20. 6 looked but didn't apply: one gave up over household income, one stopped when they couldn't get the documents in time, one couldn't tell which awards were still running, one was put off by bond terms, and two have only just started. 2 never looked ("I assumed scholarships were mainly for people with very high grades").
  - **How they found awards:** 8 of 20 found at least one award only because someone told them: a friend, coursemate or parent (4), or an adviser, lecturer or student services (4). The rest found them through school channels (emails, the student or fees portal, the admissions page, orientation slides, the school's Instagram), searching online, or an open-house brochure.
  - **Time:** from under 10 minutes (with a direct link or after asking student services) to about two hours over several evenings comparing requirements and deadlines. What took the time:
    - household income: one gave up after 40 minutes; one read the FAQs twice to work out income per person; one wasn't sure which period of income to use
    - bond terms: two spent most of 30 to 60 minutes reading them
    - comparing criteria across tabs
    - old links that led to closed application pages
  - **Missed awards:** 3 of 20 found out after the deadline that they qualified for one, two of them awards for their own course or programme. 5 don't know whether they qualified. One found a scholarship that closes before their results come out.
  - **Would a one-page checker help:** 11 yes, 6 maybe or a little, 3 probably not. Of the 3, two had a clear school page already; one of those would still use it to see awards outside school.
  - **What they asked for, and where Scholaria stands:**

    | Asked for | In Scholaria |
    |---|---|
    | Which awards are still open, and when the next window opens | Deadline badges and a "When to apply" line; only 16 of 514 awards publish a deadline |
    | What documents to prepare before starting | Document checklist on every award page |
    | What counts as household income, with an example | Hint on the form ("Gross, before CPF, everyone in the household combined"), and per capita income worked out as they type |
    | Bond terms easy to spot; compare awards with and without a bond | Bond badge on every card and a Bond row on the award page; ranking shows the bond ("2-year bond −10") |
    | Filter by course and year; show programme-specific awards | The form takes programme and year; awards only for their programme rank higher ("Only for your programme +12") |
    | Current dates and a link back to the official page | Every award page links to its official page; data is a snapshot from 8 Oct to 7 Dec 2026 |
    | No account, no exact income | No account and nothing stored; income is needed for need-based awards but never saved or put in a URL |
    | Other awards I could apply for too, including outside school | Top 5 per tab plus the full list of other matches, including national schemes |
    | Someone to ask if my situation doesn't fit | Not built; award pages link to the official page. Ask Scholaria answers questions but doesn't replace the financial aid office |
    | Help with the personal statement | Partly: the Application Coach gives an application plan, not essay feedback |
- **User tries:** 3-5 students use the app. _Add: awards found that they didn't know about, time taken vs. searching manually, feedback._
- **Extraction quality:** 96.5% of 4,620 fields at or above the 0.6 confidence gate; 297 records checked by the team. Tests: 63 backend + 60 frontend, plus a parity test (TypeScript and Python agree on 514 awards × 80 profiles).
- **Accuracy spot check (8 Dec 2026):** 20 random awards checked by hand against their official pages ([spot_check.md](spot_check.md)). 105 of 116 checkable fields match (91%). 1 was wrong (the page had changed since collection), 7 were left blank where the page states a value (shown to students as "needs more info"), and 3 SIT citizenships were inferred. The wrong value and the blanks are fixed (`data/patches/spot_check_fixes_2026-12-08.json`), and because the blanks pointed to a SUTD-wide gap, every SUTD page was re-read: 54 amounts and 32 income limits filled.

## 9. Next steps

- Accounts with deadline reminders, on Supabase (Postgres + auth). Today the site stores nothing and reads awards from the repo.
- An admin page on Supabase where financial aid offices correct their own records.
- More institutions (polytechnics, ITE, private unis) and external scholarships.
- Collect application outcomes, then train a GNN or recommender on them.
- Scheduled re-scraping to keep data fresh.
- Financial aid offices correct their own records through the patch files.
- Stacking advisor: a full "which combination pays most" plan, once more awards publish their stacking rules.

---

## Appendix: Demo script (3 min, live or recorded)

Before you start: run the frontend (and the backend with an API key if you want the AI text), open http://localhost:3000 in a fresh tab, browser zoom 100%.

| Time | Scene | Click / show | Say |
|---|---|---|---|
| 0:00-0:20 | Hook | Landing page hero | "514 bursaries, grants and scholarships across six universities. SIT alone has 316. Only 16 publish a deadline. Most students check two." |
| 0:20-0:35 | Problem | Survey slide (or an SIT award page) | "We asked 20 students. 8 missed an award or aren't sure they got everything they qualified for; 3 found out only after it closed. 8 found an award only because someone told them about it." |
| 0:35-1:00 | The form | Open **/check?demo=1** → **Fill demo student** → point at the PCI line → **Show my matches** | "One page, no sign-up. We work out per capita income and your government bursary tier for you." |
| 1:00-1:30 | Top 5 | Summary box (likely, possible, highest award) → #1 card: the "✦ Scholaria Advisor · AI" line → **Why it fits** | "Rules decide who's eligible; the AI Advisor only explains why each pick fits you." |
| 1:30-1:50 | Honesty | **Scholarships** toggle → Sang Nila Utama: "Possible match" + "Check first" | "S$15,000, but SIT picks 'deserving' students, so we never call it a sure match." |
| 1:50-2:10 | Coach + stacking | **How to apply** on a top card → the Coach's plan and the Stacking Advisor; back on results, **Save as PDF** | "The Coach plans your application, we flag awards you can't hold together, and you can take the plan with you." |
| (optional, +10 s) | Browse | **Browse awards** in the top bar → search "engineering" → tick **Deadline still open** | "No details at all? Search all 514 awards and filter by uni, type, open deadline or bond." |
| 2:10-2:35 | How it's built | Architecture diagram (section 3) | "Claude extracted the data; rules decide; Claude only explains, and code checks every ID and quote. 123 tests; the frontend and backend agree on 514 awards × 80 students; and a hand check of 20 random awards found 91% of fields match the official page." |
| 2:35-3:00 | Impact + next | Slide | User-try numbers, next steps (polytechnics, reminders, aid offices editing their own data), team. |

_Assign a narrator and a screen recorder; record a backup by the Wed 9 PM freeze and link it in the README._
