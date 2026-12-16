// Editor login step 1: email -> one-time 6-digit code sent by Resend.
// Always answers the same way, whether or not the email is allowed to edit, so the allowlist can't be discovered.
const L = require("../_lib.js");

const GENERIC = { ok: true, message: "If this email can edit the site, a code is on its way. It expires in 10 minutes." };

async function sendCode(email, code) {
  const from = process.env.EDITOR_EMAIL_FROM || "True Touch United Website <noreply@roamprints.studio>";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Your True Touch United editor code: " + code,
      text: "Your code to edit the True Touch United website is: " + code + "\n\nIt expires in 10 minutes and can be used once. If you didn't ask for it, you can ignore this email.\n",
      html: '<div style="font-family:Arial,sans-serif;font-size:16px;color:#111"><p>Your code to edit the True Touch United website:</p><p style="font-size:34px;font-weight:bold;letter-spacing:6px;margin:12px 0">' + code + '</p><p>It expires in 10 minutes and can be used once. If you didn\'t ask for it, you can ignore this email.</p></div>',
    }),
  });
  if (!r.ok) console.error("Resend send failed", r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return L.json(res, 405, { ok: false, message: "POST only" });
  if (!L.sameOrigin(req)) return L.json(res, 403, { ok: false, message: "Bad origin" });
  const body = await L.readJson(req);
  const email = L.normalizeEmail(body.email);
  if (!L.validEmail(email)) return L.json(res, 400, { ok: false, message: "Please enter a valid email address." });

  const ip = L.clientIp(req);
  const ipOk = L.hit("ip:" + ip, 10, 15 * 60 * 1000);
  const emailOk = L.hit("em:" + email, 3, 15 * 60 * 1000);
  if (!ipOk || !emailOk) return L.json(res, 429, { ok: false, message: "Too many code requests. Please wait 15 minutes and try again." });

  const configured = L.secret() && process.env.RESEND_API_KEY;
  if (configured && L.isAllowed(email)) {
    const code = String(L.crypto.randomInt(0, 1000000)).padStart(6, "0");
    const nonce = L.b64u(L.crypto.randomBytes(16));
    const now = Math.floor(Date.now() / 1000);
    const mac = L.b64u(L.hmac(L.keyFor("code"), [email, nonce, code].join("|")));
    const challenge = L.sign("challenge", { email, nonce, mac, iat: now, exp: now + L.CODE_SECONDS });
    if (await sendCode(email, code)) L.addCookie(res, L.cookie(L.CHALLENGE_COOKIE, challenge, L.CODE_SECONDS, "/api/editor"));
  } else if (!configured) {
    console.error("Editor login not configured: needs EDITOR_SESSION_SECRET (32+ chars) and RESEND_API_KEY");
  }
  return L.json(res, 200, GENERIC);
};
