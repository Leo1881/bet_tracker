import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import pg from "pg";

const source = new URL("../src/",import.meta.url).href;
registerHooks({
  resolve(specifier,context,nextResolve) {
    const needsExtension = specifier.startsWith(".") && context.parentURL?.startsWith(source) &&
      !/\.[a-z]+$/i.test(specifier);
    const result = nextResolve(needsExtension ? specifier + ".js" : specifier,context);
    return result.url.startsWith(source) ? {...result,format:"module"} : result;
  },
});

const [mode, reviewedPath, approvalFlag, backupPath, restorePreviewPath] = process.argv.slice(2);
let client;
try {
  if (mode !== "preview" && mode !== "apply") throw Error("Use preview or apply");
  if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL securely");
  let reviewed;
  if (mode === "apply") {
    if (!reviewedPath || approvalFlag !== "--verified-backup" || !backupPath || !restorePreviewPath) {
      throw Error("Apply requires a reviewed preview and --verified-backup <archive> <restored-preview.json>");
    }
    reviewed = JSON.parse(readFileSync(reviewedPath,"utf8"));
    if (reviewed.version !== "RS17" || reviewed.blockers?.length !== 0) throw Error("Reviewed preview has unresolved blockers");
    const restored = JSON.parse(readFileSync(restorePreviewPath,"utf8"));
    if (JSON.stringify(restored) !== JSON.stringify(reviewed)) {
      throw Error("The restored backup preview does not match the reviewed source preview");
    }
    const toc = execFileSync("pg_restore",["--list",backupPath],{encoding:"utf8"});
    if (!toc.split("\n").some(line => /TABLE DATA \S+ betslip_recommendations\s/.test(line))) {
      throw Error("Backup does not contain betslip recommendation table data");
    }
  }
  const {preview,reconcileAndMigrate} = await import("../backend/fixtureReconciliation.mjs");
  client = new pg.Client({connectionString:process.env.DATABASE_URL,options:"-c timezone=UTC -c datestyle=ISO,MDY"});
  await client.connect();
  client.execMigration = sql => client.query(sql);
  const result = mode === "preview" ? await preview(client) : await reconcileAndMigrate(client,reviewed);
  process.stdout.write(JSON.stringify(result,null,2)+"\n");
  if (result.blockers?.length) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (client) await client.end();
}
