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

const [historyPath, holdoutStart, modelVersion] = process.argv.slice(2);
if (!historyPath || !holdoutStart || !modelVersion) {
  console.error("Usage: node scripts/replay-recommendations.mjs <history.json> <YYYY-MM-DD holdout> <model version>");
  process.exitCode = 1;
} else {
  try {
    const history = JSON.parse(readFileSync(historyPath, "utf8"));
    if (!Array.isArray(history)) throw new Error("History must be a JSON array of bet records");
    const {replayRecommendationEngine} = await import("../src/services/recommendationBacktestService.js");
    const report = replayRecommendationEngine(history, {holdoutStart, modelVersion});
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
