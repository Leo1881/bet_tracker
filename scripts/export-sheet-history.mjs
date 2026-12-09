import "dotenv/config";
import sheets from "../backend/googleSheets.cjs";

try {
  const snapshot = await sheets.readSheet("Sheet1");
  process.stdout.write(JSON.stringify(snapshot) + "\n");
} catch {
  console.error("Historical export failed. Check the backend Sheets configuration and spreadsheet access.");
  process.exitCode = 1;
}
