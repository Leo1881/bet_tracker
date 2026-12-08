# Performance and Analytics removal validation

Baseline commit `04b600ccaad04137f716427df2009cd84c90c278` on `feature/recommendation-engine-v2`.

The read-only Sheet1 export failed in the Cloud workspace. Historical reconciliation and recommendation regressions below used synthetic inputs. Live row counts, default qualification counts and independent live record reconciliation remain outstanding.

## Analytics removal

| Item | Status | Implementation |
|---|---|---|
| AN-R01 | Implemented | Analytics removed from desktop and mobile navigation. |
| AN-R02 | Implemented | The Analytics branch and import were removed from App. |
| AN-R03 | Implemented | Analytics sort and expansion state and its UI handlers were removed, along with the sort state and handlers for the previous Performance tables. Shared analytics data and calculations remain available to Bet Analysis and other callers. |
| AN-R04 | Implemented | Removed AnalyticsTab and its BetTypeChart after checking active imports. No Analytics-only tests were present. |
| AN-R05 | Implemented | An Analytics selection supplied to App resolves to Data View. The current baseline initializes Data View and has no tab-persistence reader. The App test injects a restored Analytics selection to verify fallback. |
| AN-R06 | Implemented | Existing desktop navigation and mobile selector presentation were retained and verified in Chromium. |

## Performance requirements

| Item | Status | Implementation |
|---|---|---|
| PF-01 | Implemented | Performance consumes the shared Dashboard canonical snapshot. |
| PF-02 | Implemented | The table distinguishes recorded and binary-settled selections. Expanded rows show every outcome class. Rates are unavailable without wins or losses. |
| PF-03 | Implemented | Minimum sample counts only wins and losses. |
| PF-04 | Implemented | Canonical family aggregates and exact markets have separate scopes. Ambiguous and unsupported selections have their own reporting bucket. |
| PF-05 | Implemented | Normalized country and league form the competition identity. |
| PF-06 | Implemented | The canonical conflict outcome is excluded from the binary denominator and reported in outcomes and diagnostics. |
| PF-07 | Implemented | Verified fixture IDs are counted separately. Missing identities are disclosed and omitted from fixture totals. |
| PF-08 | Implemented | All markets, a family aggregate or an exact market filters the parent row and all its details. |
| PF-09 | Implemented | Case-insensitive country and league search and a League-view country filter. In Countries view a league search locates its country, whose totals retain the full market and date scope. |
| PF-10 | Implemented | Sample choices are 5, 10, 20, 30, 50, 100 and 200. The default is 30 and there is one qualification threshold. |
| PF-11 | Implemented | The separate descriptive Wilson lower bound uses z = 1.96 and the binary selection count. |
| PF-12 | Implemented | Family and exact breakdowns independently reconcile to their parent records. Smaller groups remain visible with sample labels and qualification indicators. |
| PF-13 | Implemented | Recent windows use the last 10, 20 and 50 dated binary selections in the shared Dashboard order and show actual sample counts. |
| PF-14 | Implemented | All history, four reference-date periods and an inclusive custom range. Relative periods include the reference date and preceding N − 1 days. Date restrictions omit unresolved dates. |
| PF-15 | Implemented | Shared descriptive sample bands are shown in expanded breakdowns. |
| PF-16 | Implemented | Country rows count underlying scoped selections and expose each constituent league, including those below the main threshold. Records with a known country and a missing league are shown as League not recorded. |
| PF-17 | Implemented | Dataset diagnostics and filtered diagnostics are shown separately. Duplicate removal is dataset-wide, and filtered counts are unavailable while the date range is invalid. |
| PF-18 | Implemented | Qualification precedes deterministic sorting and page slicing. Results show available, matching, qualifying, excluded and displayed counts. Filters reset the page and full reset restores defaults and collapses details. |
| PF-19 | Implemented | Compact dark League/Country table, sortable headers, stable row expansion, and contained horizontal scrolling. |

## Calculation definitions

Recorded selections are canonical selections in scope, including pending, void, push, unknown and conflicts. Settled selections equal wins plus losses. Historical success equals wins divided by settled selections. Wilson is the standard 95% lower bound calculated with z = 1.96 and presented separately. Multiple selections from one fixture may be correlated.

Fixture count is the number of distinct verified canonical fixture IDs in scope, across all outcome classes. Records missing a country are excluded from geographic groups. A country can still include records with a missing league. Valid recorded outcomes with unresolved dates can contribute to All history, and appear only in undated, non-chronological totals. Recent windows and restricted periods omit them. The report uses the newest valid dated settled fixture in the dataset as its period reference.

Family and exact breakdowns are alternative partitions of the same selections. Summing both tables doubles the selection counts. Summing fixture counts across markets can also duplicate fixtures even within one partition.

## Synthetic historical reconciliation

The same input supplied 217 raw rows, including deliberately equivalent aliases and dates, a conflicting selection, non-binary outcomes, and the same fixture names in identically named leagues across countries.

| Measure | Revised |
|---|---:|
| Raw rows | 217 |
| Canonical selections | 215 |
| Duplicates collapsed | 2 |
| Conflicting selection identities | 1 |
| Unresolved dates | 1 |
| Selections without a verified fixture identity | 3 |
| Selections missing a country or league | 2 |
| Ambiguous or unsupported markets | 1 |
| Non-binary outcomes | 5 |
| Unique verified fixtures | 206 |
| Countries available / qualifying at 30 | 3 / 3 |
| Competitions available / qualifying at 30 | 30 / 2 |

The raw source ledger contains 32 dated Straight Win Home selections for Harbour (ZA), comprising 25 wins and seven losses. One additional unresolved-date Straight Win was recorded as a win. Over 2.5 adds two wins and one loss, Under 2.5 adds one loss and one conflict, and the ambiguous market contributes one recorded win in the All markets scope. Pending, void, push and unknown each add one record. This reconciles to 43 records, 38 settled and 36 verified fixtures. The verified fixture total is 32 original fixture dates plus four distinct non-binary fixture dates. Other selections with known dates refer to the original 32 fixtures.

| Scope | Fixtures | Recorded | Settled | W–L | Success | Wilson |
|---|---:|---:|---:|---:|---:|---:|
| Harbour, ZA | 36 | 43 | 38 | 29–9 | 76.3% | 60.8% |
| Harbour, GB | 30 | 30 | 30 | 29–1 | 96.7% | 83.3% |
| ZA | 41 | 49 | 44 | 31–13 | 70.5% | 55.8% |
| Harbour, ZA · Over 2.5 | 3 | 3 | 3 | 2–1 | 66.7% | 20.8% |

ZA totals reconcile to Harbour's 29–9, Valley's 2–3 and one loss with no recorded league. Valley remains in ZA's expanded competition breakdown even though it fails the default minimum for the main League table. The fixture total across the dataset adds 36 from Harbour (ZA), 30 from Harbour (GB), five from Valley and 135 from the 27 other five-fixture leagues. The three unverified selections have no counted fixture. The newest settled fixture was 1 November 2026. The recent Harbour (ZA) windows were 3–7 from 10, 13–7 from 20, and 28–9 from 37. The unresolved-date win is included only in the all-history record.

Legacy Performance showed 29 league rows and two country rows using its original five-record cutoff. It lost the Harbour (GB) records in its input deduplication because the raw fixture keys omitted country and competition. The revised League view showed both Harbour competitions and filtered out 28 below-minimum groups. The legacy Harbour (ZA) row showed 40 counted bets, 30–9 settled, one pending and a 76.9% success rate. It retained the first outcome from the Under 2.5 conflict and had no separate void, push or unknown counts. The revised row removes that win from the binary denominator and shows the five non-binary records, explaining the change to 43 recorded and 38 settled.

## Verification

- All 300 frontend tests in 33 suites and all three backend tests passed. The production build passed with pre-existing App lint and Browserslist warnings.
- Chromium checked the production build at 1440 px and 390 px with the same synthetic history. Tests exercised navigation, both views, exact-market and date filters, country and search filters, minimum sample, sorting, paging, reset, empty states, expanded market details and country-to-league details. At 390 px the table scrolls within its region. No page-level horizontal overflow was observed.
- The legacy country and league calculation outputs were deep-equal at both revisions on identical inputs. An App test verifies navigation to Bet Analysis after resolving an Analytics selection.
- The recommendation replay ran at both revisions on identical frozen 132-row synthetic inputs. Full outputs were byte-identical across 81 fixture evaluations and 1,053 candidate evaluations. SHA-256 `ad2b7998ba7f3955743ae33080aaaef6b0587ca5dcfe5b42ebdf8399911750d1`.
- The separate priced ticket check returned identical ordered outputs, candidate scores and eligibility for all 130 candidates and identical selections for all ten ticket legs.
