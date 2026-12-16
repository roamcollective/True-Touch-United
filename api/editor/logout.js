// Ends the editor session and returns to the email sign-in screen.
const L = require("../_lib.js");
module.exports = (req, res) => {
  L.addCookie(res, L.cookie(L.SESSION_COOKIE, "", 0, "/"));
  L.addCookie(res, L.cookie(L.CHALLENGE_COOKIE, "", 0, "/api/editor"));
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end("<!doctype html><meta charset=utf-8><title>Signed out</title><p>Signed out.</p><script>try{localStorage.removeItem('sveltia-cms.user')}catch(e){}location.replace('/admin/');<\/script>");
};
