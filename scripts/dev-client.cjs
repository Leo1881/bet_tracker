// CRA leaves lanUrlForConfig undefined for loopback hosts. With an API
// proxy webpack requires a valid allowedHosts entry even on localhost.
process.env.HOST = "localhost";
process.env.PORT = "3000";
const {createRequire} = require("node:module");
const fromStart = createRequire(require.resolve("react-scripts/scripts/start"));
const utils = fromStart("react-dev-utils/WebpackDevServerUtils");
const prepareUrls = utils.prepareUrls;
utils.prepareUrls = (...args) => ({
  ...prepareUrls(...args),
  lanUrlForConfig: "localhost",
});
require("react-scripts/scripts/start");
