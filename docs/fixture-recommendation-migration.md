# RS11–RS16 fixture recommendation migration

`recommendation_fixtures` owns the first captured prediction, odds and final
score. Existing `betslip_recommendations` rows become associations through a
foreign key. The association retains the BET_ID, batch, user's selection,
bet-specific result, AI fields and capture classification. Legacy rows and
their original columns stay intact, including repeated legacy associations.
New uploads are transactional and idempotent per fixture and BET_ID. Deleting
a slip batch removes only its associations. An unlinked canonical fixture
retains its original prediction and can be linked again later.

Legacy timestamps and versions are copied only when present. Existing unknown
values stay unknown. Preflight flags differing prediction content (including
capture classification), incomplete fixture identities and incompatible
scores. The migration aborts for these cases and if objects from the earlier
staging migration already exist. Review the listed legacy row IDs using the
original records and approve a reconciliation explicitly before retrying. The
migration does not pick a winner among disputed predictions or scores.

## Rehearse against an isolated database

Use the same PostgreSQL major version as the target to rehearse backup,
migration and restore. The automated integration test uses a disposable
in-memory database and a loopback server. Install its optional test harness
outside the repository to leave application dependencies unchanged.

```sh
rs_harness=$(mktemp -d)
npm install --prefix "$rs_harness" --no-save @electric-sql/pglite@0.6.2 @electric-sql/pglite-socket@0.3.2
RS_TEST_MODULE_ROOT="$rs_harness" node backend/fixturePersistence.integration.mjs
```

## Cutover after approval

1. Load the target connection string securely into `DATABASE_URL` and use an
   operator account authorized to back up and migrate. Start with the read-only
   preflight from the feature checkout.

   ```sh
   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f migrations/fixture-recommendation-preflight.sql
   ```

   Record `legacy_rows`, `canonical_fixtures`, `preserved_association_rows`
   and `distinct_fixture_slip_pairs`. Resolve every reported gate before
   continuing. Shared preflight output should contain only approved information.

2. Pause all database writers, including the old application and imports.
   Record the currently deployed revision. Create a private backup and repeat
   preflight to capture the final counts. Rehearse restoration to a separate
   empty database before using the migration on the target.

   ```sh
   umask 077
   rs_backup="bet-tracker-before-fixture-storage-$(date -u +%Y%m%dT%H%M%SZ).dump"
   pg_dump --format=custom --file="$rs_backup" "$DATABASE_URL"
   pg_restore --list "$rs_backup"
   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f migrations/fixture-recommendation-preflight.sql
   ```

3. Apply the migration once while writers are paused, then verify the database
   in a read-only transaction. Compare the first three counts with preflight.
   Unlinked fixtures and identity mismatches should both be zero at cutover.
   Unlinked fixtures can be created by normal slip deletion after cutover.

   ```sh
   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f migrations/fixture-recommendation-storage.sql
   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
   BEGIN READ ONLY;
   SELECT count(*) AS canonical_fixtures FROM recommendation_fixtures;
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
