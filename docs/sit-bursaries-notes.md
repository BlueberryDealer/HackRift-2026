# SIT donor bursaries (browser pass, 7 Dec 2026)

Read one page at a time in the built-in browser. There was no bot challenge.
Source: https://www.singaporetech.edu.sg/admissions/financial-aid/bursaries-and-study-grants/<slug>

- Amounts are not published on the bursary pages or the listing page, so `amount.value`
  and `amount.basis` are null for every record.
- One year, no bond, and the stacking note come from the shared Donated Awards terms
  page (terms-and-conditions-award).
- Need: most pages say "financially disadvantaged", but none gives an income cap. Each of
  these records carries a warning so the matcher treats need as a soft criterion.
- `enrolment_status` is full-time only when the page says so. Otherwise it is null.
- Records are approved when every populated field is quoted from the page. They are marked
  needs_review when the page says "selected" programmes without naming them, limits the
  award to final-year students (study_year can't be set), or limits it to a pathway such
  as Work-Study, a global mobility trip, or female students (the schema has no gender field).
- Ids are `sit-<slug>`, with Drupal's `-0`/`-1` suffix removed. Ids that already exist
  are skipped.

Merge each batch on its own (adds new ids only, never touches existing records):

    python scripts/merge_browser_awards.py sit_bursaries_1
    python scripts/merge_browser_awards.py sit_bursaries_2
    python scripts/merge_browser_awards.py sit_bursaries_3
    python scripts/merge_browser_awards.py sit_bursaries_4

Exception: the San Yuan Study Grant page (batch 3) gives full terms: $5,000 for one academic
year, Singapore Citizens or PRs, PCI at or below $1,100, and five named programmes. Those
values are filled in.

Postgraduate-only grants were removed (Mowli, 7 Dec): TAK, Tang Chong Eng and Wong-Mah
Jia Lan Health Sciences Study Grants. Their ids are in REMOVED_IDS in the merge script, which
deletes them from data/*_awards.json and data/awards.db on every run. Mixed awards that cover
undergraduates as well as a Master's (Bestim, EnGro) are kept. Female-only awards are kept.

Totals: 237 records (215 approved, 22 needs_review) across the four batch files. All 240
SIT bursary and study-grant pages not captured earlier were read. No bot challenge appeared.
