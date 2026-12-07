# OpenDoors AI: Project Documentation <!-- TODO: confirm final name -->

Contents: [Problem and users](#1-problem-and-users) · [Existing solutions](#2-existing-solutions) · [Architecture](#3-architecture) · [AI design](#4-ai-design-and-why-its-meaningful) · [Data pipeline](#5-data-pipeline) · [Key decisions](#6-key-decisions) · [Limitations](#7-limitations) · [Impact evidence](#8-impact-evidence) · [Next steps](#9-next-steps) · [Demo video script](#appendix-demo-video-script-2-3-min)

## 1. Problem and users

**Who it's for:** undergraduates at Singapore's six autonomous universities (NUS, NTU, SMU, SUTD, SIT, SUSS), especially students from lower-income households and first-generation students who don't know what to search for.

**The problem:** 2,000+ awards (SIT alone has about 330-350), each with different criteria (PCI caps, citizenship, course, year, race for community bursaries), deadlines and bonds, spread across many pages. Students give up or apply only to the awards they've heard of.

TODO: 2-3 survey findings that confirm the problem (see section 8).

## 2. Existing solutions

| Option | What it does | Gap we fill |
|---|---|---|
| BrightSparks | Scholarship listings and articles | You search and read yourself; no eligibility check against your situation |
| ScholarshipGuide | Directory of scholarships | Same; little coverage of bursaries and grants |
| University portals | Each uni's own award list | One uni at a time, inconsistent formats, no ranking |
| **OpenDoors AI** | Checks eligibility for you across all six unis, ranks a top 5, explains and coaches | |

TODO: verify the gaps above against each site before submission.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Offline data pipeline
    P[Award web pages] --> X[Messy-page extraction<br/>Claude Sonnet 5.5]
    X --> J[Typed field classification<br/>TypeSafe AI Jev<br/>Claude fallback]
    J --> V{Per-field confidence<br/>+ source quote}
    V -->|high| DB[(SQLite awards.db)]
    V -->|low| F[Flagged for review] --> DB
  end
  subgraph App
    U[Student: one-page form] --> FE[Next.js frontend]
    FE --> API[FastAPI]
    API --> PCI[PCI calculator]
    PCI --> R[Deterministic eligibility rules]
    DB --> R
    R --> S[Weighted scoring<br/>fit, amount, deadline, bond]
    S --> T5[Top 5 award IDs]
    T5 --> LG[Claude agents<br/>Pydantic structured outputs]
    LG --> ADV[Advisor]
    LG --> CO[Application Coach]
    LG -.stretch.-> ST[Stacking advisor<br/>NetworkX graph]
    ADV & CO & ST --> IDV[Award ID validation]
    IDV --> FE
  end
```

TODO: short walk-through of one request end to end (form submit to response, with timings).

## 4. AI design and why it's meaningful

- **Extraction (offline):** turns 2,000+ unstructured award pages into structured records. Without it, covering all six unis in a hackathon isn't possible. This is where AI does work a human team can't do at this scale.
- **Advisor agent:** explains *why* each award fits this student, quotes and links the source, flags bonds and catches.
- **Application Coach:** document checklist, deadlines, essay angles and feedback on drafts.
- *(Stretch)* **Stacking advisor:** reasons over the knowledge graph about which awards can be combined.

**Guardrails ("AI picks, code validates"):**
- The LLM never decides eligibility or ranking. Rules and a formula do, so results are reproducible and explainable.
- Agents only receive award IDs from code, and every ID they mention is validated against the database before display.
- Extracted fields carry a confidence score and a source quote; low-confidence fields show as "needs info" instead of guessing.

TODO: prompt design notes, model settings, cost per request.

## 5. Data pipeline

1. **Collect:** TODO (scraper per uni, list of source URLs, date scraped).
2. **Extract:** Claude Sonnet 5.5 reads each messy page and fills a Pydantic schema per award (structured output): name, provider, amount (value, currency, basis), PCI cap, citizenship, eligible courses/years, race (community bursaries only), deadline, bond, stacking rules, documents, source URL. Combined criteria are stored as AND/OR rule trees.
3. **Classify + confidence gate:** TypeSafe AI's Jev model (a typed-decision model, no text generation) classifies fields into fixed types with a confidence score, for example citizenship category, course cluster, award type, bond yes/no. It sits behind one `FieldClassifier` interface with a Claude fallback, so the pipeline still runs without a Jev key. Each field keeps a supporting quote. Below threshold TODO → field set to unknown and the award flagged "needs info".
4. **Store:** SQLite (`data/awards.db`). `null` = unknown, `["ANY"]` = explicitly unrestricted.
5. **Graph (stretch):** NetworkX graph of awards, donors and criteria, built from SQLite.

**Coverage table:** TODO

| Uni | Awards found | Extracted | Flagged |
|---|---|---|---|
| NUS | | | |
| NTU | | | |
| SMU | | | |
| SUTD | | | |
| SIT | | | |
| SUSS | | | |

## 6. Key decisions

| Decision | Why | Alternative considered |
|---|---|---|
| Rules + AI, not a trained model | No labelled outcome data; eligibility is rule-based by nature; must be explainable | Trained classifier/recommender |
| No GNN (yet) | No outcome data to learn from; pitched as future work once outcomes are collected | GNN over the award graph |
| No LLM in ranking | Reproducible, testable, auditable results | LLM-ranked results |
| One page, no sign-up | Lowest friction; no personal data stored | Accounts + profile |
| Income + household size, PCI computed | Students rarely know their PCI; no document upload | Ask for PCI / upload payslips |
| Race optional, used only for community bursaries | Inclusion and privacy | Required field |
| All six autonomous unis | Bigger impact; made feasible by the extraction pipeline | SIT only |
| SQLite, no hosted DB | Judges can run it locally with seed data | Hosted Postgres |
| Pydantic structured outputs, "AI picks, code validates IDs" | Agent output is typed; every award ID is checked against the DB before display | Free-text agent output; LangGraph orchestration (not needed for a fixed flow) |
| Claude for extraction, Jev for typed classification | Claude handles messy pages; Jev gives typed answers with a confidence score for gating. One interface with a Claude fallback | Claude only |
| Hand-written test cases, answers written before running | Catches rule bugs honestly; added progressively as rules are built | Large generated test set |

## 7. Limitations

- Extraction can be wrong; mitigated by confidence gating and source quotes, not eliminated.
- Data is a snapshot (scraped TODO date); awards and deadlines change.
- "Likely meets" is not a guarantee; final decisions rest with each provider.
- Interview, merit and essay-based criteria can't be fully checked by rules.
- TODO: anything else found during testing.

## 8. Impact evidence

- **Survey:** 15-20 students. TODO: questions, results, key quotes.
- **User tries:** 3-5 students use the app. TODO: awards found that they didn't know about, time taken vs. searching manually, feedback.
- **Extraction quality:** TODO: share of fields above confidence threshold; spot-check notes.

## 9. Next steps

- Accounts with deadline reminders.
- More institutions (polytechnics, ITE, private unis) and external scholarships.
- Collect application outcomes, then train a GNN or recommender on them.
- Scheduled re-scraping to keep data fresh.
- TODO: multilingual support, partnership with uni financial aid offices.

---

## Appendix: Demo video script (2-3 min)

| Time | Scene | What we show / say |
|---|---|---|
| 0:00-0:20 | Hook | A real student scenario (persona). "2,000+ awards across six unis. Most students check two." |
| 0:20-0:40 | Problem | Scrolling through scattered uni pages and listing sites; survey stat. |
| 0:40-1:20 | Form → top 5 | Fill the one-page form live; PCI calculated; top 5 with likely meets / needs info. |
| 1:20-1:50 | Advisor | Explanation of one pick, source quote and link, bond flag. |
| 1:50-2:15 | Coach | Checklist, deadline, essay angle feedback. *(Stacking/graph if built.)* |
| 2:15-2:35 | How it's built | Architecture diagram; "AI picks, code validates"; extraction at scale. |
| 2:35-3:00 | Impact + next | User-test results, survey numbers, next steps, team. |

TODO: assign narrator and screen recorder; record by Wed 9 PM freeze.
