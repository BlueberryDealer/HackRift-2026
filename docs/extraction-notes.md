# Award data: NUS, NTU, SMU, SUTD, SUSS + cross-uni schemes

Collected 7 Dec 2026. SIT was added later (see `extraction-notes-sit.md`). Drop this folder into the repo root.

## What's here

| Path | What it is |
|---|---|
| `data/sources/<uni>.json` | Official listing pages, individual award pages, robots.txt status and counts per uni (plus `cross_uni.json`) |
| `data/<uni>_awards.json` | Hand-extracted sample records that follow spec section 5 and pass `AwardRecord` validation |
| `data/cross_uni_awards.json` | Government and community schemes, stored once (`institution: "ANY"`) |
| `scripts/award_schema.py` | Pydantic models: `AwardRecord` (stored) and `ExtractedAward` (what Claude returns). Move to `backend/schema.py` later |
| `scripts/extract_awards.py` | Reusable pipeline: fetch and cache, clean, Claude extraction, Jev cross-check with Claude fallback, confidence gate, JSON and SQLite |

## Counts

| Uni | Sources found | Sample records | Notes |
|---|---|---|---|
| NUS | 11 award pages, 126 donated bursary names, 41 named scholarship names | 4 | Donated bursaries have no individual pages; one central Financial Aid application covers them |
| NTU | 4 award pages, 248 donated bursary names | 3 | Donated list is names only; single application (15 Apr to 30 Jun 2026, now closed) |
| SMU | 11 award pages, finder reports about 480 items | 4 | Finder is JavaScript-rendered (see gaps) |
| SUTD | 66 award pages (62 study/bursary awards, each with its own page) | 4 | Best candidate for running the script at scale |
| SUSS | 1 long page with about 42 FT schemes, 48 external scholarship names | 9 | No per-scheme pages |
| Cross-uni | 6 sources | 6 | HECB, HEB, Tuition Grant, MENDAKI TTFS, SINDA-SIET, EA University Bursary |
| SIT | 321 award pages | 10 | See `extraction-notes-sit.md` |
| **Total** | | **40** | All `review_status: needs_review` |

## Schema changes (please agree as a team)
1. **`institution: "ANY"` plus `institutions: list | null`** for cross-uni schemes (Mowli picked this, 7 Dec). `null` means all six unis. Only the EA bursary lists unis explicitly.
2. **`amount.basis` gains `per_month`** (SINDA pays S$250/month, the SUSS monthly scheme pays S$200/month).
3. **Rule fields** used in `eligibility`: `pci_monthly_sgd`, `ghi_monthly_sgd`, `citizenship`, `first_degree`, `holds_award`, plus others listed in `RULE_FIELDS`. `first_degree` and `holds_award` aren't on the form yet. Treat them as "needs info".
4. Tiered amounts (HECB, HEB, SEOG, SMU Access Plus) keep `amount.value: null` and spell out the tiers in `amount.note`. The ranker needs either a tier table or a rule to pick a value.

## Coverage gaps and things that were blocked
- **The cloud sandbox could not reach any uni site directly** (the egress proxy blocks them). Pages were read through a summarising web fetch. Quotes are short and mostly verbatim, but anything marked `(summary)` or `(paraphrase)` in `evidence_by_field` has lower confidence. Spot-check before approving.
- **robots.txt:** NTU, SUTD and SMU allow these paths. NUS and SUSS robots.txt could not be read from here. Check them yourself before crawling. The script skips any host whose robots.txt it can't read.
- **SMU finder** (about 480 items) loads by JavaScript, so a plain HTTP fetch sees nothing. It needs a headless browser or the finder's JSON endpoint (not identified yet). The 27-scheme page and the individual pages work.
- **CDAC:** the Post-Secondary Bursary covers JC, poly and ITE only, not universities, so it was left out. No CDAC university bursary was found.
- **Eurasian Association:** only the 2025 form was found (deadline 31 May 2025). No race requirement is stated on it.
- **SINDA:** the eligible-institution list is in a PDF annexe (not checked), and the PCI is *net*, not gross.
- **Stale or conflicting data, flagged in `warnings`:** the SUSS page still shows pre-AY2026 HECB/HEB and MENDAKI thresholds, and the SMU Study Award uses old bands. NTU's HECB/HEB amounts appear only in images. Several windows (NTU, MENDAKI) have already closed.
- **List-only awards** (NUS 167, NTU 248, SUSS 48) have names but no criteria. They stay in the source files and are not turned into records.
- **Citizenship labels** are as written in the source ("Malaysian", "Foreigner"). Normalise them to the form's options before matching.

## Running the script (needs your keys)
```bash
pip install anthropic pydantic requests beautifulsoup4
pip install langchain-typesafe          # optional, for Jev
ant auth login                           # or: export ANTHROPIC_API_KEY=...
export TYPESAFE_API_KEY=...              # optional
python scripts/extract_awards.py --uni sutd --discover --terms-reviewed   # list links only
python scripts/extract_awards.py --uni sutd --limit 10 --terms-reviewed   # extract 10 pages
python scripts/extract_awards.py --load data/*_awards.json                # validate + load into data/awards.db
```
- Model: `MODEL` env var, default `claude-sonnet-5-5` (the team spec). Structured outputs go through `client.messages.parse(output_format=ExtractedAward)`.
- The confidence gate (`CONFIDENCE_GATE`, default 0.6) nulls a field that has no evidence quote or low confidence, and adds a "needs info" warning.
- The Jev call shape follows the `langchain-typesafe` docs (`TypeSafeClassifier`, `Choice`). It is not tested with a live key, so check it against docs.typesafe.ai. Any Jev error falls back to Claude.
- Model refusals and truncated outputs are logged to `data/raw/<uni>_failed.json` and skipped. No server-side fallback model is set.
- Merge rule: re-running writes by `id`, so hand-made records with the same id get overwritten. Keep hand-made ones in a separate file if you want to protect them.

## Removed on 7 Dec 2026 (discontinued)
- **SYNthesize Bursary (SIT):** the page returns 403. It is still in Daryl's data/sit_sample.json, which was left untouched.
- **SMU Study Award Tiers 1-2-3A:** the page returns 403.
- **SIMPDF Study Award (SUSS):** it is no longer on the SUSS page.

See MANUAL_REVIEW.md.

## Fix 7 Dec 2026: structured-output union limit
The Claude API rejects a structured-output schema with more than 16 nullable/union parameters. `ExtractedAward` had 21. Its fields are now non-nullable with sentinels: `""` for text, `[]` for lists, `-1` for numbers and `"unknown"` for choices. `to_record()` converts the sentinels back to null, so `AwardRecord` and the stored data are unchanged. The schema now has 0 unions; you can check this with `anthropic.lib._parse._transform.transform_schema`. `load_dotenv()` is optional and is skipped when python-dotenv isn't installed. `data/sources/sutd.json` now also includes the 49 SUTD-administered scholarship pages.

## Fetch behaviour (7 Dec 2026)
- **403:** a single 403 skips that page. Three 403s in a row stop the host.
- **Stop at once:** any 401 or 429, or a bot-protection challenge page, stops the host.
- **Delay:** 3 s between requests by default, 6 s for SIT.
- **`--resume`:** skips pages that already have a record with the same `source_url`.
- **Approved records** are never overwritten by a new extraction.
- **Manual entry:** pages with almost no text, or not fetched because their host was stopped, are listed in `data/raw/<uni>_manual.json` for manual entry. Any existing record for those pages is kept.
