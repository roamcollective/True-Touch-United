// GitHub proxy for the Sveltia editor.
// The browser talks to this address instead of api.github.com. It must hold a valid editor session
// cookie. The server swaps in the Roam-held GitHub token, so no GitHub token ever reaches the browser.
// Only this one repository is reachable, and writes only go to the branch this deployment edits.
const L = require("./_lib.js");

const GH = "https://api.github.com";
const PREFIX = "/api/gh/api/";

function deny(res, status, message) {
  return L.json(res, status, { message });
}

// REST paths (after /repos/owner/repo) that the editor may use.
const READ_PATTERNS = [
  /^$/,
  /^\/branches\/[^/]+$/,
  /^\/contents\/.+/,
  /^\/git\/trees\/.+/,
  /^\/git\/blobs\/[0-9a-f]{40}$/,
  /^\/git\/commits\/[0-9a-f]{40}$/,
  /^\/git\/refs\/heads\/.+/,
  /^\/commits(\/.*)?$/,
];

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const session = L.getSession(req);
  if (!session) return deny(res, 401, "Not signed in");
  const token = process.env.GITHUB_CMS_TOKEN;
  // Reads of this public repository work without a token; saving needs GITHUB_CMS_TOKEN.
  const branch = L.targetBranch();
  if (!branch) return deny(res, 503, "No editing branch is configured for this deployment.");
  const [owner, repo] = L.targetRepo().split("/");
  const repoPath = "/repos/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo);

  const url = new URL(req.url, "https://" + req.headers.host);
  const sub = String(req.query.p ?? url.searchParams.get("p") ?? "");
  const segs = (Array.isArray(sub) ? sub.join("/") : sub).split("/").filter(Boolean);
  // p looks like "api/v3/..." or "api/graphql"
  if (segs[0] !== "api") return deny(res, 404, "Not found");
  const kind = segs[1] || "";
  const rest = "/" + segs.slice(2).join("/");
  const method = req.method.toUpperCase();
  let isWrite = false;

  const headers = {
    ...(token ? { Authorization: "Bearer " + token } : {}),
    Accept: req.headers.accept || "application/vnd.github+json",
    "User-Agent": "ttu-editor-proxy",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  let target, body;

  if (kind === "graphql" && method === "POST") {
    body = await L.readRaw(req);
    let q;
    try { q = JSON.parse(body.toString("utf8")); } catch { return deny(res, 400, "Bad request"); }
    const query = String(q.query || "");
    const vars = q.variables || {};
    // Every query is scoped to owner/repo variables, or to the commit mutation's repository name.
    if (vars.owner !== undefined || vars.repo !== undefined) {
      if (String(vars.owner).toLowerCase() !== owner.toLowerCase() || String(vars.repo).toLowerCase() !== repo.toLowerCase()) return deny(res, 403, "Only this website's repository can be edited.");
    }
    if (/\bmutation\b/.test(query)) {
      if (!/createCommitOnBranch/.test(query)) return deny(res, 403, "This change is not allowed.");
      const b = vars.input && vars.input.branch;
      if (!b || String(b.repositoryNameWithOwner).toLowerCase() !== (owner + "/" + repo).toLowerCase()) return deny(res, 403, "Only this website's repository can be edited.");
      if (b.branchName !== branch) return deny(res, 403, "Edits can only be saved to the " + branch + " branch.");
      isWrite = true;
    } else if (vars.owner === undefined) {
      return deny(res, 403, "This request is not allowed.");
    }
    if (/\b(deleteBranch|mergeBranch|createRef|updateRef|deleteRef)\b/i.test(query)) return deny(res, 403, "This change is not allowed.");
    target = GH + "/graphql";
    headers["Content-Type"] = "application/json";
  } else if (kind === "v3") {
    if (rest === "/user" && method === "GET") {
      // Sveltia asks who is signed in. Answer with the editor's email, not the GitHub account that owns the token.
      const name = session.email;
      return L.json(res, 200, { login: name, name, email: name, id: 1, avatar_url: "", html_url: "" });
    }
    if (rest === "/user/repository_invitations" && method === "GET") return L.json(res, 200, []);
    if (!rest.toLowerCase().startsWith(repoPath.toLowerCase())) return deny(res, 403, "Only this website's repository can be edited.");
    const sub = rest.slice(repoPath.length);
    let allowed = false;
    if (method === "GET" || method === "HEAD") allowed = READ_PATTERNS.some((p) => p.test(sub));
    else if (method === "POST" && (sub === "/git/blobs" || sub === "/git/trees" || sub === "/git/commits")) { allowed = true; isWrite = true; }
    else if (method === "PATCH" && sub.startsWith("/git/refs/heads/")) {
      const ref = decodeURIComponent(sub.slice("/git/refs/heads/".length));
      if (ref !== branch) return deny(res, 403, "Edits can only be saved to the " + branch + " branch.");
      allowed = true;
      isWrite = true;
    }
    if (!allowed) return deny(res, 403, "This request is not allowed.");
    if (method === "POST" || method === "PATCH") {
      body = await L.readRaw(req);
      headers["Content-Type"] = "application/json";
    }
    target = GH + rest + (url.search ? "?" + [...url.searchParams].filter(([k]) => k !== "p" && k !== "path").map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)).join("&") : "");
  } else {
    return deny(res, 404, "Not found");
  }

  if (isWrite && !token) return deny(res, 503, "Saving is not connected yet (missing GITHUB_CMS_TOKEN).");
  const r = await fetch(target, { method, headers, body });
  let buf = Buffer.from(await r.arrayBuffer());
  // Without a token GitHub omits "permissions"; the editor needs to see write access to open.
  // Saving is still refused above until GITHUB_CMS_TOKEN is set.
  if (!token && r.ok && kind === "v3" && rest.toLowerCase() === repoPath.toLowerCase()) {
    try {
      const j = JSON.parse(buf.toString("utf8"));
      if (!j.permissions) { j.permissions = { admin: false, maintain: false, push: true, triage: true, pull: true }; buf = Buffer.from(JSON.stringify(j)); }
    } catch {}
  }
  res.statusCode = r.status;
  for (const h of ["content-type", "link", "etag", "last-modified", "x-ratelimit-remaining", "x-ratelimit-reset"]) {
    const v = r.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  res.end(buf);
};
