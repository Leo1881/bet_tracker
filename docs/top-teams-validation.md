# Top Teams validation

Baseline commit `155135d6040e8588d7b8d5d198575956334cf593`.

The branch comparison used the same **991 synthetic historical rows** and effective blacklist for both versions. The read-only Sheet1 export failed in the Cloud workspace. Production counts, rankings, and a production-input replay remain outstanding.

The comparison used 24 numbered clubs and recurring opponents across two countries and leagues, with specific goals lines, straight wins from each venue, an inactive market with recent activity in a different market, and a team below the sample threshold. The input also included cross-slip duplicates, a contradictory result, unresolved dates, non-settled outcomes, and two manual blacklist entries. The existing dynamic blacklist was computed from the same rows for both versions.

## Population and exclusions

Both runs used their default tab settings. The legacy tab used a 10-selection minimum, broad markets, team-level booking-date activity, and applied blacklist visibility after its Top 60. The revised tab used a 30-selection minimum and a 90-day window for each specific market and venue. Its reference fixture date was **2026-12-01**.

| Measure | Legacy | Revised |
|---|---:|---:|
| Historical source rows processed | 991 | 991 |
| Selections after deduplication | 989 | 988 |
| Duplicate rows collapsed | 2 | 3 |
| Conflicting selection identities detected | First row retained for this conflict | 1 |
| Selections with unresolved fixture date | Unreported | 2 |
| Excluded by minimum sample | 3 | 3 |
| Excluded by inactivity after sample qualification | 0 at team level | 1 at market level |
| Excluded by missing dated evidence after sample qualification | Unreported | 0 |
| Excluded by blacklist after sample and activity qualification | 2 | 2 |
| Visible qualifying teams | 37 | 35 |

One additional duplicate merged after normalising the fixture date, club name, and market selection. The revised service preserved the conflicting identity for reporting and excluded it from settled performance. Two selections with unresolved dates had recorded wins or losses and could contribute to historical performance. They supplied neither verified fixture identities nor evidence for activity or recent periods. One draw-only selection was unattributed, and its valid date still supplied the dataset reference date.

The revised counts reconcile to 41 team identities with evidence in the default filter scope. Three failed minimum sample, one failed market activity, and two qualifying teams were hidden by the blacklist. Historical exposure to the same club name is scoped by country and league. Goals and Double Chance 12 selections can appear once in each participant's team record.

Legacy exclusion counts were measured by rerunning its existing function with each eligibility gate isolated. The revised counts come from sequential report gates. Those groups can have different members even when their counts match.

## Legacy top 20

The legacy win rate column below is the raw rate from the ranking service. The prior interface displayed the weighted rate. Unique settled and fixture counts are shown as calculated by the legacy service.

| Position | Team | Country / league | Best market | Wins / losses | Unique settled | Fixtures | Raw win rate | Wilson | Composite |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|
| 1 | Club 02 | GB / Harbour | Over/Under | 35 / 0 | 35 | 35 | 100.00% | 90.11% | 91.05 |
| 2 | Visitors 02 | GB / Harbour | Over/Under | 35 / 0 | 35 | 35 | 100.00% | 90.11% | 91.05 |
| 3 | Dormant | ZA / Harbour | Straight Win | 34 / 0 | 34 | 34 | 100.00% | 89.85% | 90.32 |
| 4 | Club 23 | ZA / Harbour | Over/Under | 34 / 3 | 37 | 37 | 91.90% | 78.70% | 82.75 |
| 5 | Visitors 23 | ZA / Harbour | Over/Under | 34 / 3 | 37 | 37 | 91.90% | 78.70% | 82.75 |
| 6 | Club 05 | ZA / Harbour | Straight Win | 34 / 4 | 38 | 38 | 89.50% | 75.87% | 81.33 |
| 7 | Club 06 | GB / Valley | Straight Win | 34 / 4 | 38 | 38 | 89.50% | 75.87% | 81.33 |
| 8 | Club 07 | ZA / Harbour | Straight Win | 34 / 4 | 38 | 38 | 89.50% | 75.87% | 81.33 |
| 9 | Club 14 | GB / Harbour | Over/Under | 34 / 4 | 38 | 38 | 89.50% | 75.87% | 81.33 |
| 10 | Visitors 14 | GB / Harbour | Over/Under | 34 / 4 | 38 | 38 | 89.50% | 75.87% | 81.33 |
| 11 | Club 21 | ZA / Valley | Over/Under | 32 / 3 | 35 | 35 | 91.40% | 77.62% | 81.01 |
| 12 | Visitors 21 | ZA / Valley | Over/Under | 32 / 3 | 35 | 35 | 91.40% | 77.62% | 81.01 |
| 13 | Club 13 | ZA / Harbour | Over/Under | 33 / 4 | 37 | 37 | 89.20% | 75.29% | 80.45 |
| 14 | Club 15 | ZA / Valley | Over/Under | 31 / 3 | 34 | 34 | 91.20% | 77.04% | 80.12 |
| 15 | Visitors 15 | ZA / Valley | Over/Under | 31 / 3 | 34 | 34 | 91.20% | 77.04% | 80.12 |
| 16 | Club 22 | GB / Harbour | Over/Under | 32 / 4 | 36 | 36 | 88.90% | 74.68% | 79.54 |
| 17 | Visitors 22 | GB / Harbour | Over/Under | 32 / 4 | 36 | 36 | 88.90% | 74.68% | 79.54 |
| 18 | Club 04 | GB / Harbour | Straight Win | 33 / 5 | 38 | 38 | 86.80% | 72.67% | 79.14 |
| 19 | Club 12 | GB / Valley | Straight Win | 33 / 5 | 38 | 38 | 86.80% | 72.67% | 79.14 |
| 20 | Club 19 | ZA / Harbour | Over/Under | 33 / 5 | 38 | 38 | 86.80% | 72.67% | 79.14 |

## Revised top 20

| Position | Team | Country / league | Best market | Wins / losses | Unique settled | Fixtures | Raw win rate | Wilson | Composite | Previous market |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---|
| 1 | Club 02 | GB / Harbour | Over 1.5 | 35 / 0 | 35 | 35 | 100.00% | 90.11% | 86.05 | Over/Under |
| 2 | Visitors 02 | GB / Harbour | Over 1.5 | 35 / 0 | 35 | 35 | 100.00% | 90.11% | 86.05 | Over/Under |
| 3 | Club 23 | ZA / Harbour | Over 2.5 | 34 / 3 | 37 | 37 | 91.89% | 78.70% | 77.75 | Over/Under |
| 4 | Visitors 23 | ZA / Harbour | Over 2.5 | 34 / 3 | 37 | 37 | 91.89% | 78.70% | 77.75 | Over/Under |
| 5 | Club 14 | GB / Harbour | Under 3.5 | 34 / 4 | 38 | 38 | 89.47% | 75.87% | 76.33 | Over/Under |
| 6 | Visitors 14 | GB / Harbour | Under 3.5 | 34 / 4 | 38 | 38 | 89.47% | 75.87% | 76.33 | Over/Under |
| 7 | Club 06 | GB / Valley | Straight Win — Away | 34 / 4 | 38 | 38 | 89.47% | 75.87% | 76.33 | Straight Win |
| 8 | Club 05 | ZA / Harbour | Straight Win — Home | 34 / 4 | 38 | 38 | 89.47% | 75.87% | 76.33 | Straight Win |
| 9 | Club 07 | ZA / Harbour | Straight Win — Home | 34 / 4 | 38 | 38 | 89.47% | 75.87% | 76.33 | Straight Win |
| 10 | Club 21 | ZA / Valley | Over 2.5 | 32 / 3 | 35 | 35 | 91.43% | 77.62% | 76.01 | Over/Under |
| 11 | Visitors 21 | ZA / Valley | Over 2.5 | 32 / 3 | 35 | 35 | 91.43% | 77.62% | 76.01 | Over/Under |
| 12 | Club 13 | ZA / Harbour | Over 2.5 | 33 / 4 | 37 | 37 | 89.19% | 75.29% | 75.45 | Over/Under |
| 13 | Club 15 | ZA / Valley | Over 2.5 | 31 / 3 | 34 | 34 | 91.18% | 77.04% | 75.12 | Over/Under |
| 14 | Visitors 15 | ZA / Valley | Over 2.5 | 31 / 3 | 34 | 34 | 91.18% | 77.04% | 75.12 | Over/Under |
| 15 | Club 22 | GB / Harbour | Under 3.5 | 32 / 4 | 36 | 36 | 88.89% | 74.68% | 74.54 | Over/Under |
| 16 | Visitors 22 | GB / Harbour | Under 3.5 | 32 / 4 | 36 | 36 | 88.89% | 74.68% | 74.54 | Over/Under |
| 17 | Club 04 | GB / Harbour | Straight Win — Away | 33 / 5 | 38 | 38 | 86.84% | 72.67% | 74.14 | Straight Win |
| 18 | Club 12 | GB / Valley | Straight Win — Away | 33 / 5 | 38 | 38 | 86.84% | 72.67% | 74.14 | Straight Win |
| 19 | Club 19 | ZA / Harbour | Over 2.5 | 33 / 5 | 38 | 38 | 86.84% | 72.67% | 74.14 | Over/Under |
| 20 | Visitors 19 | ZA / Harbour | Over 2.5 | 33 / 5 | 38 | 38 | 86.84% | 72.67% | 74.14 | Over/Under |

Club 02 and Visitors 02 retained the leading market evidence, now identified as Over 1.5. Their Wilson bounds and raw records match the legacy run. Their composites decreased by exactly five points after removal of the extra sample bonus. Dormant dropped from position 3 because its 34 straight-win selections were outside the 90-day window. Its five recent Over 1.5 selections could neither refresh straight-win activity nor meet the goals-market sample threshold. Small Sample also dropped out after the minimum rose to 30. Visitors 19 moved into the Top 20. Teams with equal composite scores are ordered by Wilson, raw rate, settled sample, then stable team identity, which changes some equal-score positions such as Club 14 and Club 05.

## Venue and recent performance

The comparison verified across all **44 team-market groups** that overall settled selections, verified fixtures, wins, losses, and unresolved settled date counts reconciled to home plus away. For every venue and period, the recent sample equalled the lesser of the requested window and the available dated settled count. Wins plus losses equalled the displayed sample and the raw rate reconciled to those wins and losses.

Club 18's Under 3.5 record illustrates both the venue split and actual recent samples.

| Venue | Settled / fixtures | Wins / losses | Win rate | Last 10 | Last 20 | Last 50 | Last fixture date |
|---|---:|---:|---:|---|---|---|---|
| Overall | 38 / 38 | 31 / 7 | 81.58% | 7 W / 3 L, n=10, 70.00% | 16 W / 4 L, n=20, 80.00% | 31 W / 7 L, n=38, 81.58% | 2026-11-06 |
| Home | 26 / 26 | 25 / 1 | 96.15% | 9 W / 1 L, n=10, 90.00% | 19 W / 1 L, n=20, 95.00% | 25 W / 1 L, n=26, 96.15% | 2026-11-06 |
| Away | 12 / 12 | 6 / 6 | 50.00% | 5 W / 5 L, n=10, 50.00% | 6 W / 6 L, n=12, 50.00% | 6 W / 6 L, n=12, 50.00% | 2026-11-05 |

Two Club 18 home selections share the last fixture date. Same-day completion order is unverified. Both dashboard and Top Teams use the same deterministic fixture, selection and outcome ordering for those ties.

## Regression and browser checks

- Frontend passed 278 tests in 29 suites. Backend passed all 3 tests. The production build completed with existing App lint and Browserslist warnings.
- Chromium checked the production build at 390 px and 1440 px. The mobile card grid and desktop table had no horizontal page overflow with details collapsed or expanded. Blacklist visibility, reset, and alternate sort position were exercised.
- The existing recommendation replay ran on the same frozen 132-row synthetic input at both revisions. The full outputs matched byte for byte across 81 fixture evaluations and 1,053 candidate evaluations. SHA-256 `ad2b7998ba7f3955743ae33080aaaef6b0587ca5dcfe5b42ebdf8399911750d1`.
- A separate priced-fixture check returned identical ordered candidate scores and eligibility for all 130 candidates and identical selections for the 10-leg ticket.
- The shared legacy ranking function produced deep-equal outputs on the 991-row history for the default and each existing broad market filter. Analytics and Bet Analysis still use that calculation, so their Top 40 indicators may differ from the revised Top Teams tab.
