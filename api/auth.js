// The old GitHub sign-in is switched off. Editors now sign in with an email code at /admin/.
module.exports = (req, res) => {
  res.statusCode = 410;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end("GitHub sign-in is no longer used. Open /admin/ and sign in with your email.");
};
