# Loss Patterns validation

Baseline commit `72cd000e26c265dd487a79d4f31fccb7f114f935` on `feature/recommendation-engine-v2`.

The read-only Sheet1 export failed in the Cloud workspace. Historical reconciliation below uses representative synthetic data. Live history counts and independent live reconciliation remain outstanding. VAL-01, the separate approved 2025 fallback for legacy dates without bet IDs, was outside this package. Shared date normalization is unchanged.

## Implementation checklist

| Item | Status | Implementation |
|---|---|---|
| LP-01 | Implemented | Uses the shared canonical dashboard dataset; only wins and losses enter binary loss rates. |
| LP-02 | Implemented | Historical team identity includes normalized country, competition and name. |
| LP-03 | Implemented | Uses the shared Top Teams market-to-venue rules and actual fixture participants. |
| LP-04 | Implemented | ODDS1 and ODDS2 are displayed as recorded home/away straight-win context. |
| LP-05 | Implemented | Odds buckets preserve exact market and price source; ambiguous evidence is flagged and per-market coverage shown. |
| LP-06 | Implemented | Month grouping uses normalized YYYY-MM. |
| LP-07 | Implemented | Settled and losing selections are reported separately from unique verified fixtures and unique losing fixtures. |
| LP-08 | Implemented | Uses Scoring Analysis canonical fixture verification and strict score parsing against original rows. |
| LP-09 | Implemented | Derived loss mechanisms use the exact market and verified score, with visible contradictions and totals differences. |
| LP-10 | Implemented | Removed the price-creep claim and retired the legacy tab-only service. |
| LP-11 | Implemented | Replaced fixed betting takeaways with filtered, count-based diagnostics and descriptive observations. |
| LP-12 | Implemented | Filters, intervals and ranking use full precision. Rounding happens in presentation. |
| LP-13 | Implemented | Diagnostics distinguish odds, outcome, score, attribution, date and reason issues. |
| LP-14 | Implemented | Refresh failures keep the last valid parent snapshot visible and show the error. |
| LP-15 | Implemented | Loss-rate bars use the same 0–100% range. |
| LP-16 | Implemented | Country and dependent competition controls clear incompatible choices. |
| LP-17 | Implemented | Family and exact market scopes apply across the report. |
| LP-18 | Implemented | Overall, Home and Away use actual canonical attributed venue. |
| LP-19 | Implemented | All time, 30/60/90/180 days and validated custom periods use the dataset reference date. |
| LP-20 | Implemented | Settled sample choices are 3, 5, 10, 15, 20, 30, 50 and 100; default 10. |
| LP-21 | Implemented | Case-insensitive search filters canonical participant labels. |
| LP-22 | Implemented | Sortable group/team, competition, loss count, settled sample and loss rate with stable key tie-breaks. |
| LP-23 | Implemented | Existing descriptive sample-size bands. |
| LP-24 | Implemented | 95% Wilson intervals from integer losses and settled denominators, unavailable with no sample. |
| LP-25 | Implemented | Expandable, paged historical selection records include odds context, score, result, market, venue and reasons. |
| LP-26 | Implemented | Original-row annotations are preserved as a set per canonical selection, with missing and multiple-reason counts. |
| LP-27 | Implemented | Recent 5, 10 and 20 settled selections use verified fixtures and deterministic same-date ordering. |
| LP-28 | Implemented | Full-dataset and pre-qualification filtered-scope diagnostics are distinct. |
| LP-29 | Implemented | Page sizes 25, 50 and 100, default 25, with reset, result counts and filtering/sorting before paging. |
| LP-30 | Implemented | Automatic report from parent history and guarded Sheet1-only refresh through App's existing snapshot update. |
| LP-31 | Implemented | Compact dark table, responsive filters and contained horizontal scrolling. |

## Files changed

- `src/App.js` connects the report to the shared snapshot and parent refresh.
- `src/services/dashboardService.js` exposes canonical row identity for joining original metadata. Its prepared dataset was deep-equal to the baseline on the synthetic inputs.
- `src/services/lossPatternsReportService.js` and its test implement the isolated report.
- `src/components/LossPatternsTab.js`, `src/components/LossPatternsDetails.js` and `src/components/LossPatternsTab.test.js` implement and exercise the UI.
- Removed `src/services/lossPatternAnalysisService.js` after verifying that its sole consumer was the replaced tab. The baseline archive supplied the legacy comparison.
- This validation report.

## Calculation definitions

Loss rate is losses divided by settled selections. Loss share is group losses divided by all scoped losses. Each canonical selection is counted once in the overall scope. Team groups may both include a selection attributed to both actual participants, so those group totals can overlap. Fixture counts use verified canonical fixture IDs. Verified scorelines carry both selection and unique-fixture counts. Loss mechanisms and recorded reasons describe only losses, so those groupings display counts and loss share without a fabricated rate or interval. The settled minimum applies to groups with a settled denominator.

Score evidence comes from the original-row Scoring Analysis fixture verifier. Strict final scores must be valid integers in a consistent score pair. Explicit non-final fixture statuses prevent score verification. A recorded loss with a contradictory verified score remains in the loss count and is flagged. Over and Under differences are actual goals minus the exact line.

The report accepts explicit `SELECTION_ODDS` or `BET_SELECTION_ODDS` when present. For a recognized Straight Win Home or Away selection, the corresponding recorded straight-win side price can supply odds if there is no explicit selection price. Different valid recorded prices in the chosen source exclude that selection from odds groups. ODDS1 and ODDS2 remain home and away straight-win context for other markets. The export did not establish whether explicit selection-odds columns are populated in live Sheet1.

Reason text is normalized for case and whitespace when detecting repeated annotations. Multiple distinct annotations are shown together for the canonical selection. Missing reasons have their own group. Dates use the existing normalized date and canonical fixture order. Relative ranges include the newest verified settled fixture date and its preceding N − 1 days. All-time selection totals may include unresolved records retained by the shared dataset. Verified fixture counts, team attribution and recent windows require a usable fixture identity. Month groups require a normalized date.

## Synthetic reconciliation

Both reports received the same 116 original rows. They included repeated bets across slips, a contradictory settled pair, all four non-binary outcomes, repeated years, multiple exact markets per fixture, ambiguous prices and reasons, and missing, invalid, conflicting and incomplete score evidence.

| Measure | Legacy | Revised |
|---|---:|---:|
| Original rows | 116 | 116 |
| Canonical selections | — | 113 |
| Settled selections | 112 | 108 |
| Wins | 33 | 32 |
| Losses | 79 | 76 |
| Overall loss rate | 70.5% | 70.4% |
| Verified unique losing fixtures | — | 68 |
| Odds rows considered usable for the represented market | 85 rows pooled using backed-team straight-win odds | 18 exact-market priced selections |
| Losing selections with score accepted for analysis | 78 rows with parsed scores | 70 with verified scores |
| Month coverage | Oct, 3 rows and 3 losses | 2025-10, 1 selection and 1 loss; 2026-10, 106 selections and 74 losses |

The canonical totals remove two repeated losing records and collapse one contradictory win/loss pair into a single conflict outside the binary denominator. This reconciles 112 raw settled rows to 108. The settled records include one unresolved-date loss outside month and fixture counts. Verified losing fixtures total 68, consisting of eight core ZA dates, four additional ZA dates, one GB date, one anchored 2025 date and 54 synthetic Lab fixtures. Fixture counts can include a selection associated with a missing score because identity and score verification are separate.

The core Atlas ZA sample contains 19 settled selections, five wins and 14 losses across 12 verified fixtures. The Straight Win Home market alone has 12 settled selections and eight losses (66.7%, Wilson 39.1%–86.2%). The eight recorded SW losses reconciled to two draws, two one-goal defeats, two larger defeats and two score-contradicted outcomes. Verified Over 2.5 recorded three losses, at one or two total goals. The canonical loss on the first fixture retains both Late goal and Red card, with the repeated Late goal annotation collapsed. In this core set one losing record has multiple annotations, four have only Late goal and nine have none.

The revised Straight Win Home odds covered 11 of 12 core settled selections. One selection had conflicting side prices. Over 2.5 had one explicit price across four settled selections. ODDS1 alone provided zero coverage for either Double Chance variant in the core example. The last 5, 10 and 20 SW selections had actual samples of 5, 10 and 12, with 1, 6 and 8 losses.

## Verification

- All 351 frontend tests across 39 suites and all three backend tests passed. Production build passed with existing App lint and Browserslist warnings.
- Chromium checked the production build at 1440 px and 390 px with synthetic Sheet1 responses. Checks covered filters, the report views, odds coverage, sorting and pagination, expanded selection records, reset, empty states and failed refresh retention. At 390 px table scrolling remained inside its region.
- The established synthetic recommendation replay used identical frozen input rows. Full outputs matched byte for byte across 81 fixture evaluations and 1,053 candidate evaluations. SHA-256 `ad2b7998ba7f3955743ae33080aaaef6b0587ca5dcfe5b42ebdf8399911750d1`.
- The priced regression matched the complete result for 130 ordered candidates and ten selected ticket legs, including scores, evidence, warnings, risk classification and eligibility. SHA-256 `5e31c3627394f99dff495a2439855541535d5937b03430b40a9d6d9ecb20c055`.
