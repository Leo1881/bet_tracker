# Combo tab validation

Baseline commit `4815991b802a223c1501b7431ae83a9e06225052` on `feature/recommendation-engine-v2`.

The read-only Sheet1 export failed in the Cloud workspace. The historical comparison and recommendation replay below use synthetic inputs. Live Sheet1 row counts, qualification counts and team-level reconciliations remain outstanding.

## Implementation status

| Item | Status | Implementation |
|---|---|---|
| CB-01 | Implemented | One canonical record per fixture and selection. Conflicts are counted and excluded with pending, void, push and unknown outcomes from binary results. |
| CB-02 | Implemented | Specific SW sides, DC 1X, X2 and 12, and directional goals lines have separate records. |
| CB-03 | Implemented | Shared Top Teams attribution rules select teams and actual fixture venues. Ambiguous and draw-only selections are excluded. |
| CB-04 | Implemented | Individual primary, individual goals and joint matched results have separate samples, rates and scores. |
| CB-05 | Implemented | Each exact market must meet its own sample and the configurable 65% default individual success threshold. |
| CB-06 | Implemented | The existing effective blacklist controls reporting visibility before ranking limits. Hidden qualifying teams are counted. |
| CB-07 | Implemented | The tab reads the dashboard's prepared selection data, including normalized fixture identity and deduplication. |
| CB-08 | Implemented | Individual scores use the harmonic mean of the already percentage-scaled Wilson bounds. Joint scores use the matched-outcome Wilson bound. |
| CB-09 | Implemented | Joint outcomes use the intersection of the two exact markets' settled fixture IDs and preserve all four result categories. |
| CB-10 | Implemented | Each sample displays its size, record, historical rate, Wilson bound and volume label. Zero matched fixtures show an explicit evidence message. |
| CB-11 | Implemented | Overall, Home and Away use venue-specific fixture records for individual and joint statistics. |
| CB-12 | Implemented | Team search, country, country-dependent league, SW/DC mode and exact primary and goals filters. |
| CB-13 | Implemented | Independent primary, goals and joint sample thresholds offer 5, 6, 10, 15, 20, 30, 50 and 100. Each defaults to six. Joint sample insufficiency leaves the individual ranking available. |
| CB-14 | Implemented | Team details render on expansion, with exact alternatives, all venues, four joint outcomes, and qualification reasons. |
| CB-15 | Implemented | The newest valid settled fixture anchors activity. Each side and the matched pair show its latest relevant date and days since. The default activity window is All historical activity. |
| CB-16 | Implemented | Both modes read one shared app snapshot. A successful explicit Sheet1 refresh updates it. Failed or empty refreshes leave the previous results and last successful timestamp available. |
| CB-17 | Implemented | Limits of 10, 20, 35, 50, 100 and All apply after qualification and blacklist visibility. Defaults, counts and reset are exposed. Counts use the first exclusion in individual, joint, then blacklist order. |
| CB-18 | Implemented | Dark responsive filters, desktop rankings, mobile cards and expandable outcome distributions. The methodology states the historical coverage and probability limitations. |

Individual ranking ties favour the larger of the two pairs' smaller settled samples. Joint ranking ties favour the larger matched sample. Remaining ties use exact market keys and stable country, league and team identity. A joint ranking requires both individual markets to qualify, the joint sample minimum and any selected activity window. It uses no additional joint success-rate threshold.

## Same-input historical comparison

Both versions received the same 107 synthetic rows and effective blacklist. The sample includes duplicate slips, a yearless date with a valid booking anchor, conflicting outcomes, unsupported draw-only evidence, an unresolved date, unsettled outcomes, competing goal lines, and disjoint fixture samples. The reference date was 26 October 2026.

| Data integrity measure | Revised count |
|---|---:|
| Raw historical rows | 107 |
| Records after canonical deduplication | 104 |
| Duplicate rows collapsed | 3 |
| Conflicting selection identities | 1 |
| Selections with unresolved dates | 1 |
| Selections with an unverified fixture identity | 1 |
| Attributable selection records before outcome filtering | 102 |
| Excluded from attribution | 2 |
| Attributable settled wins and losses | 97 |

Three collapsed rows include the second instance of one conflicting selection. Its canonical record remains available for diagnostics. The two unattributable records were the unresolved fixture and the draw-only selection. The other five attributable records without a binary outcome were the conflict, pending, void, push and unknown.

| View | Matching | Visible qualifying | Individual exclusions | Joint exclusions | Blacklist exclusions |
|---|---:|---:|---:|---:|---:|
| SW + O/U, legacy | — | 3 | — | — | — |
| SW + O/U, revised individual | 4 | 2 | 1 | — | 1 |
| SW + O/U, revised joint | 4 | 1 | 1 | 1 | 1 |
| DC + O/U, legacy | — | 3 | — | — | — |
| DC + O/U, revised individual | 4 | 2 | 1 | — | 1 |
| DC + O/U, revised joint | 4 | 1 | 1 | 1 | 1 |

In each mode, the displayed individual pairs had matched samples of zero for Beacon and eight for Atlas. Counting every exact alternative under those two displayed teams, each mode had one pair with zero matches and two pairs with eight matches. One eight-match alternative failed the individual goals rate threshold.

| Team and pair | Primary W–L, sample, success, Wilson | Goals W–L, sample, success, Wilson | Matched, joint success, joint Wilson | Individual score |
|---|---|---|---|---:|
| Atlas · Straight Win Home + Over 2.5 | 8–2, 10, 80.0%, 49.02% | 7–3, 10, 70.0%, 39.68% | 8, 62.5%, 30.57% | 43.85 |
| Atlas · DC 1X + Over 2.5 | 8–1, 9, 88.9%, 56.50% | 7–3, 10, 70.0%, 39.68% | 8, 75.0%, 40.93% | 46.62 |
| Beacon · Straight Win Home or DC 1X + Over 0.5 | 6–0, 6, 100%, 60.97% | 6–0, 6, 100%, 60.97% | 0, no matched fixture evidence | 60.97 |

Atlas matched on 1–8 October in both modes. The Straight Win pair gave five both won, one primary only, one goals only and one neither. The DC pair gave six both won, one primary only, zero goals only and one neither. Atlas's two additional goals fixtures were away. Its Over 2.5 record reconciles to 6–2 at home plus 1–1 away. Neither away fixture had a matching Straight Win Home or DC 1X record. The legacy report put Atlas's pooled goals market at 8 wins from 11 fixtures and its broad SW record at 10 wins from 13. Normalized selection identity, removal of the conflicting SW outcome, exclusion of the draw case and separating the goals lines produce the revised exact records.

Beacon's individual markets both went 6–0, with primary selections recorded on 1–6 October and goals recorded on 21–26 October. It has zero joint evidence despite its leading individual score. Delta's legacy goals record counted a win on all six fixtures by pooling Over 2.5 and Under 3.5. Each exact line went 3–3, so neither qualifies at 65%. Cedar met the sample and rate thresholds and was hidden by the shared effective blacklist.

## Automated and browser checks

- Frontend passed 290 tests in 31 suites. Backend passed all three tests. The production build passed with existing App lint and Browserslist warnings.
- Chromium verified the production build at 390 px and 1440 px with synthetic data. Mobile cards and the desktop ranking had no horizontal page overflow with details collapsed or expanded. Both modes, the individual-to-joint switch, alternate pairs and reset were exercised.
- Component tests verified a single refresh across both modes, including switching modes while the request was in flight. A rejected refresh kept the prior records and timestamp. A transport test verified that explicitly refreshing Sheet1 surfaces a Sheets error without reading the database fallback.
- The existing recommendation replay ran at both revisions on the identical frozen 132-row synthetic input. The full outputs matched byte for byte for 81 fixture evaluations and 1,053 candidate evaluations, including recommendation scores, eligibility and selections. SHA-256 `ad2b7998ba7f3955743ae33080aaaef6b0587ca5dcfe5b42ebdf8399911750d1`.
- A separate priced-fixture run compared all 130 ordered candidates for ten fixtures and all ten selected ticket legs. The results were deep-equal.
