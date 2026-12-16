// Shared helpers for the email-code editor login and the GitHub proxy.
// No dependencies. Everything secret stays in Vercel environment variables.
const crypto = require("node:crypto");

const SESSION_COOKIE = "ttu_ed_session";
const CHALLENGE_COOKIE = "ttu_ed_challenge";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const CODE_SECONDS = 10 * 60;
const MAX_CODE_ATTEMPTS = 5;

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const sha256 = (s) => crypto.createHash("sha256").update(s).digest();
const hmac = (key, s) => crypto.createHmac("sha256", key).update(s).digest();
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

function secret() {
  const s = process.env.EDITOR_SESSION_SECRET || "";
  return s.length >= 32 ? s : null;
}
// Separate keys per purpose, derived from the one secret.
const keyFor = (purpose) => hmac(secret(), "ttu-editor:" + purpose);

function sign(purpose, payload) {
  const body = b64u(JSON.stringify(payload));
  return body + "." + b64u(hmac(keyFor(purpose), body));
}
function unsign(purpose, token) {
  if (!secret() || typeof token !== "string") return null;
  const i = token.lastIndexOf(".");
  if (i < 1) return null;
  const body = token.slice(0, i), sig = token.slice(i + 1);
  if (!safeEq(sig, b64u(hmac(keyFor(purpose), body)))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (p.exp && Date.now() / 1000 > p.exp) return null;
    return p;
  } catch { return null; }
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1));
  }
  return out;
}
function cookie(name, value, maxAge, path = "/") {
  return name + "=" + encodeURIComponent(value) + "; Path=" + path + "; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Lax";
}
function addCookie(res, c) {
  const prev = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", prev ? [].concat(prev, c) : [c]);
}

const normalizeEmail = (e) => String(e || "").trim().toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
function allowlist() {
  return String(process.env.EDITOR_EMAILS || "").split(/[,;\s]+/).map(normalizeEmail).filter(Boolean);
}
const isAllowed = (email) => allowlist().includes(email);
// Short fingerprint of the allowlist entry, so removing an email ends its sessions.
const emailTag = (email) => b64u(hmac(keyFor("email-tag"), email)).slice(0, 16);

function clientIp(req) {
  const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown";
}

// Best-effort rate limiting in function memory (per warm instance).
const buckets = new Map();
function hit(key, limit, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n++;
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now > v.reset) buckets.delete(k);
  return b.n <= limit;
}

async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { return {}; }
}
async function readRaw(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body);
  if (req.body && typeof req.body === "object") return Buffer.from(JSON.stringify(req.body));
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}

// Same-origin check for state-changing requests (defence in depth next to SameSite=Lax).
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}

function getSession(req) {
  const p = unsign("session", parseCookies(req)[SESSION_COOKIE]);
  if (!p || !p.email) return null;
  if (!isAllowed(p.email) || p.tag !== emailTag(p.email)) return null;
  return p;
}

// Which branch editors save to. Production saves to main (publishes live).
// Previews save to their own branch, and never to main.
function targetBranch() {
  if (process.env.CMS_GIT_BRANCH) return process.env.CMS_GIT_BRANCH;
  if (process.env.VERCEL_ENV === "production") return "main";
  const ref = process.env.VERCEL_GIT_COMMIT_REF;
  return ref && ref !== "main" ? ref : null;
}
const targetRepo = () => process.env.CMS_GIT_REPO || "roamcollective/True-Touch-United";

module.exports = {
  SESSION_COOKIE, CHALLENGE_COOKIE, SESSION_SECONDS, CODE_SECONDS, MAX_CODE_ATTEMPTS,
  crypto, b64u, sha256, hmac, safeEq, secret, keyFor, sign, unsign, parseCookies, cookie, addCookie,
  normalizeEmail, validEmail, allowlist, isAllowed, emailTag, clientIp, hit, readJson, readRaw, json,
  sameOrigin, getSession, targetBranch, targetRepo,
};
