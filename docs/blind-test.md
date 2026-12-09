# Blind test: 30 students vs an independent answer key (9 Dec 2026)

**Question:** for a given student, does Scholaria's top 5 contain the awards a careful human would find by reading every official page?

## Method

- [30 fictional students](blind-test/profiles.md), 5 per university (NUS, NTU, SMU, SUTD, SIT, SUSS), entered in the same order as the form. Each has an edge case: nett vs gross income for SINDA, the "PCI **or** household income" test for HEB, private property for SUTD's SEOG, part-time study, a second degree, Year-1-only awards, zero income, high income (merit only).
- [An answer key](blind-test/answer-key.md) per student, with two lists that match the site's tabs (bursaries & grants: 97 expected awards; scholarships: 20). It was researched only from official university, MOE and community pages, never from Scholaria's data or matcher. Each entry also lists awards that should **not** appear.
- **Hit:** an expected award appears in Scholaria's top 5 of either tab. **Wrong pick:** an award the key says the student does not qualify for, shown as "likely eligible".
- The profiles were first run on the live site (form, backend and AI step), then re-scored offline on the backend's rules ranking after each fix.

## Results

| | Bursaries & grants | Scholarships | Overall | Wrong picks |
|---|---|---|---|---|
| Before fixes (9 Dec, morning) | 33 / 97 (34%) | 4 / 20 (20%) | **37 / 117 (32%)** | 13 |
| Current `main` | 58 / 97 (60%) | 10 / 20 (50%) | **68 / 117 (58%)** | 3 |

The 3 remaining wrong picks are borderline: a name collision ("Yong Pung How Law Inspire" vs the key's "Yong Pung How Bursary") and two SMU grants with no published means test for a high-income student.

## What the test found, and what we changed

1. Bursaries with no published income rule were "likely" for everyone, flooding SIT results. Now they are "needs more info" and rank below confirmed matches.
2. The main government bursary (HECB) ranked outside the top 5 and showed no amount. It now shows the student's MOE tier amount and is pinned near the top.
3. The Higher Education Bursary had no lower income bound, giving 5 wrong picks. Fixed.
4. Awards whose window closed over a year ago still showed. They are dropped, and closed Year-1 intakes rank last.
5. SINDA's cap is on nett income. The rules now use nett PCI (0.8 × gross) for it.
6. The MOE government-bursary tier was applied to PRs and international students. It now applies to Singapore Citizens only.
7. MOE Tuition Grant, a baseline subsidy every eligible student already gets, took a top-5 slot. It now ranks last.

## What's still missing

Most remaining misses are awards that aren't in our data yet: external community bursaries (for example Cheng Hong Siang Tng and Toa Payoh Seu Teck Sean Tong for some universities), SUSS's small study grants, and current-student merit scholarships. That is the next data-collection target.
