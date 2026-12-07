# Eligibility field fixes (7 Dec 2026)

Fills the null `citizenship`, `programmes` and `enrolment_status` fields that made the app show
"<Field> rules aren't clear on the source page". Income caps and amounts are not touched.

## Apply

```bash
python scripts/apply_field_patch.py data/patches/field_fixes_2026-12-07.json --dry-run   # preview
python scripts/apply_field_patch.py data/patches/field_fixes_2026-12-07.json
python scripts/extract_awards.py --load data/*_awards.json
```

The script only fills fields that are still null (it never replaces a set value, approved or not),
adds evidence/confidence/warnings for that field only, validates each record with `AwardRecord`,
and is safe to run twice. Tested on a copy of feature/mowli @ 68329ef: 515 records validated and loaded.

## Rule used

1. Official sources first: the award page, then the uni's shared terms page, then an official PDF/brochure,
   then the donor's page.
2. If none of them states a rule: **assumed unrestricted** (`["ANY"]` / `"ANY"`), confidence 0.6 (just passes
   the app's 0.6 gate), warning `assumed unrestricted: no <field> rule found on source or online search (checked 2026-12-07)`.
3. If the source restricts the field but does not name the values (for example "selected programmes"), the field
   stays null with a `still unknown` warning.

## Counts

| Field | Found rule | Assumed unrestricted | Still unknown |
|---|---|---|---|
| citizenship (317 null) | 140 | 177 | 0 |
| programmes (296 null) | 179 | 59 | 58 |
| enrolment_status (87 null) | 1 | 86 | 0 |

study_year and course_clusters were left alone: the app treats a null study_year as "any year", and it
does not read course_clusters yet.

### Citizenship: where the 140 came from

- **114 SIT bursaries**: the residency column of SIT's own financial-aid brochures
  ([2023](https://singaporetech.edu.sg/media/fas), [2022](https://www.singaporetech.edu.sg/media/scholarships-and-financial-assistance),
  [AY2020](https://www.singaporetech.edu.sg/sites/default/files/SIT%20AY2020%20FAS%20Brochure.pdf)). The newest edition wins.
  Confidence is 0.8 when two editions agree, 0.75 or 0.7 for one edition, and 0.65 for AY2020 only.
  5 records where editions differ carry a warning.
- **6 SIT bursaries** matched to the same donor's award under an older name (A-REIT became CLAR, plus steel.sg,
  JCS-Echigo, Low Ming Wah, Bond Capital and Loyang Tua Pek Kong). Confidence is 0.6–0.7, with a warning.
- **10 Forward SITizen awards**: the shared initiative page says "Is a Singapore Citizen".
- **10 non-SIT records**, checked one by one. SUTD "any nationality, preference for ..." and SMU's
  "priority for Singapore Citizens" both become ANY with a preference warning. The SUSS Monthly FAS is SC/PR,
  and the SUSS SIMPDF award is SC. NUS donated and residential-college bursaries follow the NUS financial-aid
  default (SC, PR, or international students on the Tuition Grant).

Brochure values: 57 SC, 46 SC/SPR, 6 Malaysian-related, 11 ALL.

### Risk to know about

Of the 120 SIT bursaries with brochure data, **109 (91%) are SC or SC/SPR only**. The 174 SIT awards
marked "assumed unrestricted" (mostly newer donor bursaries and the bond-free scholarships) have no published
rule, but they are probably restricted in the same way. Students should confirm with SIT before relying on them.
A better long-term fix is to ask SIT Financial Aid for the current residency list.

### Programmes still unknown (58)

- 33 are restricted by **course cluster** only (for example "any Engineering programme"). `course_clusters` is set,
  but the app does not check it yet. Adding a cluster check in `mockMatch.ts` would resolve these.
- 25 say **"selected" / "listed below" / STEM / College Programme** without naming the programmes.
  These need a hand check or an email to the uni.

### Sources checked online (7 Dec 2026)

- SIT: bursaries-and-study-grants landing page (no general rule), the Forward SITizen Initiative page, and the 3 brochures above.
- NUS: financial-aid eligibility overview (full-time undergraduates) and the residential college bursaries page.
- SUSS: full-time financial aid page.
- WebFetch reads pages through a summarising model, so quotes should be spot-checked (each has a warning).
