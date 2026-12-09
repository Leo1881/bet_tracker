# Scoring Analysis validation

Baseline commit `57e99ffe5880b0e2f030e22d73810bce1bda3570` on `feature/recommendation-engine-v2`.

The read-only Sheet1 export failed in the Cloud workspace. Historical reconciliation uses a synthetic fixture ledger. Live score coverage, diagnostics and representative live calculations remain outstanding.

## Implementation status

| Item | Status | Implementation |
|---|---|---|
| SA-01 | Implemented | Groups original rows by canonical fixture date, country, competition, home and away. |
| SA-02 | Implemented | Inspects every original score pair before grouping. Multiple distinct valid pairs exclude the fixture. Missing or invalid evidence cannot override a sole valid pair. |
| SA-03 | Implemented | Uses the existing strict final-score parser for safe non-negative integers and digit strings, including zero. |
| SA-04 | Implemented | Overall, Home and Away each use their own fixture sample. Empty samples show zero fixtures and unavailable rates or averages. |
| SA-05 | Implemented | Source rows and canonical groups have separate diagnostic categories with scores, repeats, conflicts and unresolved identities. |
| SA-06 | Implemented | Competition totals, home and away averages and rates are calculated from each valid fixture exactly once. |
| SA-07 | Implemented | League rank uses the same chosen metric, venue, date range and minimum across eligible teams. Equal values share rank and stable identities determine display order. |
| SA-08 | Implemented | Calculates actual recorded Over and Under streaks for all six lines. |
| SA-09 | Implemented | Shows numeric differences for scored, conceded and total goals per fixture and for Over 1.5, 2.5, 3.5 and BTTS rates. Changes in rates are percentage points. |
| SA-10 | Implemented | Uses normalized dates and canonical fixture identity for ties. Date-ineligible fixtures are excluded and same-day uncertainty is disclosed. |
| SA-11 | Implemented | Full eligible population before sorting and pagination. The report has no 80-team cutoff. |
| SA-12 | Implemented | Standard 95% Wilson lower bound with z = 1.96, derived from integer successes and fixture sample. |
| SA-13 | Implemented | Descriptive sample size labels replace confidence labels. |
| SA-14 | Implemented | Uses recorded goals irrespective of betting outcome. Explicit non-final fixture states exclude a group. |
| SA-15 | Implemented | Dedicated scoring report service handles preparation, aggregation, chronology, filtering, sorting and pagination, isolated from shared recommendation logic. |
| SA-16 | Implemented | Case-insensitive team search, country and dependent league. An incompatible league clears when the country changes. |
| SA-17 | Implemented | Newest valid scored fixture anchors relative periods. Presets and validated custom dates are inclusive. |
| SA-18 | Implemented | Last 5, 10 and 20 fixtures in the selected scope with actual sample and requested scoring metrics. |
| SA-19 | Implemented | BTTS Yes and No counts and rates use the valid fixture sample. |
| SA-20 | Implemented | Team clean sheets and failures to score derive from goals conceded and scored. A 0–0 contributes to both. |
| SA-21 | Implemented | Exact Over and Under count, rate, sample and Wilson bound for 0.5 through 5.5. |
| SA-22 | Implemented | Expanded 0, 1, 2, 3, 4, 5 and 6+ distribution with counts and rates. |
| SA-23 | Implemented | Newest-first scored fixture list with canonical keys and ten rows per page. |
| SA-24 | Implemented | Current and longest streaks use the selected venue and period. Ties on date use fixture identity and the UI discloses the limitation. |
| SA-25 | Implemented | Last 10 within the selected period versus all history for the same venue and competition, with actual samples and overlap disclosure. |
| SA-26 | Implemented | Expandable full and filtered diagnostics with separate row and group counts, plus paginated conflicting fixtures and distinct score pairs. |
| SA-27 | Implemented | Configurable 3, 5, 10, 15, 20, 30, 50 and 100 fixture minimums. Default is 5. |
| SA-28 | Implemented | Replaces standalone cards and pseudo-streaks with sortable metrics, advanced filters and team details. |
| SA-29 | Implemented | Numeric and text sorting, selected-line Wilson, recent metrics, rank, validated advanced ranges, 25/50/100-row pagination, reset and separate empty states. |
| SA-30 | Implemented | Single compact dark table with contained overflow, collapsed team details, venue selector and visible blacklist labels. |
| SA-31 | Implemented | Report updates automatically from the original historical rows. Shared manual analysis and its stored state remain available to other tabs. |

## Eligibility and calculations

A fixture requires a normalized date, country, competition and distinct home and away teams. The report recognizes explicit non-final status from fixture-specific `FIXTURE_STATUS`, `MATCH_STATUS`, `MATCH_STATE`, or negative `IS_FINAL`, including lowercase field-name variants. With no explicit non-final evidence, one valid recorded score pair is treated as final. A generic betting `STATUS` and betting `RESULT` do not determine fixture completion. If any row marks the fixture non-final the group is excluded. Where a group also has distinct valid pairs, the group diagnostic classifies it as a conflict and the non-final source rows remain visible in row diagnostics.

The full diagnostic ledger reconciles eligible identities to rows collapsed and fixture classifications. Row issue categories can overlap. Filtered diagnostics apply date and geographic filters and match the team search at the selected fixture venue, before sample and advanced statistical qualification. Rows with unresolved dates cannot enter a date-restricted view. Unusable fixture identities never supply verified fixtures.

Over means total goals strictly greater than the selected half-goal line. Under is the complementary outcome. BTTS Yes requires both teams to score. Per-fixture averages divide goal totals by valid fixtures in the selected sample. League benchmarks count each competition fixture once. League ranking uses a common metric and minimum across the venue and date scope before search, advanced filters and pagination. Recent team ordering is normalized date, then canonical fixture key. Rates describe the recorded sample, with no inference about unrecorded matches or future outcomes.

## Synthetic historical reconciliation

The ledger contains the same original rows for the legacy and revised comparisons.

| Measure | Revised |
|---|---:|
| Historical source rows | 451 |
| Identified fixture groups | 444 |
| Valid scored fixtures | 440 |
| Duplicate fixture rows collapsed | 4 |
| Conflicting fixture groups | 1 |
| Fixture groups missing scores | 1 |
| Fixture groups with invalid scores | 1 |
| Explicitly non-final fixture groups | 1 |
| Source rows with missing scores | 2 |
| Source rows with invalid scores | 2 |
| Source rows with unresolved dates | 1 |
| Source rows without usable fixture identities | 3 |
| Source rows missing team, country or competition | 1 |
| Source rows with identical participants | 1 |
| Unique team identities / competitions with scored fixtures | 174 / 4 |
| Qualifying teams at the default minimum | 172 |

The raw ledger supplies 12 valid Atlas fixtures in Harbour (ZA), five additional fixtures in a separately identified Harbour (GB), three in Cup (ZA), and 420 in Premier (Lab). These reconcile to 440 valid fixtures. Four more groups are excluded, one each for conflict, missing score, invalid score, and explicit non-final status. Three rows have unusable identities. The 444 groups, four repeated rows, and three identity exclusions reconcile to 451. The reference fixture date is 12 October 2026.

| Atlas, Harbour (ZA) | Fixtures | Goals scored | Conceded | Total goals | Scored / fixture | Conceded / fixture | Total / fixture |
|---|---:|---:|---:|---:|---:|---:|---:|
| Overall | 12 | 16 | 11 | 27 | 1.33 | 0.92 | 2.25 |
| Home | 8 | 10 | 7 | 17 | 1.25 | 0.88 | 2.13 |
| Away | 4 | 6 | 4 | 10 | 1.50 | 1.00 | 2.50 |

Atlas's score pairs in team perspective, oldest first, were 0–0, 2–1, 1–0, 0–3, 4–2, 1–1, 2–0, 0–0, 3–0, 0–2, 2–2, 1–0. Total-goal bins 0, 1, 2, 3, 4, 5 and 6+ were 2, 2, 3, 3, 1, 0 and 1. Over 2.5 hit five of 12 (41.7%, Wilson 19.33%) and Under hit seven of 12 (58.3%, Wilson 31.95%). BTTS Yes occurred four times (33.3%), with eight No outcomes. Six clean sheets and four failures to score include both 0–0 fixtures.

The Harbour (ZA) benchmark counted the 12 fixtures once across both teams. Actual home sides scored 14 goals and away sides 13. The per-fixture averages were 1.17 home, 1.08 away and 2.25 total. Atlas's last 5, 10 and 20 windows had 5, 10 and 12 available fixtures with average totals of 2.00, 2.40 and 2.25. The last 10 increased from 2.25 to 2.40 total goals per fixture against all history. Over 2.5 fell from 41.7% to 40.0%, a 1.7 percentage-point reduction. The chronological Over 2.5 streak analysis ended with one Under and recorded longest streaks of two Over and three Under.

The legacy shared analysis also returned 12 games for Atlas in this example, split nine home and three away, but reported 2.42 total goals per fixture and 50.0% Over 2.5. It used betting-result eligibility, raw date keys, permissive score conversion and a first-record policy. The revised report uses eight home and four away valid scored fixtures and excludes the 2–1 versus 4–1 conflict without resolving it.

## Verification

- All 319 frontend tests across 35 suites and all three backend tests passed. The production build passed with existing App lint and Browserslist warnings.
- Chromium checked the production build at 1440 px and 390 px. The scripted checks covered automatic population, venue switching, search, geography, minimum sample, date ranges, advanced bounds, sorting, pagination, details, goal distribution, fixture history, diagnostics and reset. At 390 px the table scrolls in its container.
- The shared `analyzeScoringPatterns` and `getScoringRecommendation` outputs were deep-equal on both revisions with identical original rows. This comparison included the analysis returned and stored, loading transitions and three recommendation lookups, including a missing-team lookup. The shared analysis returned 177 entries in both revisions.
- The recommendation-engine replay used the same frozen 132 synthetic rows at both revisions. All outputs matched byte for byte for 81 fixture evaluations and 1,053 candidates. SHA-256 `ad2b7998ba7f3955743ae33080aaaef6b0587ca5dcfe5b42ebdf8399911750d1`.
- The priced ticket regression also matched candidate scores, order and eligibility for all 130 candidates and matched the ten selected legs.
