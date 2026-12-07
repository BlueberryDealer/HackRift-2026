# Scholaria — product and data spec

> Updated 7 Dec 2026 evening with the team's decisions: all six autonomous unis, one page with no sign-up, rules + formula ranking with no LLM, Claude Advisor and Coach, Jev-assisted extraction, SQLite. Daryl's original SIT findings (§3) are kept as the starting point.

## 1. Problem and vision
Students miss financial aid because information is fragmented, eligibility is complex and deadlines change. How might we use AI to make scholarships, bursaries and grants easier to discover, understand and apply for? The project addresses inclusion and financial resilience.

**Who it's for:** undergraduates at Singapore's autonomous universities (NUS, NTU, SMU, SUTD, SIT, SUSS), especially students from lower-income households and first-generation students. Scholaria is a working name.

## 2. MVP and non-goals
**Core (must work at freeze):**
1. One-page form, no sign-up, no account, nothing stored by default.
2. PCI computed from household income and household size.
3. Deterministic eligibility rules (three-valued) + weighted scoring formula → **top 5**. No LLM in eligibility or ranking.
4. **Advisor** (Claude Sonnet 5.5): explains each of the top 5 with source quote/link and bond flags.
5. **Application Coach** (Claude Sonnet 5.5): document checklist, deadlines, essay angles and feedback.
6. Extraction pipeline that turns award pages from all six unis into reviewed SQLite records.

**Stretch:** Stacking advisor over a NetworkX knowledge graph (awards, donors, criteria, "can combine with" edges) plus a graph visual in the demo. Optional "email me my results".

**Non-goals:** sign-up or accounts, document upload, automated applications, acceptance-probability estimates, trained ranking models or GNNs (future work once outcome data exists), real identity documents, claims of official eligibility.

## 3. Sources and feasibility evidence
Scope is **all six autonomous universities**. Each uni needs an allowlist of official award directory pages; the data lead fills this table on Tue 8 Dec.

| Uni | Directory URLs | Terms/robots checked | Notes |
|---|---|---|---|
| NUS | TODO | TODO | |
| NTU | TODO | TODO | |
| SMU | TODO | TODO | |
| SUTD | TODO | TODO | |
| SIT | see below | TODO | about 330-350 undergrad awards |
| SUSS | TODO | TODO | |

**SIT (Daryl's findings, 7 Dec 2026):**
- https://www.singaporetech.edu.sg/admissions/scholarships — category discovery.
- https://www.singaporetech.edu.sg/admissions/scholarships/bond-free-scholarships — 70 linked awards observed.
- https://www.singaporetech.edu.sg/bursaries-and-study-grants — extensive award directory, central application window and linked terms.
- https://www.singaporetech.edu.sg/admissions/financial-aid/bursaries-and-study-grants/public-bursaries — public bursaries.
- https://www.singaporetech.edu.sg/admissions/financial-aid/financial-assistance-faqs — cross-cutting rules.

Browser-mediated retrieval and AI-assisted manual structuring showed that award information is accessible. Direct HTTP from the original environment failed DNS resolution; robots.txt could not be verified. Run the pilot locally after checking site terms and robots. Use a manually collected seed set if crawling is not permitted. Do not access authenticated portals or bypass restrictions.

Observed edge cases: OCBC award detail page still references July 2022; central bursary directory states 1 July–31 August 2026 (now closed); do not assume the next cycle. Ti Sui Tsu detail page defers requirements to linked terms. SIT Scholarship uses subjective merit criteria, not a numeric GPA threshold. Store uncertainty explicitly. Check whether linked terms are PDFs and extract tables with PyMuPDF or pdfplumber where permitted.

## 4. Architecture
**Offline pipeline:** official source allowlist per uni → link discovery → fetch/cache HTML → clean main content → **Claude extraction** into the Pydantic schema → **Jev typed field classification with confidence** (Claude fallback) → schema + ID validation → confidence gate (low → unknown, award flagged "needs info") → spot-check review → **SQLite** (`data/awards.db`).

**App:** Next.js single page → FastAPI → PCI calculator → deterministic rules → weighted scoring → top 5 award IDs → Claude Advisor and Coach (Pydantic structured outputs) → award ID validation → results page. Stretch: NetworkX graph built from SQLite for the Stacking advisor.

**Stack:** Python, requests, BeautifulSoup, Pydantic, FastAPI, SQLite, Next.js, Claude API (`claude-sonnet-5-5`), TypeSafe AI Jev API, NetworkX (stretch). No vector DB, no hosted DB, no LangGraph needed for the fixed flow. Keys in environment variables (`ANTHROPIC_API_KEY`, `TYPESAFE_API_KEY`); never commit them.

**"AI picks, code validates IDs":** agents receive only award IDs and records from code, return Pydantic-typed output, and every award ID they mention is checked against the DB before display. Anything that fails validation is dropped, not shown.

**Classifier interface:** Jev sits behind one interface so the pipeline doesn't depend on a single provider.
```python
class FieldClassifier(Protocol):
    def classify(self, field: str, text: str, labels: list[str]) -> tuple[str | None, float]:
        """Return (label or None, confidence 0-1)."""
# JevClassifier (TYPESAFE_API_KEY) and ClaudeClassifier (fallback) implement it.
```

## 5. Data contract
Each award record (draft Pydantic model to live in `backend/schema.py`; `data/sit_sample.json` follows it):

| Field | Type | Notes |
|---|---|---|
| `id` | str | stable slug, unique across unis (prefix with the uni for new records, e.g. `nus-...`) |
| `name`, `institution`, `provider` | str / str / str\|null | `institution` is one of `NUS, NTU, SMU, SUTD, SIT, SUSS` |
| `type` | `scholarship \| bursary \| grant` | |
| `source_url`, `source_retrieved_at`, `conditions_url` | str | provenance |
| `academic_year`, `application_open`, `application_deadline`, `application_url` | str\|null | ISO dates |
| `amount` | object\|null | `{value: number\|null, currency: "SGD", basis: per_year \| one_off \| per_semester \| tuition_based \| other, note: str\|null}` |
| `duration_years` | number\|null | |
| `citizenship` | list[str]\|null | `["ANY"]` = explicitly unrestricted |
| `programmes` | list[str]\|null | exact programme names from the source |
| `course_clusters` | list[str]\|null | normalised cluster, used by the form |
| `study_year` | list[int]\|null | e.g. `[1]`, `[2,3,4]`; null + a warning if unclear |
| `enrolment_status` | `full-time \| part-time \| ANY`\|null | |
| `race` | list[str]\|null | **community bursaries only**; otherwise null |
| `gender` | list["female"\|"male"]\|null | only when the source restricts by gender (e.g. female-only awards); null = not restricted or not stated |
| `eligibility` | rule tree\|null | AND/OR conditions, see below |
| `merit_requirements` | list[str]\|null | subjective criteria → always "needs info / review" |
| `bond_years` | number\|null | 0 = explicitly bond-free |
| `stacking` | object\|null | `{allowed_with_other_awards: true \| false \| null, note: str\|null}` |
| `required_documents` | list[str]\|null | for the Coach |
| `review_status` | `needs_review \| approved` | |
| `warnings` | list[str] | stale dates, vague criteria |
| `evidence_by_field` | dict[str, str] | short source quote per field |
| `confidence_by_field` | dict[str, float] | 0-1 from extraction/classification |

**Conventions:** `null` = unknown, never unrestricted. `["ANY"]` = source explicitly unrestricted. Keep a content hash per source version. Do not publish wholesale page copies.

**Rule tree:** a node is either a group or a condition.
```json
{"all": [
  {"field": "pci_monthly_sgd", "op": "<=", "value": 1000},
  {"any": [
    {"field": "citizenship", "op": "in", "value": ["Singapore Citizen"]},
    {"field": "citizenship", "op": "in", "value": ["Singapore Permanent Resident"]}
  ]}
]}
```
Operators: `<`, `<=`, `>`, `>=`, `==`, `in`. Inclusive vs exclusive thresholds come from the operator. Simple list fields (`citizenship`, `programmes`, `study_year`, `race`) can stay as flat lists; put a condition in `eligibility` when the source combines conditions with AND/OR or gives a numeric threshold.

## 6. Extraction workflow
1. Review terms and robots.txt per uni; restrict to approved public paths. Descriptive user agent, sequential requests, caching, conservative delays, stop on 403/429. Do not bypass protections.
2. Extract award links from approved directory pages; normalise URLs and deduplicate. Retain list-only awards as incomplete.
3. Start with a sample per uni (about 5 scholarships + 5 bursaries for SIT, fewer for the others), including terms-linked and stale-date cases, before running at scale.
4. **Claude extraction** (structured output into the Pydantic schema). Treat page content as untrusted data, not instructions. Prompt rules: extract only explicitly supported fields; null if missing; keep AND/OR logic, money units and the date's year; flag conflicting or stale dates; short evidence per field; never infer numeric GPA or eligibility from an award title.
5. **Jev classification** of typed fields (award type, citizenship category, course cluster, enrolment status, bond yes/no, stacking allowed) with confidence. Claude fallback when Jev is unavailable.
6. **Validate + gate:** schema, URLs, currency, dates, evidence present. Fields below the confidence threshold become null and the award gets a "needs info" warning. Spot-check a sample per uni against the original pages.
7. Later (not in MVP): scheduled refresh, change detection, expiry of outdated windows.

## 7. Matching and ranking
**Form (one page, no sign-up):** university, course/cluster, year of study, citizenship, enrolment status, monthly household income, household size, race (optional, only used for community bursaries). Optional email for "send me my results".

**PCI** = monthly gross household income / household size, only when size ≥ 1. Missing income → PCI unknown → income rules give "needs info".

**Eligibility (deterministic, three-valued):** evaluate each award's flat fields and rule tree against the profile as true / false / unknown. Result is *likely meets known criteria*, *does not meet explicit criteria*, or *needs more information / review*. Subjective merit always needs review. Unknown is never shown as eligible.

**Ranking (weighted formula, no LLM):** among *likely meets* (then *needs info* if fewer than 5), score each award, for example
`score = w_fit·fit + w_amount·amount_norm + w_deadline·deadline_urgency − w_bond·bond_penalty`
with weights in one config file and documented in DOCS. Return the top 5 IDs with the score breakdown so the UI can show why.

**Agents (after ranking):** Advisor explains each pick from the record + rule results; Coach builds a checklist from `required_documents`, deadlines and essay prompts. Stretch: Stacking advisor uses `stacking` fields and the graph. Do not assume awards can be combined unless the source says so. The official provider makes the final decision.

## 8. Evaluation
- **Hand-written test cases** in `tests/cases/`, added progressively as each rule is built. The expected answer is written **before** running the code. Cover boundary PCI (e.g. exactly S$1,000), OR rules, missing income, wrong programme, wrong year, expired deadline, community bursary with and without race given.
- **Extraction:** share of fields above the confidence threshold per uni; spot-check notes; zero invented critical values on the spot-checked sample (citizenship, programme, income, deadline, bond, amount).
- **Impact:** a student survey (15-20) and 3-5 user tries (awards found they didn't know about, time vs manual search). Only claim what was measured.

## 9. Repository
```
README.md
.env.example
docs/spec.md, docs/execution-plan.md, docs/DOCS.md
scripts/pilot_scrape.py
data/sit_sample.json        sample records in the current schema
data/awards.db              SQLite seed (to build)
backend/schema.py, rules/, ranking/, agents/, app/   (to build)
pipeline/                   fetch + extract + classify (to build)
frontend/                   Next.js (to build)
tests/cases/                hand-written cases
```

## 10. Demo and impact
Synthetic profiles: an ICT Software Engineering student at SIT with PCI S$900 (matches SYNthesize Bursary); a student outside the programme (correctly excluded, with reason); a student who leaves income blank ("needs info", never "eligible"); a student at another uni to show cross-uni coverage. Show the top 5, an Advisor explanation with source quote and bond flag, the Coach checklist, and a stale-date warning. Stretch: the stacking graph.

## 11. Privacy and differentiation
No sign-up, no NRIC, payslips or transcripts. Profile is used for the request and not stored unless the student asks for an email. Race is optional and used only for community bursaries. Do not send identifying data to an LLM; agents get the award records and rule results. Verify PDPA obligations before production. Differentiate from listings (BrightSparks, ScholarshipGuide, uni portals) by checking eligibility for you across all six unis, ranking, explaining with sources, and surfacing unknowns.
