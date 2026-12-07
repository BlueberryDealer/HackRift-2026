# Hand-written test cases

Each case is one synthetic student profile plus the answer we **expect**, written down **before** running the code. That way a wrong result is caught instead of copied into the test.

## How to add a case

1. Copy `_template.json` to a new file named after what it tests, e.g. `pci-boundary-1000.json`.
2. Fill in `profile` (synthetic data only, never a real student).
3. Write `expected` by reading the award's source page or `data/sit_sample.json` yourself. Don't run the app first.
4. Commit the case, then run the tests. If the code disagrees, check the source again before changing either side.

Add cases progressively: each time a rule or ranking change lands, add at least one case that covers it.

## Fields

- `profile`: the one-page form. `monthly_household_income_sgd` and `household_size` give PCI; leave income `null` to test "needs info". `race` is optional and only matters for community bursaries.
- `awards`: which records the case runs against (IDs in the sample or seed data). Leave empty to run against all.
- `expected.eligibility`: per award ID, one of `likely_meets`, `needs_info`, `does_not_meet`.
- `expected.reasons` (optional): the rule you expect to decide it, e.g. `pci_monthly_sgd <= 1000`.
- `expected.top5_includes` / `top5_excludes` (optional): award IDs that must or must not appear in the top 5.
- `written_by`, `written_on`, `source_checked`: who wrote the expected answer, when, and which page it came from.

## Ideas to cover

Boundary PCI (exactly S$1,000 and S$1,001), OR rules, missing income, wrong programme, wrong year, expired or stale deadline, subjective merit (always `needs_info`), community bursary with and without race given, a student at each uni.
