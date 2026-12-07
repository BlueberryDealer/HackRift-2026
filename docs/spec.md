# OpenDoors AI — Hackathon handoff plan

## 1. Problem and vision
Students miss financial aid and educational opportunities because information is fragmented, eligibility is complex and deadlines change. How might we use AI to make scholarships and bursaries easier to discover, understand and apply for? The project primarily addresses inclusion and financial resilience. Start with SIT undergraduates, then expand to other Singapore universities and wider assistance schemes. OpenDoors AI is a working name.

## 2. MVP and non-goals
Build an end-to-end demonstration: ingest official SIT award pages, extract structured requirements, validate them, match synthetic student profiles and display explained recommendations with sources and application steps. Target 30–50 reviewed records if time permits; 5–10 are enough for the first integration test. Include scholarships, bursaries and study grants. Do not automate applications, estimate acceptance probability without data, collect real identity documents, or claim official eligibility. Wider Asia and full social assistance are future scope.

## 3. Sources and feasibility evidence (7 Dec 2026)
- https://www.singaporetech.edu.sg/admissions/scholarships — category discovery.
- https://www.singaporetech.edu.sg/admissions/scholarships/bond-free-scholarships — 70 linked awards observed.
- https://www.singaporetech.edu.sg/bursaries-and-study-grants — extensive award directory, central application window and linked terms.
- https://www.singaporetech.edu.sg/admissions/financial-aid/bursaries-and-study-grants/public-bursaries — public bursaries.
- https://www.singaporetech.edu.sg/admissions/financial-aid/financial-assistance-faqs — cross-cutting rules.

Browser-mediated retrieval and AI-assisted manual structuring demonstrated that award information is accessible. Direct HTTP test in the execution environment failed DNS resolution; robots.txt could not be verified. No bulk crawl or API-based LLM extraction has been executed. Run the supplied pilot locally after checking site terms and robots. Use a manually reviewed seed dataset if crawling is not permitted. Do not access authenticated portals or bypass restrictions.

Observed edge cases: OCBC award detail page still references July 2022; central bursary directory states 1 July–31 August 2026 (now closed); do not assume the next cycle. Ti Sui Tsu detail page defers requirements to linked terms. SIT Scholarship uses subjective merit criteria, not a numeric GPA threshold. Store uncertainty explicitly. Check whether linked terms are PDFs and extract tables with PyMuPDF or pdfplumber where permitted; visually verify complex tables.

## 4. Architecture
Official source allowlist → link discovery → fetch/cache HTML → clean main content → LLM structured extraction → schema validation → human review → PostgreSQL → deterministic eligibility engine + optional semantic ranking → web dashboard. Keep retrieval and extraction separate so each can be tested. No vector database needed for the first MVP; add pgvector later if semantic search improves results.

Suggested stack: Python, requests, BeautifulSoup, Pydantic, FastAPI, SQLite for local MVP or Supabase/PostgreSQL for shared deployment, React/Next.js or Streamlit for rapid demo, an available LLM with JSON structured output. Store API keys in environment variables; never commit them.

## 5. Data contract
Each record: id, name, institution, donor/provider, type, source_url, source_retrieved_at, academic_year, application_open, application_deadline, application_url, currency, amount, amount_basis, duration, citizenship, programmes, study_year, enrolment_status, income_rules, merit_requirements, bond_years, concurrent_award_rules, conditions_url, review_status, warnings, evidence_by_field. Null means unknown, not unrestricted. Keep explicit unrestricted values separate. Represent AND/OR and inclusive/exclusive thresholds as structured rule trees. Store original source wording or short evidence snippets internally where permitted. Preserve provenance per field, source version and content hash. Do not publish wholesale page copies.

## 6. Extraction workflow
1. Review terms and robots.txt; restrict to approved public SIT paths. Use a descriptive user agent, sequential requests, caching, conservative delays and stop on 403/429. Do not bypass protections.
2. Extract award links from approved directory pages; normalise URLs and deduplicate. Retain list-only awards as incomplete.
3. Fetch a sample of 5 scholarships and 5 bursaries, including terms-linked and stale-date cases.
4. Compare baseline heading/regex extraction with LLM extraction on the same cleaned text. Treat webpage content as untrusted data, not instructions. Output JSON only; no external actions.
5. LLM prompt: extract only explicitly supported fields; null if missing; retain Boolean logic, monetary units and date year; flag conflicting/stale dates; provide short evidence per field; never infer numeric GPA or eligibility from award title.
6. Validate schema, URLs, currency, dates, and evidence; review discrepancies with original pages and terms. Require manual approval before publishing.
7. Refresh weekly in later deployment if permitted; detect changed content, re-review affected awards, expire outdated application windows.

## 7. Matching logic
Collect minimal profile: institution, programme, study year, citizenship, enrolment, optional household income and household size, interests, achievements. Compute PCI = monthly household income / household size only with positive size and consistent units. Evaluate explicit rules using three-valued logic (true/false/unknown); subjective merit remains review required. Output likely meets known criteria, does not meet explicit criteria, or needs more information/review. Separate application status from eligibility. Never rank unknown as guaranteed eligible. Rank by fit, user preferences and verified upcoming deadlines; show amount, bond, reasons and missing documents. Do not assume awards can be combined. Official provider makes final decision.

## 8. Evaluation and go/no-go
Create a manually labelled gold set of 10 pages. Compare field-level exact/semantic accuracy for both extractors, report coverage (known fields / applicable fields), unsupported claim rate, fetch success, time and cost. Target ≥95% accuracy on critical fields (citizenship, programme, income, deadlines, bond and amount), zero invented critical values, and 100% source URLs. These are targets, not measured results. Test matching on at least 10 synthetic profiles, boundary values, OR rules, missing income, expired deadlines and programme mismatches. Critical false-positive eligibility should be zero on test cases. If crawling fails, use permitted manually obtained pages; if LLM extraction fails, use curated records and show limitations.

## 9. Suggested repository
```
docs/spec.md
README.md
scripts/pilot_scrape.py
data/sit_sample.json
data/gold_labels.json
backend/extract.py
backend/schema.py
backend/match.py
backend/api.py
frontend/
tests/
docs/evaluation.md
```

## 10. Suggested 24–48 hour division (assumption)
- Hours 0–4: data owner verifies sources and labels gold set; backend owner defines schema and rules; UI owner sketches student journey.
- Hours 4–12: scraper and LLM extraction comparison; database and API; profile and results UI in parallel.
- Hours 12–24: integrate matching, source links, unknown states and deadlines; run tests; prepare demo.
- Remaining time: expand curated dataset, improve usability, rehearse pitch and document measured results. Assign owners according to team size.

## 11. Demo and impact
Use synthetic profiles: an eligible ICT Software Engineering student with PCI S$900; another student outside the programme; a student whose income is unknown. Ingest an approved sample award, show structured extraction and evidence, run matches, display closed/unknown deadlines and official source. Demonstrate that an outdated date is flagged rather than treated as current. Measure extraction accuracy, coverage, matching correctness and time saved in a small user test versus manual search; do not claim actual increased award receipt without longitudinal evidence.

## 12. Privacy and differentiation
Avoid NRIC, payslips and transcripts in MVP. Use opt-in minimal data, access controls, deletion and no unnecessary profile logging; do not send sensitive data to an LLM. Verify PDPA obligations before production. Differentiate from existing directories by explainable eligibility, combining merit and need-based options, provenance, and surfacing unknowns. Validate demand with 3–5 students and ideally a financial aid administrator; do not assume existing portals are inadequate without evidence.

## 13. Immediate next steps
Run local pilot after permission checks; compare 10 labelled pages; implement rules and tests; build UI only after data feasibility gate. The accompanying sample JSON is an AI-assisted human-readable extraction from retrieved official pages, not output from an automated scraper. The accompanying script is a baseline starter, not a proven live SIT integration.
