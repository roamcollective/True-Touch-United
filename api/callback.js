// Step 2 of the editor login: GitHub sends the editor back here with a one-time code.
// We swap it for an access token and hand it to the editor's open /admin/ window, nothing is stored.
module.exports = async (req, res) => {
  const send = (status, message, content) => {
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    const origin = "https://" + req.headers.host;
    const payload = "authorization:github:" + status + ":" + JSON.stringify(content);
    res.end("<!doctype html><meta charset=utf-8><title>Signing in…</title><p>" + message + "</p><script>(function(){" +
      "var ORIGIN=" + JSON.stringify(origin) + ",MSG=" + JSON.stringify(payload) + ";" +
      "window.addEventListener('message',function(e){if(e.origin!==ORIGIN)return;window.opener.postMessage(MSG,ORIGIN);window.close();});" +
      "if(window.opener)window.opener.postMessage('authorizing:github',ORIGIN);})();<\/script>");
  };
  try {
    const id = process.env.GITHUB_OAUTH_ID, secret = process.env.GITHUB_OAUTH_SECRET;
    if (!id || !secret) return send("error", "Editor login is not switched on yet.", { message: "OAuth not configured" });
    const url = new URL(req.url, "https://" + req.headers.host);
    const code = url.searchParams.get("code"), state = url.searchParams.get("state");
    const cookie = (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith("ttu_oauth_state="));
    if (!code || !state || !cookie || cookie.split("=")[1] !== state) return send("error", "Sign-in expired. Close this window and try again.", { message: "state mismatch" });
    const r = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ client_id: id, client_secret: secret, code }),
    });
    const j = await r.json();
    if (!j.access_token) return send("error", "GitHub did not approve the sign-in.", { message: j.error_description || j.error || "no token" });
    send("success", "Signed in. You can close this window.", { token: j.access_token, provider: "github" });
  } catch (e) {
    send("error", "Something went wrong signing in.", { message: String(e && e.message || e) });
  }
};
