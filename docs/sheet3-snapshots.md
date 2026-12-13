# Sheet3 history

Run the usual build and restart the server. The server applies
`migrations/input-snapshots.sql` on startup in the existing PostgreSQL database.
This requires the existing fixture schema and permission to create tables and
indexes. If a database administrator manages the schema, they can apply the
same SQL before restart.

Generate recommendations with one slip in Sheet3. Correct standings warnings
and generate again if needed. The app keeps the imported rows in memory.
Upload before editing Sheet3 or closing the page. If Sheet3 changes, rerun
analysis. Wait for the confirmation showing new and reused snapshots before
overwriting the sheet.

## Review an upload

While signed in, open the API path below with the encoded bet ID.

`/api/betslip-recommendations/snapshots?bet_id=2026%2F12%2F13%20-%20650`

Each result has the imported Sheet3 fields (date normalized, slip ID stored
separately), effective form, evaluated market candidates including rejections,
prediction, engine version, generation and upload times, and fixture scores
when available. This archive does not copy the entire Sheet1 history.

The first prediction in recommendation_fixtures remains authoritative.
Only runs marked is_original captured that first prediction. An existing
fixture can have later runs with no archived first run. Historical inputs
cannot be reconstructed from today's sheet. Use fixture_id to avoid counting
a fixture repeatedly across slips. Repeating the same upload is idempotent.
A fresh analysis has its own generation time even when its inputs are reused.
