// Editor login step 2: check the 6-digit code and start a 7-day session.
const L = require("../_lib.js");

const WRONG = { ok: false, message: "That code didn't work. Check it, or ask for a new one." };
const GONE = { ok: false, message: "That code has expired or was already used. Please ask for a new code." };
const USED_COOKIE = "ttu_ed_used";

// Used-code fingerprints. Kept in memory on warm instances; a signed cookie also remembers them in the browser that used the code.
const usedInMemory = (global.__ttuUsedCodes = global.__ttuUsedCodes || new Map());
function memoryUsed(fp) {
  const now = Date.now();
  for (const [k, t] of usedInMemory) if (now - t > 24 * 3600 * 1000) usedInMemory.delete(k);
  return usedInMemory.has(fp);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return L.json(res, 405, { ok: false, message: "POST only" });
  if (!L.sameOrigin(req)) return L.json(res, 403, { ok: false, message: "Bad origin" });
  if (!L.secret()) return L.json(res, 503, { ok: false, message: "Editor login is not set up yet." });
  if (!L.hit("vip:" + L.clientIp(req), 20, 15 * 60 * 1000)) return L.json(res, 429, { ok: false, message: "Too many tries. Please wait 15 minutes and try again." });

  const body = await L.readJson(req);
  const email = L.normalizeEmail(body.email);
  const code = String(body.code || "").replace(/\s+/g, "");
  const cookies = L.parseCookies(req);
  const clear = () => L.addCookie(res, L.cookie(L.CHALLENGE_COOKIE, "", 0, "/api/editor"));
  const ch = L.unsign("challenge", cookies[L.CHALLENGE_COOKIE]);

  if (!ch) { clear(); return L.json(res, 401, GONE); }

  const fp = L.b64u(L.sha256(ch.nonce)).slice(0, 22);
  const used = L.unsign("used", cookies[USED_COOKIE]);
  const usedList = used && Array.isArray(used.list) ? used.list : [];
  if (usedList.includes(fp) || memoryUsed(fp)) { clear(); return L.json(res, 401, GONE); }

  const attempts = Number(ch.a || 0);
  if (attempts >= L.MAX_CODE_ATTEMPTS) { clear(); return L.json(res, 429, { ok: false, message: "Too many wrong codes. Please ask for a new code." }); }

  const fail = (status, msg) => {
    const next = attempts + 1;
    if (next >= L.MAX_CODE_ATTEMPTS) { clear(); return L.json(res, 429, { ok: false, message: "Too many wrong codes. Please ask for a new code." }); }
    // Re-sign the challenge with the attempt counted, keeping the original expiry.
    L.addCookie(res, L.cookie(L.CHALLENGE_COOKIE, L.sign("challenge", { ...ch, a: next }), Math.max(1, ch.exp - Math.floor(Date.now() / 1000)), "/api/editor"));
    return L.json(res, status, msg);
  };

  if (ch.email !== email || !/^\d{6}$/.test(code)) return fail(401, WRONG);
  const mac = L.b64u(L.hmac(L.keyFor("code"), [email, ch.nonce, code].join("|")));
  if (!L.safeEq(mac, ch.mac) || !L.isAllowed(email)) return fail(401, WRONG);

  usedInMemory.set(fp, Date.now());
  const now = Math.floor(Date.now() / 1000);
  clear();
  L.addCookie(res, L.cookie(USED_COOKIE, L.sign("used", { list: usedList.concat(fp).slice(-20), exp: now + 24 * 3600 }), 24 * 3600, "/api/editor"));
  L.addCookie(res, L.cookie(L.SESSION_COOKIE, L.sign("session", { email, tag: L.emailTag(email), iat: now, exp: now + L.SESSION_SECONDS }), L.SESSION_SECONDS, "/"));
  return L.json(res, 200, { ok: true });
};
