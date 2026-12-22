// react-scripts rewrites the browser Origin to its proxy target on POST.
// Only the local dev backend should expect this origin.
const target = new URL(require("../package.json").proxy);
if (target.origin !== "http://127.0.0.1:3001") throw new Error("Expected local Bet Tracker proxy");
process.env.APP_ORIGIN = target.origin;
process.env.HOST = target.hostname;
process.env.PORT = target.port;
require("../server.js");
