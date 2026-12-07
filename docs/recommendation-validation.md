# F07 historical validation

Run a results-only holdout from a read-only snapshot of Bet_Tracker Sheet1. Export its formatted values, preserve the original date and booking-ID text, and convert the header row and populated records to a JSON array. Keep the source snapshot and fixture-level outputs outside the repo. Record the snapshot fingerprint, engine commit and holdout cutoff before examining outcomes.

```sh
node scripts/replay-recommendations.mjs sheet1.json 2026-09-01 "$(git rev-parse HEAD)" --f07 > validation.json
```

The aggregate mode warms up on validated earlier fixtures and only issues predictions on the holdout. It reuses the live engine unchanged. Fixture date, competition and the two teams are the only target inputs. Earlier matches must have dates strictly before the target's calendar date. Sheet1 final scores settle evaluated candidates. Recorded bet outcomes are audited as bet-row statuses and are not used to settle model picks. Ambiguous dates are excluded instead of guessing. Exact normalized fixture duplicates count once and conflicting final scores exclude the fixture. This assumes prior-day scores were available by the target day. Actual settlement times, late corrections and historical completeness cannot be reconstructed from the export.

Market and band outputs include candidate counts, unique fixture counts, eligibility, ticket readiness, correct and incorrect outcomes, and uncertainty. Single-outcome-per-fixture strata use descriptive Wilson 95% bounds. Pooled strata use a fixture-clustered normal interval when at least ten clusters and nonzero variation are available. Paired selection differences average alternatives within each fixture and gap band before averaging across fixtures. These intervals do not adjust for recurring clubs, competitions, overlapping history or multiple comparisons. Score bands use full-precision scores. Out-of-range scores remain visible under Unknown.

Composition bands measure the absolute difference between home-only and away-only shares of unique fixtures. These are descriptive bins and are not live risk triggers. DC12 uses a tie-aware AUROC to compare pre-penalty, post-penalty and post-multiplier rankings on the same settled fixtures. Opponent and score-support strata are observational and cannot establish the causal effect of a component. Accuracy in a selectively collected fixture sample does not establish calibration, profitability or performance on a full schedule.

A full-input validation requires the original fixture batch and ordering, analysis timestamps, source data snapshots as of those timestamps, original 1X2 odds and recommended-market odds, and original standings and form. A settled score and two stored odds fields alone do not establish quote timing or complete pre-match context. Do not substitute current Sheet3 inputs. Ticket readiness in this report is a fixture-level gate under reduced inputs. Historical ticket constituents, rankings and yields require the original eligible fixture batches, timestamped inputs and recorded ticket policy. Do not model them as if today's data were available historically.

## Typed Sheets dates (BV01)

For new exports, retain the fixture date's typed value instead of exporting only its display text. The replay CLI also accepts a Google Sheets `spreadsheets.get` grid response for a single fixture tab. Request `sheets/data/rowData/values(formattedValue,effectiveValue/numberValue,effectiveFormat/numberFormat/type)`. This is the same input used by the live Sheet1 and Sheet3 imports. Only fixture dates with a DATE or DATE_TIME number format are converted from their serial value. Other cells keep their formatted values. In a fixture-record JSON array, DATE can also be the numeric Google Sheets serial. Existing full-date strings and supported booking anchors still work. A date-only display string without a usable anchor cannot reveal its year.

Compare a BV01 rerun with the original holdout using the same source snapshot, cutoff and engine. Repeating the holdout after widening its historical evidence does not provide an independent validation sample.

## Consolidated BV research

Save the candidate-level replay once using `--holdout-only`. The research command reads that file without replaying the engine.

```sh
node scripts/replay-recommendations.mjs --research replay.json > research.json
```

The output includes market-specific score bands, adjacent-band differences, rank AUROC, runner-up pairs, risk stratified by market and final eligibility, evidence strata, and DC12 counterfactual discrimination. Runner-up comparisons preserve the original order for tied scores. The exploratory ticket-ready-first comparison reports suppressed fixtures and only compares outcomes on fixtures with a ticket-ready option. It is a research comparison, not historical ticket reconstruction.

Fixed-seed percentile intervals resample fixtures and, separately, competition blocks; the minimum is ten blocks. Paired DC12 contrasts use the same sampled fixtures under both scores, holding the competition multiplier fixed in the no-penalty counterfactual. The intervals remain descriptive. Competitions can share teams and cross-competition evidence, and overlapping training histories and prior holdout inspection limit inference. Sparse and single-outcome strata may have no usable AUC. Keep the replay and research files outside version control.

For a new authorized snapshot, run the backend-only exporter described in [BV10 private Sheets migration](bv10-private-sheets.md). Saved grid snapshots and record arrays remain supported by replay.
