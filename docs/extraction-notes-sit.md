# SIT award data (to help Daryl)

Collected 7 Dec 2026. This doesn't touch `data/sit_sample.json`.

## Files
| Path | What it is |
|---|---|
| `data/sources/sit.json` | 321 award pages: 70 bond-free scholarships, 243 undergraduate and 3 postgraduate bursaries/grants, plus 5 other scheme pages. It also has the listing pages and robots.txt status. |
| `data/sit_awards.json` | 10 sample records that validate against `AwardRecord` |
| `scripts/award_schema.py`, `scripts/extract_awards.py` | Same scripts as the five-uni pack, plus SIT support (below) |

## Reconciling with Daryl's `sit_sample.json`
- The 4 ids from Daryl's sample are kept unchanged: `sit-scholarship`, `ocbc-sit-scholarship`, `synthesize-bursary`, `ti-sui-tsu-bursary`. The schema accepts these as legacy ids. Every new id must start with `sit-`.
- `extract_awards.py` maps those 4 URLs back to the same ids (`LEGACY_URL_IDS`), so re-extracting them never creates duplicates.
- `sit_awards.json` holds updated versions of those 4 records: evidence quotes, confidences, SYNthesize PCI <= $1,000 and its "may stack" rule, OCBC's full programme names, and the SIT Scholarship CGPA >= 3.5 renewal rule. When both files are loaded, whichever loads last wins for those ids. Pick one as the source of truth (I suggest `sit_awards.json`).

## What I found
- **robots.txt allows all award paths.** It blocks only admin, search and user pages, `/sitlearn/courses?*` and any URL with `?year=`.
- **Single window:** donated bursaries and grants use one application window, 1 Jul to 31 Aug 2026, which has closed. HECB and HEB use the same window through IN4SIT.
- **Many donor bursary pages are thin.** They give a purpose and a link to the shared terms page (`/admissions/scholarships/terms-and-conditions-award`), but no amount, income limit or dates. Those records stay mostly null, as the spec requires. The shared terms say donated awards are bond-free, last one year and can't be held with tuition-plus funding.
- **SYNthesize Bursary:** the page is live but no longer in the bursaries listing, so it may have been discontinued.
- **OCBC SIT Scholarship:** the page still says applications open July 2022.
- **SIT Bursary:** the listing says it's for full-time postgraduates. Confirm before showing it to undergraduates.
- **Silent Minority Bursary:** the SIT page has no race rule, but SUTD's version restricts it to Malay, Indian and Eurasian students. I didn't copy the SUTD rule across.
- **HECB/HEB at SIT:** the same AY2026 tiers as the cross-uni records. SIT does allow its own bursaries alongside, and it has a separate CSM-pathway HEB ($2,800 / $1,800 / $750). Both points are noted in the cross-uni records.
- **Forward SITizen Initiative:** full subsidised tuition for students with PCI <= $750, living in an HDB flat of 4 rooms or fewer, who entered Year 1 in AY2023 or later.

## Running it for SIT
```bash
python scripts/extract_awards.py --uni sit --discover --terms-reviewed                    # check for new links
python scripts/extract_awards.py --uni sit --only bond-free --limit 10 --terms-reviewed   # 10 scholarships
python scripts/extract_awards.py --uni sit --limit 50 --terms-reviewed                   # first 50 pages
```
At a 3-second delay, all 321 pages take about 16 minutes to fetch. Extraction is one Claude call per page, plus up to 4 short classification calls.

## Removed on 7 Dec 2026 (discontinued)
- **SYNthesize Bursary (SIT):** the page returns 403. It is still in Daryl's data/sit_sample.json, which was left untouched.
- **SMU Study Award Tiers 1-2-3A:** the page returns 403.
- **SIMPDF Study Award (SUSS):** it is no longer on the SUSS page.

See MANUAL_REVIEW.md.

## SIT blocks automated access (checked 7 Dec 2026)
- **What scripts get:** www.singaporetech.edu.sg sits behind Imperva Incapsula bot protection. A non-browser request receives a ~212-byte JavaScript challenge page (`_Incapsula_Resource`, `noindex,nofollow`) in place of the page content. That is why the script reported that the pages had "almost no text". The pages are not JS-rendered in the normal sense.
- **What the script does:** it detects these challenge pages, never caches them, stops the SIT host and writes every SIT page to `data/raw/sit_manual.json` for manual entry. **Do not try to get around the challenge.** Enter SIT records by hand from a normal browser, or ask SIT for the data.
- **robots.txt:** it does not disallow the financial-aid pages, but the bot wall makes SIT's intent clear.
- **SYNthesize Bursary:** removed from `data/sources/sit.json`. Browsers also get a 403 for it.
