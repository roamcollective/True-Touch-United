// Step 1 of the editor login: send the editor to GitHub to approve access.
// Needs two environment variables in Vercel: GITHUB_OAUTH_ID and GITHUB_OAUTH_SECRET
// (from a free GitHub OAuth App owned by True Touch United). See HANDOVER.md.
const crypto = require("node:crypto");

module.exports = (req, res) => {
  const id = process.env.GITHUB_OAUTH_ID;
  if (!id || !process.env.GITHUB_OAUTH_SECRET) {
    res.status(503).setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Editor login is not switched on yet. The site owner needs to finish the GitHub login setup (see HANDOVER.md).");
    return;
  }
  const state = crypto.randomBytes(16).toString("hex");
  res.setHeader("Set-Cookie", "ttu_oauth_state=" + state + "; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=600");
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", id);
  url.searchParams.set("scope", "repo");
  url.searchParams.set("state", state);
  res.statusCode = 302;
  res.setHeader("Location", url.toString());
  res.end();
};
