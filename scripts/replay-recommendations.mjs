import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// Use the same extensionless imports as the React app.
const source = new URL("../src/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    const needsExtension = specifier.startsWith(".") && context.parentURL?.startsWith(source) &&
      !/\.[a-z]+$/i.test(specifier);
    const result = nextResolve(needsExtension ? specifier + ".js" : specifier, context);
    return result.url.startsWith(source) ? {...result, format: "module"} : result;
  },
});

const [historyPath, holdoutStart, modelVersion, mode] = process.argv.slice(2);
if (historyPath === "--research" && holdoutStart && !modelVersion) {
  try {
    const {analyzeHoldout} = await import("../src/services/recommendationResearchService.js");
    const input = JSON.parse(readFileSync(holdoutStart, "utf8"));
    process.stdout.write(JSON.stringify(analyzeHoldout(input), null, 2) + "\n");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
} else if (!historyPath || !holdoutStart || !modelVersion || (mode && !["--holdout-only", "--f07"].includes(mode))) {
  console.error("Usage: node scripts/replay-recommendations.mjs <history.json> <YYYY-MM-DD holdout> <model version> [--holdout-only|--f07]");
  console.error("Research: node scripts/replay-recommendations.mjs --research <candidate-replay.json>");
  process.exitCode = 1;
} else {
  try {
    const input = JSON.parse(readFileSync(historyPath, "utf8"));
    const {importSheetsFixtureGrid} = await import("../src/utils/sheetsFixtureImport.js");
    const history = Array.isArray(input) ? input : importSheetsFixtureGrid(input);
    const {replayRecommendationEngine} = await import("../src/services/recommendationBacktestService.js");
    const report = replayRecommendationEngine(history, {holdoutStart, modelVersion, holdoutOnly: Boolean(mode)});
    if (mode === "--f07") {
      const {buildF07Report} = await import("../src/services/recommendationValidationService.js");
      Object.assign(report, {validation: buildF07Report(history, report, {holdoutStart, modelVersion})});
      delete report.events;
      delete report.candidateEvents;
      delete report.diagnostics;
    }
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
