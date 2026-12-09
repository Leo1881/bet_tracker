const {createHash, timingSafeEqual} = require("node:crypto");

const digest = value => createHash("sha256").update(value).digest();
const isLoopback = hostname => ["localhost", "127.0.0.1", "[::1]"].includes(hostname);

function ownerAccess(env = process.env) {
  const {APP_AUTH_USER: user, APP_AUTH_PASSWORD: password, APP_ORIGIN: origin} = env;
  let publicOrigin;
  try { publicOrigin = new URL(origin); } catch { /* configuration is checked below */ }
  const localHttp = publicOrigin?.protocol === "http:" && isLoopback(publicOrigin.hostname) &&
    isLoopback(env.HOST || "127.0.0.1");
  if (!user || user.includes(":") || !password || password.length < 24 ||
    !publicOrigin || publicOrigin.origin !== origin ||
    !(publicOrigin.protocol === "https:" || localHttp)) {
    throw new Error("Set APP_ORIGIN, APP_AUTH_USER and a strong APP_AUTH_PASSWORD before starting the private app.");
  }

  const expected = digest(`${user}:${password}`);
  return (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    res.set("Referrer-Policy", "no-referrer");
    res.vary("Authorization");

    const header = req.get("authorization") || "";
    const token = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header)?.[1];
    if (!token || !timingSafeEqual(digest(Buffer.from(token, "base64")), expected)) {
      res.set("WWW-Authenticate", 'Basic realm="Bet Tracker", charset="UTF-8"');
      return res.status(401).json({error: "Sign in to access Bet Tracker."});
    }

    // Browsers may send cached Basic credentials automatically. Reject cross-origin
    // state changes, including requests from a sibling origin on the same site.
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const requestOrigin = req.get("origin");
      const fetchSite = req.get("sec-fetch-site");
      if ((requestOrigin && requestOrigin !== origin) || (fetchSite && fetchSite !== "same-origin")) {
        return res.status(403).json({error: "Cross-origin requests are not allowed."});
      }
    }
    return next();
  };
}

module.exports = {ownerAccess};
