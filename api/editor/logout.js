// Ends the editor session.
const L = require("../_lib.js");
module.exports = (req, res) => {
  L.addCookie(res, L.cookie(L.SESSION_COOKIE, "", 0, "/"));
  L.addCookie(res, L.cookie(L.CHALLENGE_COOKIE, "", 0, "/api/editor"));
  res.statusCode = 303;
  res.setHeader("Location", "/admin/");
  res.setHeader("Cache-Control", "no-store");
  res.end();
};
