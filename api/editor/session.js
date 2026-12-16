// Is the editor signed in? Also tells the editor which branch saves go to.
const L = require("../_lib.js");
module.exports = (req, res) => {
  const s = L.getSession(req);
  if (!s) return L.json(res, 401, { ok: false });
  return L.json(res, 200, { ok: true, email: s.email, branch: L.targetBranch() });
};
