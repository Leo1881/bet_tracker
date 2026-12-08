# Avoid Teams and Odds removal validation

Baseline commit `39f4c0b39dd969744355fc286c3b316bfb841259` on `feature/recommendation-engine-v2`.

The read-only Sheet1 export failed in the Cloud workspace. Historical reconciliation and the regression comparisons below used frozen synthetic inputs. Live counts, live provenance and live record reconciliation remain outstanding.

## Avoid Teams implementation status

| Item | Status | Implementation |
|---|---|---|
| AV-01 | Implemented | Uses Dashboard's canonical historical snapshot and verified fixture identities, including date. |
| AV-02 | Implemented | Country and competition are part of the historical fixture and team keys. |
| AV-03 | Implemented | Counts all-won, all-lost and mixed fixtures separately from individual selection outcomes. |
| AV-04 | Implemented | Reuses the canonical Top Teams market attribution and actual home or away position. |
| AV-05 | Implemented | Exact markets and family aggregates each describe a separate partition of the same evidence. |
| AV-06 | Implemented | Historical identities use case and whitespace normalization with team, country and league as the key. |
| AV-07 | Implemented | Canonical conflicts and pending, void, push and unknown outcomes are excluded from settled statistics and disclosed. |
| AV-08 | Implemented | Separates verified fixtures, settled selections, wins, losses, non-binary results, conflicts and the full-precision loss rate. |
| AV-09 | Implemented | Receives the actual effective blacklist and its available upstream provenance from App. |
| AV-10 | Implemented | Uses shared matching only to link explicit effective entries and canonical identities. Multiple matches are inspectable separately. |
| AV-11 | Implemented | Manual and pinned entries remain visible. No policy loss figure is displayed for a pinned or manual entry without a dynamic provenance record. |
| AV-12 | Implemented | Historical rates remain unrounded through calculation and sorting. Existing policy rounding stays in the legacy data. |
| AV-13 | Implemented | The guarded Sheet1-only refresh rejects empty or invalid snapshots, preserves prior data on failure and timestamps success. |
| AV-14 | Implemented | Active list and Historical evidence use distinct inputs and qualification rules. The latter includes unlisted historical teams. |
| AV-15 | Implemented | Manual, dynamic and pinned origins can overlap on one entry. Source filtering and membership counts use available provenance. |
| AV-16 | Implemented | Scope-specific family and exact market records reconcile to the selected venue and market. |
| AV-17 | Implemented | Overall, Home and Away use their actual attributable samples. Missing venue samples have unavailable rates. |
| AV-18 | Implemented | Case-insensitive search and country-dependent league options. Unrestricted geography retains entries missing country or league. |
| AV-19 | Implemented | The historical minimum is five settled selections by default, with 3, 5, 10, 15, 20, 30, 50 and 100 options. The Active list has no sample threshold. |
| AV-20 | Implemented | Last 5, 10 and 20 dated settled selections with actual available sample sizes and deterministic ties. |
| AV-21 | Implemented | All history, inclusive relative and custom date ranges, anchored to the newest verified settled fixture date. |
| AV-22 | Implemented | Dynamic listing conditions use original legacy matches and rounded policy rate. Manual source notes and pinned configuration are reported separately. |
| AV-23 | Implemented | Historical records are paginated newest first using canonical selection keys. Conflicting or invalid fixture scores are unavailable. |
| AV-24 | Implemented | Dataset diagnostics separate raw rows, canonical selection counts, verified fixtures, and ambiguous active-to-historical identity links. Filtered diagnostics count attributable evidence before qualification. |
| AV-25 | Implemented | Descriptive samples from Insufficient through Larger appear in venue and market details. The report discloses selective historical coverage. |
| AV-26 | Implemented | Per-view sorting and 25/50/100-row pagination apply after filters. Null numbers sort after valid values. Reset restores default scope, sorting and collapsed details. |
| AV-27 | Implemented | Compact dark tables with contained scroll, stable detail keys, and separate policy and historical evidence. |
| AV-28 | Implemented | Uses memoized parent inputs and updates with historical, effective blacklist and manual changes. No writes are triggered by the report or refresh. |

## Odds removal implementation status

| Item | Status | Implementation |
|---|---|---|
| OD-R01 | Implemented | Removed the Odds navigation entry from the shared desktop and mobile list. |
| OD-R02 | Implemented | Removed the `odds` render branch and OddsTab import. |
| OD-R03 | Implemented | Removed tab-only sort state, expansion state, handlers, derived calculations and hook wiring. |
| OD-R04 | Implemented | Removed `src/components/OddsTab.js` after verifying its sole running consumer. No OddsTab-specific test existed. Odds utilities and services remain. |
| OD-R05 | Implemented | Central tab resolution sends Odds, Analytics and unknown identifiers to Data View. Valid hidden views remain valid. Restoration cases were exercised by injecting the selected state. |
| OD-R06 | Implemented | Odds ingestion, stored odds and recommendation and ticket logic retain their existing implementations. |

## Historical evidence versus active policy

Historical outcomes use canonical selections, with two-team market outcomes attributable once per participant in that team's venue. Straight Win attributes only to its selected team. Double Chance 1X attributes to home, X2 to away, and 12 to both. Exact goals selections attribute to both. Unsupported and ambiguous cases are excluded. A verified unique fixture is counted when it has at least one attributable binary selection. A fixture with wins and losses is mixed. Selection loss rate divides losses by wins plus losses. Dates with unresolved identity cannot supply verified evidence. Recent windows and date filters use only verified dates and the Dashboard's deterministic date/fixture/selection tie-break.

The legacy dynamic service continues to group by raw team label and a home/away/league fixture key without date or country. Any winning selection marks that policy match as won. It applies the existing rounded policy rate and the three policy thresholds of 3 matches at 40%, 5 at 30%, or 8 at 25% loss. Manual entries precede the dynamic/pinned output in the effective merge. Provenance is recovered only from available upstream records with the same trim/lowercase policy key. An origin already discarded by the upstream merge cannot be reconstructed. The configured pinned placeholder rates are preserved in policy objects and omitted from displayed historical and dynamic-policy rates.

The existing matcher uses aliases and substring matching. The Active list presents explicit effective entries, while each Historical evidence row represents a single normalized team, country and competition. A historical identity can have more than one policy match, and an effective entry can match more than one historical identity. The independent evidence never changes qualification or membership.

## Synthetic historical reconciliation

The same source ledger supplied 175 historical rows. The newest verified settled fixture date was 14 October 2026.

| Measure | Count |
|---|---:|
| Historical source rows | 175 |
| Canonical selections | 172 |
| Duplicate selection rows collapsed | 3 |
| Conflicts | 1 |
| Non-binary selections | 5 |
| Unresolved dates | 1 |
| Missing usable identities | 2 |
| Ambiguous or unsupported selections | 1 |
| Attributable selections | 169 |
| Attributable settled selections counted once per canonical selection | 164 |
| Verified fixtures with attributable settled evidence | 162 |
| Mixed fixtures across attributable canonical selections | 2 |
| Canonical historical team identities | 34 |
| Dynamic source memberships | 2 |
| Manual source memberships | 4 |
| Pinned source memberships | 1 |
| Effective entries | 6 |
| Historical identities matched by policy | 5 |
| Effective entries with multiple historical matches | 1 |
| Historical identities qualifying at the default minimum | 32 |

Three duplicate removals reflect two repeated selections and one collapsed conflicting group. Of the 172 canonical records, two have unresolved identities and one has unsupported attribution, leaving 169 attributable records. The conflict plus pending, void, push and unknown account for the five non-binary records excluded from settled counts. The 164 settled selections include two additional selections on already-counted fixtures. Source memberships sum to seven because Atlas is both manual and dynamic.

| Atlas (ZA · Harbour) scope | Verified fixtures | Settled | Wins | Losses | Selection loss rate | All won / all lost / mixed |
|---|---:|---:|---:|---:|---:|---:|
| Overall | 6 | 8 | 3 | 5 | 62.5% | 1 / 3 / 2 |
| Home | 5 | 6 | 2 | 4 | 66.7% | 1 / 3 / 1 |
| Away | 1 | 2 | 1 | 1 | 50.0% | 0 / 0 / 1 |

The original Atlas rows include a home Straight Win loss and Over 2.5 win on 1 October, another loss against the same opponent on 2 October, losses against B and C on 3 and 4 October, then a Straight Win on 5 October. The only away fixture on 6 October combines one DC X2 loss and one Under 3.5 win. This ledger reconciles to five Straight Win Home selections (1–4), one Over 2.5 win, one DC X2 loss and one Under 3.5 win. The legacy Atlas record was four wins and three losses across seven policy matches (42.9%). The policy merged the two dates against Opponent A, obscured the loss on each mixed fixture, combined Atlas records across ZA and GB, and retained an unresolved-date loss. The historical report exposes both Atlas identities without merging them.

Rovers retained a dynamic entry with three losses from six policy matches. Man Utd and North were manual entries linked through alias and substring matches respectively. Manual Only and the pinned FC Kairat Almaty had no historical identity in the synthetic input.

## Verification and regressions

- All 332 frontend tests in 37 suites and all three backend tests passed. The production build passed with pre-existing App lint and Browserslist warnings.
- Chromium verified the production build at 1440 px and 390 px. Checks covered both views, all three source types, source/search/geography/venue/market/date/sample/status filters, sort and pagination, policy reasons, selection records, mixed outcomes, diagnostics, refresh loading and failure recovery, reset, empty states and Odds navigation removal. The mobile table scrolls within its region. App tests verified restored Odds, restored Analytics and invalid identifier fallback.
- The legacy regression compared dynamic and effective entries, ordering, pinned config, manual overlays, qualification boundaries, name and alias matches, the shared Odds analytics and range service outputs, odds traps, candidate warnings and eligibility. The targeted fixture set included dynamically listed Rovers, manually listed Atlas and Man Utd, pinned FC Kairat Almaty, alias Manchester United and substring North County. Twelve fixtures included both qualifying and disqualifying prices for Straight Win and 13 ranked markets per fixture. Full outputs and all twelve selected legs matched. Combined regression SHA-256 `aec2fec01f18cc972776e7d2990e2a8126f30a6f50b5bc8f4b8f80ae49ffe756`.
- The existing recommendation replay used the same frozen 132-row synthetic input. The full output matched byte for byte across 81 fixtures and 1,053 candidates. SHA-256 `ad2b7998ba7f3955743ae33080aaaef6b0587ca5dcfe5b42ebdf8399911750d1`.
- The established priced regression also matched all 130 ordered candidates, scores and eligibility, and all ten selected ticket legs.
