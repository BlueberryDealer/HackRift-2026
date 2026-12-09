# Browser extraction (7 Dec 2026)

Records in `data/<uni>_awards_browser.json` were read one page at a time in the
Claude desktop app's built-in browser (sequential, a few seconds between pages,
no bot challenge was shown or bypassed). Merge with:

    python scripts/merge_browser_awards.py sit smu nus cross_uni

The script only adds new ids; it never overwrites existing records
(`--replace-unapproved` replaces needs_review ones only).

## SIT (69 records)
- All 69 bond-free donor scholarships not already in `sit_awards.json`
  (OCBC SIT Scholarship already existed and was skipped).
- Shared facts come from the Donated Awards tab of
  https://www.singaporetech.edu.sg/admissions/scholarships/terms-and-conditions-award:
  bond-free, one academic year, no scholarship covering more than tuition in the same AY.
- No award page states an income cap. "financially disadvantaged" awards carry a
  warning instead of an eligibility rule.
- `approved` = every value is stated plainly on the page. `needs_review` (20) =
  unnamed "selected" programmes, unclear per-year vs total, a gender restriction
  the schema can't hold (Kewalram Chanrai: female SC/PR only), "up to" amounts,
  STEM-only without a list, or no "full-time" wording.
- Short programme names ("Hospitality Business") are as written on the page; map
  them to the form's programme list when you wire up the rules engine.

## SMU (41 records: 25 bursaries, 16 scholarships)
- The Financial Aid Finder (https://admissions.smu.edu.sg/financial-aid/financial-aid-finder)
  loads all 507 entries into the page at once, so no extra requests were needed to
  rank them. I picked the highest-value bursaries/study awards and scholarships,
  then read each award page for criteria.
- Most SMU bursaries tie income to "prevailing guidelines to qualify for government
  bursaries" (sometimes a named HECB/HEB tier) without a number. Those records carry a
  warning naming the tier; link them to the cross-uni HECB/HEB records for the figure.
- GPA thresholds that the page states are stored as `eligibility` rules on `gpa`.
- Skipped: Kewalram Chanrai Group Endowed Scholarship ("will not be offered in
  AY2027-28 to AY2029-2030"), international-only single-country scholarships
  (Bangkok Bank, Shirin Fozdar, SMU International, Andrew Gotianun, BPI, Globe Telecom,
  ICTSI, Oscar M. Lopez, Tahir, NR Thadani), Realstar (IS only), SMU Alumni Infinity
  (already in smu_awards.json).
- `needs_review` (18): nationality/ethnicity limits the form can't express (Malaysian,
  Indonesian, Sri Lankan...), "minority groups", National Service, household (not
  per-capita) income, "up to" values.

## NUS (12 records) + cross-uni (2 records)
- NUS freshman scholarships for SC, PR and international students, plus Residential
  Programme Bursaries. The SC scholarships carry the AY2027 window from the listing page
  (1 Feb-19 Mar 2027).
- Cross-uni (in `cross_uni_awards_browser.json`, institution "ANY"): LKY-STEP Award (all
  six unis) and University Engineering Scholarship (NUS/NTU/SUTD/SIT). Both are for
  polytechnic diploma holders; their AY2026 windows have passed.
- Skipped: Opportunity Enhancement Grant (overseas page) is the same S$10,000 grant as the
  existing `nus-opportunity-enhancement-grant`; Work Study Assistance Scheme is part-time
  work, not money; the overseas "Bursaries" page only links to a list.

## 9 Dec: more NUS, NTU, SMU, SUSS awards (+399)
Merged with `python scripts/merge_browser_awards.py smu_extra nus_extra ntu_extra suss_extra`
(the `*_extra_awards_browser.json` files), then `awards.db` rebuilt from all seven
`*_awards.json` files with `extract_awards.py --load`.
- SMU +300: every bursary, study award, grant and scholarship in the Financial Aid Finder
  (its JSON feed lists 508 items) that wasn't already in the data. Skipped: awards & prizes
  (no application), loans, PSEA, international-only items, 2 discontinued, HECB/HEB and LKY-STEP
  (national/cross-uni records exist). Each award page was read for income and GPA rules:
  "prevailing guidelines for government bursaries" = MOE Tier 4 (PCI <= 3,000 or GHI <= 12,000);
  "HECB/HEB Tier N" = MOE Tier N; "special consideration / preference" for need = no income rule.
  Records whose finder amount isn't on the page, or that name nationality, minority or
  female limits, are needs_review. This was a bulk pass, so it was not hand-checked line by line.
- NUS +39: named scholarships for current undergraduates (one list page; no amounts or dates).
  The 126 named donor bursaries stay under `nus-nus-donated-faculty-bursary` (warning names the list).
- NTU +35: every NTU-administered scholarship in the scholarship listing (UES, LKY-STEP and
  external-organisation pages skipped). The 248 donated bursaries stay under
  `ntu-ntu-administered-donated-bursaries`.
- SUSS +25: study awards with criteria, Education Access Initiative, Pay It Forward awards,
  Overseas Experience Grant, Learning Exploration and Sohmen-Pao Global Learning awards.
- Form programmes added (build_programmes.py): SMU Integrative Studies, NTU Renaissance
  Engineering Programme and Philosophy, Politics and Economics, SUSS Chinese Studies.
