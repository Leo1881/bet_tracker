# Win Patterns validation

Baseline `c7e035533909c2a690d1f08ad4321dd61af09eab` on `feature/recommendation-engine-v2`.

## Implementation checklist

| Requirements | Implementation and checks |
| --- | --- |
| WP-01, WP-02 | Shared canonical history deduplicates fixture and selection keys. Only wins and losses enter the settled denominator. Tests exercise conflicts and all non-binary outcomes. |
| WP-03, WP-04 | Shared attribution keys normalize country, competition and participant. Market rules supply attribution. Neither a totals selection nor Double Chance 12 needs a fabricated backed team. |
| WP-05, WP-06, WP-13 | Recipes require eligible odds and preserve exact market, line, original price source, odds band and venue. Both price sources and missing, invalid and ambiguous evidence are shown separately. |
| WP-07, WP-23, WP-30 | Normalized year-month grouping, shared relative and custom date ranges, and verified dated recent windows of 5, 10 and 20 selections. Same-day ordering limits are disclosed. |
| WP-08, WP-09, WP-10, WP-18, WP-19 | Unrounded filtered overall and exact-market baselines feed both lift measures before qualification, sorting and pagination. The UI displays the filtered denominator. |
| WP-11, WP-12, WP-24, WP-26, WP-35 | Configurable minimum, numeric and text sorting, counts, reset and uncapped pagination of 25, 50 or 100 groups. |
| WP-14, WP-17, WP-36 | Parent snapshot drives the report. Refresh uses Sheet1 without database fallback, rejects invalid snapshots, preserves the previous snapshot on failure and protects against concurrent refreshes. |
| WP-15, WP-16 | Empty rates display as unavailable. Historical observations use stated samples and denominators. |
| WP-20, WP-21, WP-22, WP-25 | Country, dependent competition, family or exact market, venue and case-insensitive participant search compose before grouping. |
| WP-27, WP-28 | Existing sample labels and standard 95% Wilson intervals. The report identifies the dependence limitation for selections on the same fixture. |
| WP-29, WP-31 | Expandable, paginated selection records with dates, fixtures, markets, venues, odds, scores and outcomes. Selection counts and distinct winning fixture counts have separate labels. |
| WP-32, WP-33, WP-34 | Shared strict fixture validation and settlement rules for score confirmation, contradictions and integer pushes. Full and scoped diagnostics include raw rows, canonical records and duplicates. |
| WP-37 | Responsive dark reporting layout and scrollable table regions, consistent with Loss Patterns. |

## Calculations

Recorded win rate is wins divided by wins plus losses. Overall lift subtracts the
filtered overall rate in percentage points. Exact-market lift subtracts the
filtered rate for that exact market. Mixed-market groups have unavailable
exact-market lift. Minimum sample and page settings affect only the ranked
groups. A selection contributes once to the baseline, even when it appears
under two teams. Intervals use z = 1.96. Lift describes recorded history and
does not establish significance or betting profitability.

Straight Win Home and Away recipes use the corresponding side odds. Double
Chance and totals require a recorded selection price. Recipes exclude malformed
pricing evidence and multiple distinct prices from the required source. Win
Patterns recognizes canonical Straight Win Draw for market filtering and score
settlement. Draw has no backed-team venue and an explicitly priced draw belongs
to the two-participant recipe category. Loss Patterns retains its original
grouping and price precedence. Coverage reconciles where price eligibility is
identical. Odds bands retain the seven requested boundaries.

Strictly verified final scores come from the same original-row fixture
verifier as Loss Patterns. Recorded wins remain recorded wins when a score
contradicts them or settles as a push. Verified scoreline win counts include
only recorded wins confirmed by the score and exact selection. Scoreline
qualification counts settled selections with that verified score. Scoreline
rows display counts and the share of recorded wins without a win rate.
Win share elsewhere is group wins divided by all wins in scope. Dated windows
exclude unverified fixture identities and order same-day selections by fixture
and exact market because kickoff-level ordering is unavailable.

## Historical reconciliation

The live read-only Sheet1 request returned the backend's spreadsheet access
error. The table uses the existing December 7, 2026 archived Sheet1 response
with typed dates. Browser and edge-case validation use synthetic rows.

| Measure | Legacy Win Patterns | Revised Win Patterns | Loss Patterns, same export |
| --- | ---: | ---: | ---: |
| Original Sheet1 rows | 25,921 | 25,921 | 25,921 |
| Settled selections | 25,921 | 7,468 | 7,468 |
| Wins | 21,174 | 6,094 | 6,094 |
| Losses | 4,747 | 1,374 | 1,374 |
| Win rate | 81.7% | 81.6014997322% | 81.6014997322% |
| Usable odds | 25,912 raw rows | 3,218 canonical selections | 3,218 canonical selections |
| Verified fixtures | — | 4,178 | 4,178 |
| Distinct winning fixtures | — | 3,688 | — |
| Distinct losing fixtures | — | — | 1,065 |

The export has 18,453 repeated selection rows. It has no unresolved dates,
binary outcome conflicts or unverified final scores. All 6,094 recorded wins
match the verified scores and exact markets. Missing prices account for 3,878
settled selections and distinct prices in the selected source account for 372
ambiguous selections. The old report accepted odds for the named participant
and reused straight-win prices for other markets. Exact-market pricing and
deduplication explain the coverage drop. The legacy team slice also grouped
by team text and inferred venue from the named team. Revised attribution
uses the selected market and competition, and month groups now distinguish
16 distinct year-month values. Seven recipes met the default sample minimum,
including five with negative overall lift. The former rounded baseline and
pre-lift recipe sorting are replaced by scope-level, full-precision baselines
and lift-first calculations.

Cross-tab tests compare canonical keys, market identity, attributed participants,
verified scores, identical price eligibility, recent windows and binary totals
for overall, geography, exact and family market, venue, team and date filters.
The archived rates sum to 100% before display rounding. Winning and losing
fixture counts overlap because several selections can refer to one fixture.

## Changed files

- `src/App.js` supplies shared history and the parent refresh update.
- `src/components/WinPatternsTab.js` contains the responsive report and controls.
- `src/services/winPatternsReportService.js` defines Win Patterns calculations.
- `src/services/lossPatternsReportService.js` shares selection preparation,
  filtering, grouping, Wilson intervals, odds bands and pagination.
- `src/services/historicalSelectionOutcomeService.js` shares exact score settlement.
- `src/services/winPatternsReportService.test.js` and
  `src/components/WinPatternsTab.test.js` cover the calculation and UI regressions.
- `docs/win-patterns-validation.md` records the verification.

The prior win-analysis service had one application consumer. The rebuilt tab
does not call it. It remains available for historical comparisons.

## Verification

- The full archived recommendation replay was byte-identical before and after
  for 251 holdout fixtures, 3,263 candidates and 171 selected recommendations,
  including 148 correct selections. SHA-256
  `60a1f39b43abc8d6d78074d53ee1f88e35d40337835a56ffcccd812005ce2e88`.
- The synthetic priced replay was also byte-identical across all 130 ordered
  candidates and ten ticket selections, including model scores, evidence,
  eligibility, risk classes and blacklist warnings. SHA-256
  `ca3583448e4ebd540a04a031de742dfdf384bca2eb91178ee21e302b6a1b934d`.
- 359 frontend tests across 41 suites and three backend tests passed. The
  production build passed with existing lint and Browserslist warnings. Both
  isolated backend persistence and reconciliation integration checks passed.
- Chromium exercised the production build at 1440 px and 390 px with
  synthetic Sheet1 responses. Checks covered filters, minimum, sorting,
  recipe and lift displays, pagination, details, refresh, failure retention,
  empty states, and return to Loss Patterns. At 390 px horizontal scrolling
  stayed inside the table region.
- A regression test covers overlapping refreshes across visits to Win Patterns.
  A response from a previous visit can no longer replace the shared snapshot.

## Live workbook reconciliation

On December 9, 2026, a read-only Google Sheets connector snapshot of
`Sheet1!A1:S26320` included 26,319 data rows. The reads returned the same
workbook modification timestamp and used unformatted values, including
numeric fixture dates. The Win and Loss Patterns report services agreed on
canonical selection keys and binary totals overall and for sampled country,
exact-market, home venue and last-30-day filters.

| Measure | Win Patterns | Loss Patterns |
| --- | ---: | ---: |
| Settled selections | 7,483 | 7,483 |
| Wins | 6,105 | 6,105 |
| Losses | 1,378 | 1,378 |
| Recorded win rate | 81.58% | 81.58% |

Win Patterns counted 3,695 distinct winning fixtures. There were no unresolved
dates or conflicting recorded outcomes. Verified fixture scores confirmed 6,030
recorded wins and contradicted one. For 74 recorded wins a fixture score was
available but the report could not determine the outcome for the recorded
selection.

The connector authenticated separately from the app. The backend service-account
read still needs verification in an environment configured for the private
workbook. VAL-01 remains separate.
