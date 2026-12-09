const {test} = require("node:test");
const assert = require("node:assert/strict");
const {once} = require("node:events");
const express = require("express");
const {ownerAccess} = require("./access.cjs");
const {createSheetsReader, registerSheetsRoutes} = require("./googleSheets.cjs");

const config = {
  APP_ORIGIN: "https://private.example.test",
  APP_AUTH_USER: "fixture-test",
  APP_AUTH_PASSWORD: "test-only-long-owner-password",
};
const authorization = "Basic " + Buffer.from(`${config.APP_AUTH_USER}:${config.APP_AUTH_PASSWORD}`).toString("base64");

test("invalid or insecure owner configuration fails closed", () => {
  assert.throws(() => ownerAccess({}), /APP_ORIGIN/);
  for (const change of [
    {APP_AUTH_PASSWORD: "short"},
    {APP_ORIGIN: "http://private.example.test"},
    {APP_ORIGIN: "http://127.0.0.1:3001", HOST: "0.0.0.0"},
    {APP_ORIGIN: "https://private.example.test/path"},
  ]) assert.throws(() => ownerAccess({...config, ...change}), /APP_ORIGIN/);
});

test("HTTP guards cover Sheets, database routes and the frontend before reaching handlers", async t => {
  const app = express();
  const sheetsRead = [];
  app.use(ownerAccess(config));
  registerSheetsRoutes(app, async tab => {
    sheetsRead.push(tab);
    if (tab === "Sheet4") throw new Error("sensitive upstream response");
    return {tab};
  });
  app.get("/api/bets", (_, res) => res.json([{fixture: "Existing database route"}]));
  app.post("/api/bets", (_, res) => res.sendStatus(204));
  app.get("/", (_, res) => res.send("Frontend"));

  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const authenticated = {Authorization: authorization};
  for (const path of ["/", "/api/bets", "/api/sheets/Sheet1", "/api/sheets/Sheet3"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 401);
    assert.match(response.headers.get("www-authenticate"), /^Basic/);
  }
  const wrong = await fetch(base + "/api/sheets/Sheet1", {headers: {Authorization: "Basic d3Jvbmc="}});
  assert.equal(wrong.status, 401);
  assert.deepEqual(sheetsRead, []);
  const response = await fetch(base + "/api/sheets/Sheet1?range=Other&spreadsheetId=Other", {headers: authenticated});
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), {tab: "Sheet1"});
  assert.deepEqual(sheetsRead, ["Sheet1"]);
  assert.equal((await fetch(base + "/api/sheets/Sheet9", {headers: authenticated})).status, 404);
  const failed = await fetch(base + "/api/sheets/Sheet4", {headers: authenticated});
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /sensitive upstream response/);
  assert.equal((await fetch(base + "/api/bets", {headers: authenticated})).status, 200);
  assert.equal((await fetch(base + "/", {headers: authenticated})).status, 200);
  assert.equal((await fetch(base + "/api/bets", {
    method: "POST", headers: {...authenticated, Origin: "https://other.example.test"},
  })).status, 403);
  assert.equal((await fetch(base + "/api/bets", {
    method: "POST", headers: {...authenticated, Origin: config.APP_ORIGIN},
  })).status, 204);
});

test("service-account client uses read-only scope, preserves typed dates, and sanitizes errors", async () => {
  const calls = [];
  const api = {
    auth: {JWT: class { constructor(options) { calls.push(options.scopes); } }},
    sheets: () => ({spreadsheets: {
      get: async request => { calls.push(request); return {data: {sheets: []}}; },
      values: {get: async () => { throw new Error("private diagnostics"); }},
    }}),
  };
  const read = createSheetsReader({
    GOOGLE_SHEETS_SPREADSHEET_ID: "synthetic-id",
    GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON: JSON.stringify({
      type: "service_account", client_email: "test@example.test", private_key: "test-placeholder",
    }),
  }, api);
  await read("Sheet1");
  await read("Sheet3");
  assert.deepEqual(calls[0], ["https://www.googleapis.com/auth/spreadsheets.readonly"]);
  assert.deepEqual(calls.slice(1).map(request => request.ranges), [["Sheet1"], ["Sheet3"]]);
  assert.match(calls[1].fields, /effectiveValue\/numberValue/);
  assert.match(calls[1].fields, /formattedValue/);
  const safeMessage = {message: "Google Sheets is unavailable. Check the backend configuration and spreadsheet access."};
  await assert.rejects(read("Sheet2"), safeMessage);
  await assert.rejects(createSheetsReader({}, api)("Sheet1"), safeMessage);
  await assert.rejects(createSheetsReader({
    GOOGLE_SHEETS_SPREADSHEET_ID: "synthetic-id", GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON: "invalid",
  }, api)("Sheet1"), safeMessage);
});
