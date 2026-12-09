# Recommendation Engine V2 replay

Use a local JSON export of settled bet rows and Node.js 22.15 or later. Choose the holdout start before reviewing the result. The replay reads the export and writes JSON to standard output.

```sh
node scripts/replay-recommendations.mjs history.json 2026-12-01 v2 > replay.json
```

Provide `DATE`, `COUNTRY`, `LEAGUE`, `HOME_TEAM`, `AWAY_TEAM`, `HOME_SCORE` and `AWAY_SCORE`. Short fixture dates also require a booking-date anchor in `BET_ID`. Duplicate market rows count once. Fixtures with conflicting final scores and rows with unusable dates appear in diagnostics and are excluded. Prediction uses only results before the fixture day.

The live Recommendations tab and replay use the same market scoring and final-selection engine. Replay omits the live batch's ranking and form prefilter. The export supplies results only. Original odds, standings and form remain unavailable to the engine and Straight Win cannot pass the final price gate. A historical-results replay cannot establish live Straight Win frequency or justify changing market weights and thresholds.

Use `holdout` for selected-pick accuracy and fixture coverage. `candidateHoldout` and `rejectedHoldout` report candidate-row accuracy and unique fixtures separately. `candidateByMarketScore` shows five-point bands by market and line. Compare their sample sizes and observed accuracy before drawing conclusions about comparability. Pooled candidate groups with several settled rows for the same fixture omit the independent-row Wilson interval. Other Wilson intervals are descriptive and do not account for dependence between fixtures involving the same teams. The historical sample consists of selected bets and does not represent all league fixtures.

The shared engine and replay require no database migration. The fixture/slip migrations already present on the starting branch are outside these changes.
