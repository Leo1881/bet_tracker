# Recommendation Engine V2 acceptance remediation

## Evidence risk policy

V2 already classified historical samples below seven as High risk, samples of 7–19 as Medium, and samples of 20 or more as Standard. The five sample labels remain None (0), Insufficient (1–2), Very limited (3–6), Limited (7–19) and Standard (20+). One-sided totals evidence remains High. Existing primary cross-competition, standings and previous-season rules still apply.

Applied independent opponent evidence from another competition now contributes Medium Evidence Risk, consistent with the primary cross-competition rule. A candidate can move from Low to Medium Overall Risk when its score-based risk was Low. The ticket gate blocks High risk, so this change alone leaves ticket readiness intact. Available opponent evidence with zero effective weight does not contribute a cross-competition risk factor. The reported overall opponent weight is its within-history weight multiplied by the effective historical weight and any existing competition multiplier.

DC12 estimates the draw rate from unique results and can fall back to league fixtures. Its evidence requirements differ from totals, which use each team's scoring history. One-sided DC12, league fallback and uneven team coverage are visible diagnostics. They do not change aggregate severity, eligibility or ticket readiness. A DC12 card can therefore retain Low risk under the current rules while explicitly showing missing team evidence. Whether to assign a Medium floor to one-sided DC12 or league fallback, or to define a material imbalance threshold, is a policy decision for approval after stratified historical evaluation.

## Historical validation readiness (V2-F07)

The existing replay already uses the shared engine, deduplicates normalized fixtures, reports conflicting scores and bad dates, isolates prediction history to earlier days, and settles selected and rejected candidates. It reports market and score-band summaries, eligibility, coverage and descriptive Wilson intervals where one settled candidate per fixture supports that calculation. Candidate rows are correlated. Results from selectively collected fixtures have limited applicability to the full league schedule.

To evaluate all remaining strata, add as-of candidate-level replay output for score support, applicable risk factors, evidence source and home/away/shared counts, plus the selected candidate and eligible alternatives for paired comparisons. Use a frozen, predeclared holdout. Use fixture-clustered uncertainty for pooled candidate comparisons and account for repeated teams and competitions. Validate eligible and ticket-ready pick rates alongside coverage and settlement. Holdout review must precede any scoring or threshold changes.

Required inputs:

- Settled historical rows with original DATE, BET_ID booking anchor, country, competition, home and away identifiers and final scores. Include disputed results and corrections with provenance so conflicts are resolved or excluded consistently.
- The exact original 50-fixture input (including the six reviewed cases), the historical snapshot used during acceptance, generated outputs and corrected proposed-bet fields.
- Timestamped pre-match 1X2 and actual recommended-market odds, league position/games played/points fields, recent form and provenance of each value. Include the odds source and timestamps, including timestamps for recommendation generation. Preserve missing inputs explicitly.
- Where representative coverage is required, the fixture universe, competition and season identifiers, selection criteria and which fixtures were available to the application at each date.

Current results-only replay cannot establish live Straight Win selection frequency, validate odds adjustments or establish cross-market calibration. No statistical validation was performed as part of this remediation.
