const {readFileSync} = require("node:fs");
const {google} = require("googleapis");

const fixtureTabs = new Set(["Sheet1", "Sheet3"]);
const allowedTabs = new Set([...fixtureTabs, "Sheet2", "Sheet4", "Sheet7"]);
const scope = "https://www.googleapis.com/auth/spreadsheets.readonly";
const fixtureFields = "sheets/data/rowData/values(formattedValue,effectiveValue/numberValue,effectiveFormat/numberFormat/type)";

function createSheetsReader(env = process.env, api = google) {
  let sheets;
  return async function readSheet(tab) {
    if (!allowedTabs.has(tab)) throw new Error("Unknown sheet");
    try {
      const spreadsheetId = env.GOOGLE_SHEETS_SPREADSHEET_ID;
      if (!spreadsheetId) throw new Error("Missing spreadsheet ID");
      if (!sheets) {
        const json = env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON ||
          (env.GOOGLE_APPLICATION_CREDENTIALS && readFileSync(env.GOOGLE_APPLICATION_CREDENTIALS, "utf8"));
        if (!json) throw new Error("Missing service account");
        const credentials = JSON.parse(json);
        if (credentials.type !== "service_account" || typeof credentials.client_email !== "string" ||
          typeof credentials.private_key !== "string") throw new Error("Invalid service account");
        const auth = new api.auth.JWT({email: credentials.client_email, key: credentials.private_key, scopes: [scope]});
        sheets = api.sheets({version: "v4", auth});
      }
      const options = {timeout: 60000};
      if (fixtureTabs.has(tab)) {
        const {data} = await sheets.spreadsheets.get({
          spreadsheetId, ranges: [tab], fields: fixtureFields,
        }, options);
        return data;
      }
      const {data} = await sheets.spreadsheets.values.get({spreadsheetId, range: tab}, options);
      return data;
    } catch {
      // Google errors can contain request headers and credentials.
      throw new Error("Google Sheets is unavailable. Check the backend configuration and spreadsheet access.");
    }
  };
}

const readSheet = createSheetsReader();

function registerSheetsRoutes(app, read = readSheet) {
  app.get("/api/sheets/:tab", async (req, res) => {
    if (!allowedTabs.has(req.params.tab)) return res.status(404).json({error: "Unknown sheet"});
    try {
      return res.json(await read(req.params.tab));
    } catch {
      return res.status(503).json({error: "Google Sheets is unavailable. Check the backend configuration and spreadsheet access."});
    }
  });
}

module.exports = {createSheetsReader, readSheet, registerSheetsRoutes};
