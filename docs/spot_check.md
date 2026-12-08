# Accuracy spot check: 20 random awards vs their official pages

**Checked:** 8 Dec 2026, by hand against each award's official page (and the official page it links to for terms or dates).
**Sample:** `python scripts/spot_check_sample.py` (seed 2026). 20 awards spread across sources in proportion to their size: 9 SIT, 4 SUTD, 2 NUS, 2 SMU, 1 NTU, 1 SUSS, 1 national scheme.
**Fields:** type, amount, citizenship, income limit, deadline, bond. That's 6 per award, 120 in all.

## Result

| | Fields | Share |
|---|---:|---:|
| ✓ Matches the official page (including "not stated" when the page really doesn't say) | **105** | **91% of 116 checkable** |
| ✗ Wrong | 1 | 1% |
| ○ Left blank, but the page states it | 7 | 6% |
| ~ Inferred, not stated anywhere we checked | 3 | 3% |
| · Source not checked (SIT brochure PDF, a download) | 4 | not counted |

**What this means for students:**
- Only 1 value was wrong, and the page had probably changed since we collected it.
- The most common error is a gap: 7 blanks where the page gives a value. A blank makes Scholaria show "needs more info", never a false "likely".
- The riskiest values are the 3 inferred SIT citizenships. Those awards are open to SC/PR on SIT's usual pattern, and an international student could be told "likely" when the real rule is unknown.

## Per award

✓ match · ✗ wrong · ○ blank but stated on the page · ~ inferred · · source not checked

| # | Award | Type | Amount | Citizenship | Income limit | Deadline | Bond | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | NTU-administered (donated) bursaries | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Open to Singaporeans, with a limited number for PRs and international students; applications 15 Apr to 30 Jun 2026 |
| 2 | NUS Global Merit Scholarship | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Deadline on NUS's "Important Dates" page (19 Mar 2027) |
| 3 | Temasek Foundation – Union Scholarship | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | "Lower income backgrounds", with no number given |
| 4 | Khoo Teck Quee Bursary (SIT) | ✓ | ✓ | ~ | ✓ | ✓ | ✓ | SC/PR inferred from SIT's usual pattern |
| 5 | Rotary Club of Garden City Bursary (SIT) | ✓ | ✓ | · | ✓ | ✓ | ✓ | Citizenship from the SIT FAS 2023 brochure |
| 6 | SIT Opportunity Bursary | ✓ | ✓ | · | ✓ | ✓ | ○ | SIT's shared terms say no bond for donated awards |
| 7 | San Yuan Study Grant (SIT) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | PCI ≤ S$1,100; S$5,000 for one academic year |
| 8 | Teo Hock Chwee-Forward SITizen Bursary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | PCI ≤ S$750 (Forward SITizen page) |
| 9 | Tiong Seng Bursary (SIT) | ✓ | ✓ | · | ✓ | ✓ | ✓ | Citizenship from the SIT FAS brochure |
| 10 | Wee Soh Joon (Joon Yeo) Bursary (SIT) | ✓ | ✓ | ~ | ✓ | ✓ | ✓ | SC/PR inferred |
| 11 | Women in Aviation Singapore Scholarship (SIT) | ✓ | ✓ | ~ | ✓ | ✓ | ✓ | SC/PR inferred |
| 12 | Yangzheng Foundation Bursary (SIT) | ✓ | ✓ | · | ✓ | ✓ | ✓ | Citizenship from the SIT FAS brochure |
| 13 | Arunachalam Alamelu Bursary (SMU) | ✓ | ✓ | ✓ | ○ | ✓ | ✓ | Page: income within the government bursary limit; not applied |
| 14 | Karim Family Foundation Scholarship (SMU) | ✓ | ✓ | ✓ | ○ | ✓ | ✓ | Same as 13 |
| 15 | Octava Foundation Study Awards (SUSS) | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ | Page now says PCI under S$3,000; we have ≤ S$1,100 (page likely updated) |
| 16 | Bo Rui Foundation – SUTD Bursary Award | ✓ | ○ | ✓ | ○ | ✓ | ✓ | Page: S$7,500 a year, PCI ≤ S$2,500 |
| 17 | C&W Services – SUTD Scholarship | ✓ | ○ | ✓ | ✓ | ✓ | ✓ | Page: S$15,000 a year |
| 18 | Keppel Bursary (SUTD) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Income "within the HEB tiers"; the matcher applies the MOE tiers |
| 19 | The Ngee Ann Kongsi – SUTD Scholarship | ✓ | ○ | ✓ | ✓ | ✓ | ✓ | Page: S$15,000 a year |
| 20 | Higher Education Bursary (MOE) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | PCI ≤ S$3,000 or GHI ≤ S$12,000; amount depends on tier |

## Fixes made (8 Dec 2026)
All in one patch, `data/patches/spot_check_fixes_2026-12-08.json`, applied with `scripts/apply_field_patch.py`. Every value has a short evidence quote from the official page.

- **Blanks in the sample:** #16 S$7,500 a year and PCI ≤ S$2,500; #17 and #19 S$15,000 a year; #6 bond 0 (SIT's shared terms: "No bond is required" for donated awards).
- **Wrong value:** #15's income limit corrected from PCI ≤ S$1,100 to PCI < S$3,000, using a targeted correction (it only replaces the value if it is still the old one).
- **Government bursary limit:** #13 and #14 now use the current MOE limit the page refers to (PCI ≤ S$3,000 or household income ≤ S$12,000).
- **The same SUTD gap elsewhere:** the sample showed SUTD amounts being dropped, so all 112 SUTD awards with no amount were re-read from their live pages. **54 amounts and 32 income limits** were filled where the page states them plainly ("valued at S$X per academic year", "Per Capita Income of S$X and below").
  - Left blank on purpose: pages that say the amount is "commensurate with financial need", give only an "up to" or multi-year total, or set the income limit as "S$X, or the prevailing government limit".
  - 58 SUTD awards still have no fixed amount for these reasons.
- **Other sources:** SIT also has many blank amounts, but the spot check found its award pages genuinely don't state one (✓ in the table above), so nothing was filled.
- **Still open, inferred citizenships (#4, #10, #11):** kept for now. Confirm with SIT, or show them as "needs info" for international students.

After the fixes, 113 of the 116 checkable sampled fields match (the 3 left are the inferred citizenships). The headline stays **91%**, because that's what a random sample measured before any fixing. Re-scoring the same sample after fixing it would overstate accuracy; a fresh sample (`--seed` other than 2026) would give a fair new number.
