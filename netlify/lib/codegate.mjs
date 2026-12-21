/* codegate.mjs: sign in with an emailed 6-digit code (Dave, Dec 21, 2026: "submit email and
 * provide verification number to view content"). One code request makes a free account when
 * the address has none; entering the code confirms the email and signs the reader in, so the
 * site counts what they read like any signed-in reader. No password, no payment, and no
 * marketing consent: alerts stay off until the reader ticks them on their account page.
 *
 *   POST /api/account/code         {email}        -> {ok:true} (the same answer whether or not the address had an account)
 *   POST /api/account/code-verify  {email, code}  -> {ok:true, name} + session cookies
 *
 * The code is stored only as a hash salted with QM_SECRET, lives 15 minutes and allows 5 tries.
 */
import { env, hashId, readBody } from "./qm.mjs";
import * as mail from "./mail.mjs";
import { lc, emailKey, hashPassword, overLimit, ipKey, reply, signInCookies, updateAccount, EMAIL_RX } from "./account.mjs";

const TTL = 15 * 60 * 1000, TRIES = 5;
const codeKey = (u) => "code/" + u;
const tag = (u, code) => hashId("code:" + u + ":" + code, env("QM_SECRET"));

function sixDigits() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, "0");
}

function codeMail(email, code) {
  const html = mail.shell("Your verification code",
    `<p>Enter this code on Be The Puck to keep reading:</p>` +
    `<p style="font:700 30px/1.2 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;letter-spacing:6px;margin:16px 0">${code}</p>` +
    `<p style="color:#6b7385;font-size:13px">It works for 15 minutes. Entering it creates your free Be The Puck account if you don't have one yet. ` +
    `If you didn't ask for it, ignore this email and nothing more will be sent.</p>`,
    null, "Your Be The Puck code: " + code);
  const text = `Your Be The Puck verification code: ${code}\n\nIt works for 15 minutes. Entering it creates your free Be The Puck account if you don't have one yet. If you didn't ask for it, ignore this email.`;
  return { to: email, subject: "Your Be The Puck code: " + code, html, text };
}

export async function requestCode(req, context, s, { nameFromEmail, metric, tellOwner }) {
  const b = await readBody(req);
  const email = String(b.email || "").trim();
  if (!EMAIL_RX.test(email) || email.length > 254) return reply({ error: "That email address doesn't look right." }, 400);
  if (!mail.configured()) return reply({ error: "Codes can't be sent right now. Try again later." }, 503);
  if (await overLimit(s, ipKey(req, context, "code"), 10, 3600)) return reply({ error: "Too many codes from here. Try again in an hour." }, 429);
  if (await overLimit(s, "rl/" + hashId("code:" + lc(email), env("QM_SECRET")), 4, 3600)) return reply({ error: "We've sent a few codes already. Check your inbox and spam folder, or try again in an hour." }, 429);
  let found = await s.get(emailKey(email), { type: "json" });
  let u = found && found.u;
  if (!u) {
    const name = await nameFromEmail(s, email);
    if (!name) return reply({ error: "Codes can't be sent right now. Try again later." }, 503);
    u = lc(name);
    const t = new Date().toISOString();
    const rnd = new Uint8Array(24); crypto.getRandomValues(rnd);
    const acct = { name, pw: await hashPassword(Array.from(rnd, (x) => x.toString(16).padStart(2, "0")).join("")), v: 1, created: t,
      email, email_ok: false, email_at: t, confirm_sent: null, via: "code", follow: [], rules: null, alerts: { on: false, level: "all" } };
    const w = await s.setJSON("u/" + u, acct, { onlyIfNew: true });
    if (w.modified === false) return reply({ error: "Codes can't be sent right now. Try again." }, 409);
    const we = await s.setJSON(emailKey(email), { u }, { onlyIfNew: true });
    if (we.modified === false) {
      await s.delete("u/" + u).catch(() => {});
      found = await s.get(emailKey(email), { type: "json" });
      u = found && found.u;
      if (!u) return reply({ error: "Codes can't be sent right now. Try again." }, 409);
    } else {
      await metric(s, u, updateAccount, "registered");   // the owner email waits for a verified address (verifyCode)
    }
  }
  const code = sixDigits();
  await s.setJSON(codeKey(u), { h: tag(u, code), exp: Date.now() + TTL, tries: 0 });
  const r = await mail.send(email, ...(() => { const m = codeMail(email, code); return [m.subject, m.html, m.text]; })());
  if (!r.ok) return reply({ error: "The code couldn't be sent. Try again in a minute." }, 502);
  return reply({ ok: true });
}

export async function verifyCode(req, context, s, { metric, tellOwner }) {
  const b = await readBody(req);
  const email = String(b.email || "").trim();
  const code = String(b.code || "").replace(/\D/g, "");
  if (!EMAIL_RX.test(email) || code.length !== 6) return reply({ error: "Enter the 6-digit code from the email." }, 400);
  if (await overLimit(s, ipKey(req, context, "codev"), 30, 3600)) return reply({ error: "Too many tries from here. Try again in an hour." }, 429);
  const found = await s.get(emailKey(email), { type: "json" });
  const u = found && found.u;
  const rec = u && await s.get(codeKey(u), { type: "json" });
  if (!rec || rec.exp < Date.now() || rec.tries >= TRIES) return reply({ error: "That code has expired. Ask for a new one." }, 400);
  if (rec.h !== tag(u, code)) {
    await s.setJSON(codeKey(u), { ...rec, tries: (rec.tries || 0) + 1 });
    return reply({ error: "That code isn't right. Check the email and try again." }, 400);
  }
  await s.delete(codeKey(u)).catch(() => {});
  let first = false;
  const out = await updateAccount(s, u, (a) => {
    if (!a.email || lc(a.email) !== lc(email)) return { error: "changed" };
    first = !a.email_ok;
    return { ...a, email_ok: true, email_confirmed: a.email_confirmed || new Date().toISOString() };
  });
  if (out.error) return reply({ error: "That code has expired. Ask for a new one." }, 400);
  if (first) {
    await metric(s, u, updateAccount, "verified");
    if (out.acct.via === "code" && tellOwner) await tellOwner(s, out.acct).catch((e) => console.error("owner email", e));
  }
  return reply({ ok: true, name: out.acct.name }, 200, signInCookies(req, u, out.acct));
}
