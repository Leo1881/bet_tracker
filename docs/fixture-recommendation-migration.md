# RS11–RS16 fixture recommendation migration

`recommendation_fixtures` owns the first captured prediction, odds and final
score. Existing `betslip_recommendations` rows become associations through a
foreign key. The association retains the BET_ID, batch, user's selection,
bet-specific result, AI fields and capture classification. Legacy rows and
their original columns stay intact, including repeated legacy associations.
New uploads are transactional and idempotent per fixture and BET_ID. Deleting
a slip batch removes only its associations. An unlinked canonical fixture
retains its original prediction and can be linked again later.

## RS17 legacy reconciliation

The reviewed preflight identified 874 rows, 428 fixtures, 874 distinct
fixture/slip pairs, 224 duplicate groups, 78 prediction disagreements and one
score conflict. No legacy prediction, odds, selection or association is
rewritten. The Barcelona correction changes the score and score-dependent
settlement fields on rows 587, 628 and 730 only. Row 678 already has the
verified 2–0 score. An unrecognized selection blocks apply pending owner
review. Selection alignment is independent of the result and remains intact.

The preview reports all candidates, storage timestamps, available generation
timestamps, recognizable booking dates, differing prediction fields and the
chosen source for each affected fixture. The uploader uses the database
default for `created_at`. A unique earliest timestamp, complete consistent
timestamps, and corroborating ID order can identify earliest **stored**
capture. A BET_ID date records booking and a generated timestamp records
generation. Neither establishes upload order. A missing timestamp, tie at the
earliest timestamp, or timestamp/ID contradiction makes provenance uncertain.
The lowest ID supplies the display snapshot in those cases. Only ordered,
pre-fixture-day sources with a compatible capture classification can enter
verified prospective metrics. Unknown timestamps and engine versions stay
unknown. Source selection never uses result, odds, correctness or confidence.
Every source is copied as a single snapshot with its captured odds.

The original SQL migration still blocks unreviewed prediction disagreements.
For RS17 use the wrapper below, which requires a reviewed preview and matching
restore preview. The wrapper compares the reviewed snapshot again under
an exclusive lock. Corrections, canonical inserts and verification commit in
one transaction. Unexpected scores, counts, or prior staging tables block
the operation.

## Rehearse against an isolated database

Use the same PostgreSQL major version as the target to rehearse backup,
migration and restore. The automated integration test uses a disposable
in-memory database and a loopback server. Install its optional test harness
outside the repository to leave application dependencies unchanged.

```sh
rs_harness=$(mktemp -d)
npm install --prefix "$rs_harness" --no-save @electric-sql/pglite@0.6.2 @electric-sql/pglite-socket@0.3.2
RS_TEST_MODULE_ROOT="$rs_harness" node backend/fixturePersistence.integration.mjs
RS_TEST_MODULE_ROOT="$rs_harness" node backend/fixtureReconciliation.integration.mjs
```

## Cutover after approval

1. Load the target connection string securely into `DATABASE_URL` and use an
   operator account authorized to back up and migrate. Start with the read-only
   preflight from the feature checkout.

   ```sh
   umask 077
   rs_work=$(mktemp -d)
   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f migrations/fixture-recommendation-preflight.sql
   node scripts/reconcile-fixture-recommendations.mjs preview > "$rs_work/rs17-reviewed.json"
   ```

   Record `legacy_rows`, `canonical_fixtures`, `preserved_association_rows`
   and `distinct_fixture_slip_pairs`. Review the 78 source decisions and the
   three proposed corrections in `rs17-reviewed.json`. A nonempty `blockers`
   array requires review before apply. Keep preview files private and outside
   the repository.

2. Pause all database writers, including the old application and imports.
   Record the currently deployed revision. Create a private backup and repeat
   preflight to capture the final counts. Rehearse restoration to a separate
   empty, isolated database before using the migration on the target. Load
   its connection string securely into `ROLLBACK_DATABASE_URL`. The restore
   preview must match the reviewed source preview. If a change occurred
   before writers were paused, repeat preview and review the changes.

   ```sh
   umask 077
   rs_backup="$rs_work/bet-tracker-before-fixture-storage-$(date -u +%Y%m%dT%H%M%SZ).dump"
   pg_dump --format=custom --file="$rs_backup" "$DATABASE_URL"
   pg_restore --list "$rs_backup"
   pg_restore --exit-on-error --single-transaction --dbname="$ROLLBACK_DATABASE_URL" "$rs_backup"
   DATABASE_URL="$ROLLBACK_DATABASE_URL" node scripts/reconcile-fixture-recommendations.mjs preview > "$rs_work/rs17-restored.json"
   cmp "$rs_work/rs17-reviewed.json" "$rs_work/rs17-restored.json"
   ```

3. Apply the migration once while writers are paused, then verify the database
   in a read-only transaction. Compare the first three counts with preflight.
   Unlinked fixtures and identity mismatches should both be zero at cutover.
   Unlinked fixtures can be created by normal slip deletion after cutover.

   ```sh
   node scripts/reconcile-fixture-recommendations.mjs apply "$rs_work/rs17-reviewed.json" \
     --verified-backup "$rs_backup" "$rs_work/rs17-restored.json"
   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
   BEGIN READ ONLY;
   SELECT count(*) AS canonical_fixtures,
          count(*) FILTER (WHERE reconciliation IS NOT NULL) AS reconciled_fixtures,
          count(*) FILTER (WHERE reconciliation->>'provenance' = 'uncertain') AS uncertain_provenance
   FROM recommendation_fixtures;
   SELECT id,actual_home_score,actual_away_score,actual_result,your_bet_won,system_prediction_accurate
   FROM betslip_recommendations WHERE id IN (587,628,678,730) ORDER BY id;
   SELECT count(*) AS association_rows, count(DISTINCT (fixture_id,bet_id)) AS distinct_fixture_slip_pairs
   FROM betslip_recommendations;
   SELECT count(*) AS unlinked_fixtures FROM recommendation_fixtures f
   WHERE NOT EXISTS (SELECT 1 FROM betslip_recommendations r WHERE r.fixture_id=f.id);
   SELECT count(*) AS identity_mismatches
   FROM betslip_recommendations r JOIN recommendation_fixtures f ON f.id=r.fixture_id
   WHERE (f.fixture_date,f.country_key,f.league_key,f.home_key,f.away_key)
      IS DISTINCT FROM (r.date,recommendation_fixture_key(r.country),recommendation_fixture_key(r.league),
                        recommendation_fixture_key(r.home_team),recommendation_fixture_key(r.away_team));
   COMMIT;
   SQL
   ```

4. Switch to the tested feature revision only after verification. Check that
   existing slips, stored recommendations, results, analytics and saved-slip
   PDFs load before resuming writes. Do upload or result-update smoke tests
   against the isolated database. Run the new application against the new
   schema and the old application against the old schema.

## Rollback

A migration error aborts the transaction and leaves the old schema intact.
After a committed migration, pause writers before rolling back. If no new
writes have occurred since the backup, restore the pre-migration backup into
a separate empty database and verify legacy counts and sample slips. Use the
existing PostgreSQL provisioning process to create this database and set
`ROLLBACK_DATABASE_URL` securely.

```sh
pg_restore --exit-on-error --single-transaction --dbname="$ROLLBACK_DATABASE_URL" "$rs_backup"
psql "$ROLLBACK_DATABASE_URL" -X -v ON_ERROR_STOP=1 \
  -c 'SELECT count(*) AS legacy_rows FROM betslip_recommendations'
```

Point the previous application revision at the verified restored database
before resuming writes. If writes occurred after cutover, first take a second
dump of the migrated database using the same private backup procedure. Restore
it separately and reconcile post-cutover uploads, results and deletions
against the old-schema copy with operator approval. Keep the migrated database
and its backup until reconciliation is verified. Older uniqueness rules can
reject valid post-cutover associations, so an automatic downgrade after new
writes would risk losing data.
