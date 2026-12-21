import { snapshot } from "../lib/snapshot.mjs";
/* account.mjs: one Be The Puck account for the account page (/me/), alerts and member tools.
 *
 *   GET  /api/account/me                       -> {signed_in, name, email, email_ok, follow, alerts, rules, member, ...}
 *   POST /api/account/signup  {email, password, name?}   -> signs in; emails a confirm link
 *   POST /api/account/login   {id (email or username), password}
 *   POST /api/account/logout
 *   POST /api/account/follow  {tickers} | {add} | {remove}       -> the stocks you follow (and get emails about); added names
 *                              Be The Puck doesn't cover yet are queued for tonight's run and kept as `asked` until covered
 *   POST /api/account/alerts  {on, level: "light"|"all"}  ("light" = signal flips only; the name predates Your signal)
 *   POST /api/account/plays   {plays?: {p: "all"|"top1"|"top3"|"half"|"custom", s: [play slugs]},
 *                              signal?: {w: {factor: weight}, buy, sell}} -> the plays that count and the reader's signal (assets/plays.js)
 *   POST /api/account/email   {email, password}                  -> add or change the address (re-confirm)
 *   POST /api/account/resend                                     -> send the confirm link again
 *   GET  /api/account/confirm?t=                                 -> confirms, back to /me/?confirmed=1
 *   POST /api/account/forgot  {id}                               -> emails a reset link (same reply either way)
 *   POST /api/account/reset   {t, password}                      -> new password from that link
 *   POST /api/account/password {old, password}
 *   POST /api/account/delete  {password}
 *   GET|POST /api/account/unsubscribe?t=                         -> stop the emails (POST = one-click from mail apps)
 *   POST /api/account/apikey  {action: "create"|"revoke"}        -> a member's key for the AI-tools API and MCP server
 *                              (netlify/lib/agentkeys.mjs): create returns the key once and replaces any old one;
 *                              only its hash is kept
 *
 * Each new account is emailed to the owner (QM_OWNER_EMAIL) with the running total; the owner's
 * numbers and every sign-up are at /owner/ (netlify/functions/owner.mjs).
 * Storage and cookies: netlify/lib/account.mjs. Emails go through Resend (RESEND_API_KEY);
 * without it, sign-up still works and the confirm link goes out on the first hourly run
 * after the key is set (alerts-nightly.mjs).
 */
import { env, now, hashId, readBody, siteUrl } from "../lib/qm.mjs";
import * as mail from "../lib/mail.mjs";
import { sendOne } from "../lib/freealerts.mjs";
import {
  store, lc, emailKey, emailTag, hashPassword, nameProblem, passwordProblem, signInCookies, signOutCookies, reply, redirectWith,
  session, updateAccount, overLimit, ipKey, crossSite, membership, readLink, NAME_RX, EMAIL_RX, MAX_FOLLOW, keepWas,
  FREE_UNTIL_LABEL, ptCookie, cleanRules, hasPaidCookie,
} from "../lib/account.mjs";
import { checkPassword } from "../lib/qm.mjs";
import { metric } from "../lib/research-metrics.mjs";
import { researchAccess } from "../lib/research-access.mjs";
import { requestCode, verifyCode } from "../lib/codegate.mjs";
import { confirmMsg, resetMsg, ownerMsg } from "../lib/accountmail.mjs";
import { enqueue, VALID, EXCLUDED } from "../lib/watchq.mjs";
import { createKey, revokeKey } from "../lib/agentkeys.mjs";

let READS = { at: 0, data: null, origin: "" };
const MAX_ASKED = 50;

async function reads(req) {
  const origin = new URL(req.url).origin;
  if (READS.data && READS.origin === origin && Date.now() - READS.at < 10 * 60 * 1000) return READS.data;
  const r = await snapshot(origin + "/data/reads.json", { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error("reads " + r.status);
  READS = { at: Date.now(), data: await r.json(), origin };
  return READS.data;
}

function cleanTickers(list, R) {
  const out = [];
  for (const x of Array.isArray(list) ? list : String(list || "").split(/[\s,]+/)) {
    const s = String(x || "").trim().toUpperCase();
    if (s && (!R || R.t[s]) && /^\^?[A-Z0-9.\-=]{1,15}$/.test(s) && !out.includes(s)) out.push(s);
  }
  return out.slice(0, MAX_FOLLOW);
}

/** What the account page needs (never the password hash). */
function view(acct) {
  return {
    signed_in: true, name: acct.name, created: acct.created, email: acct.email || null, email_ok: !!acct.email_ok,
    confirm_sent: acct.confirm_sent || null, follow: acct.follow || [], follow_was: acct.follow_was || null, asked: acct.asked || [], alerts: acct.alerts || { on: false, level: "all" },
    rules: acct.rules || null, plays: acct.plays || null, signal: acct.signal || null, member: membership(acct), free_until: FREE_UNTIL_LABEL, mail_on: mail.configured(),
    last_sent: acct.last_sent || null, apikey: acct.apikey ? { pre: acct.apikey.pre, at: acct.apikey.at } : null,
  };
}

/** A free username from an email address: dave.b@x.com -> dave_b, then dave_b2, dave_b3... */
async function nameFromEmail(s, email) {
  let stem = lc(email.split("@")[0]).replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 16);
  if (stem.length < 3) stem = (stem + "player").slice(0, 16);
  if (nameProblem(stem)) stem = "player";
  for (let i = 0; i < 12; i++) {
    const cand = i ? stem + (i < 6 ? i + 1 : Math.floor(Math.random() * 9000 + 1000)) : stem;
    if (!nameProblem(cand) && !(await s.get("u/" + lc(cand), { type: "json" }))) return cand;
  }
  return null;
}

async function sendConfirm(s, u, acct) {
  if (!mail.configured() || !acct.email) return false;
  const r = await sendOne(confirmMsg(u, acct));
  if (r.sent) {
    await updateAccount(s, u, (a) => ({ ...a, confirm_sent: new Date().toISOString() }));
    return true;
  }
  return false;
}

async function signup(req, context, s) {
  const b = await readBody(req);
  const email = String(b.email || "").trim();
  const pw = String(b.password || "");
  if (!EMAIL_RX.test(email) || email.length > 254) return reply({ error: "That email address doesn't look right." }, 400);
  let name = String(b.name || "").trim();
  if (name) { const bad = nameProblem(name); if (bad) return reply({ error: bad }, 400); }
  const pbad = passwordProblem(pw, name, email);
  if (pbad) return reply({ error: pbad }, 400);
  if (await overLimit(s, ipKey(req, context, "signup"), 6, 3600)) return reply({ error: "Too many new accounts from here. Try again in an hour." }, 429);
  if (await s.get(emailKey(email), { type: "json" })) return reply({ error: "That email already has an account. Sign in, or reset your password." }, 409);
  if (!name) { name = await nameFromEmail(s, email); if (!name) return reply({ error: "Pick a username." }, 400); }
  const u = lc(name);
  const t = new Date().toISOString();
  const acct = { name, pw: await hashPassword(pw), v: 1, created: t, email, email_ok: false, email_at: t, confirm_sent: null,
    follow: cleanTickers(b.follow, null).slice(0, 40), rules: null,
    // emails about followed stocks only with a ticked box (CASL: express consent, never pre-checked)
    alerts: { on: b.alerts === true || b.alerts === "on" || b.alerts === "true", level: "all" } };
  const w = await s.setJSON("u/" + u, acct, { onlyIfNew: true });
  if (w.modified === false) return reply({ error: "That username is taken. Try another." }, 409);
  const we = await s.setJSON(emailKey(email), { u }, { onlyIfNew: true });
  if (we.modified === false) { await s.delete("u/" + u).catch(() => {}); return reply({ error: "That email already has an account. Sign in, or reset your password." }, 409); }
  const sent = await sendConfirm(s, u, acct).catch(() => false);
  await metric(s, u, updateAccount, "registered");
  await tellOwner(s, acct).catch((e) => console.error("owner email", e));
  return reply({ ok: true, name, mail: sent }, 200, signInCookies(req, u, acct));
}

/** Email the owner about each new account, with the running total (once Resend is on). */
async function tellOwner(s, acct) {
  const to = env("QM_OWNER_EMAIL");
  if (!mail.configured() || !to) return;
  let total = 0;
  for await (const page of s.list({ prefix: "u/", paginate: true })) total += page.blobs.length;
  await sendOne(ownerMsg(acct, total, to));
}

async function findAccount(s, id) {
  id = String(id || "").trim();
  if (id.includes("@")) {
    const rec = EMAIL_RX.test(id) ? await s.get(emailKey(id), { type: "json" }) : null;
    if (!rec) return null;
    const acct = await s.get("u/" + rec.u, { type: "json" });
    return acct && lc(acct.email) === lc(id) ? { u: rec.u, acct } : null;
  }
  const u = lc(id);
  if (!NAME_RX.test(u)) return null;
  const acct = await s.get("u/" + u, { type: "json" });
  return acct ? { u, acct } : null;
}

async function login(req, context, s) {
  const b = await readBody(req);
  const id = String(b.id || b.name || b.email || "").trim();
  const ipk = ipKey(req, context, "plogin");
  const uk = "rl/" + hashId("pu:" + lc(id), env("QM_SECRET"));
  if ((await overLimit(s, ipk, 12, 900, false)) || (await overLimit(s, uk, 10, 900, false))) {
    return reply({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  }
  const found = await findAccount(s, id);
  const good = found ? await checkPassword(String(b.password || ""), found.acct.pw) : (await hashPassword("x"), false);
  if (!good) {
    await overLimit(s, ipk, 12, 900);
    await overLimit(s, uk, 10, 900);
    return reply({ error: "That email or username and password don't match." }, 401);
  }
  return reply({ ok: true, name: found.acct.name, email: !!found.acct.email }, 200, signInCookies(req, found.u, found.acct));
}

/** Names an account asked for that Be The Puck didn't cover ({s, at}): queued for tonight's run (watchq.mjs) and moved
 *  into the followed list once covered (promote). Requested names are private on the site: only their followers see them. */
function askedOf(want, R) {
  if (!R) return [];
  return want.filter((x) => !R.t[x] && VALID.test(x) && !EXCLUDED.has(x));
}
async function promote(req, s, sess) {
  const asked = sess.acct.asked || [];
  if (!asked.length) return sess.acct;
  let R = null;
  try { R = await reads(req); } catch (e) { return sess.acct; }
  if (!asked.some((x) => R.t[x.s])) return sess.acct;
  const out = await updateAccount(s, sess.u, (a) => {
    const ready = (a.asked || []).filter((x) => R.t[x.s]).map((x) => x.s);
    return { ...a, follow: cleanTickers((a.follow || []).concat(ready), R).slice(0, MAX_FOLLOW), asked: (a.asked || []).filter((x) => !R.t[x.s]) };
  });
  return out.acct || sess.acct;
}

async function follow(req, s, sess) {
  const b = await readBody(req);
  let R = null;
  try { R = await reads(req); } catch (e) { /* keep going without the check */ }
  const up = (x) => (Array.isArray(x) ? x : [x]).map((v) => String(v || "").trim().toUpperCase().replace(/^\$/, "")).filter(Boolean);
  const ask = b.add ? askedOf(up(b.add), R) : [];
  const out = await updateAccount(s, sess.u, (a) => {
    let list = a.follow || [];
    if (b.tickers !== undefined) list = cleanTickers(b.tickers, R);
    if (b.add) list = cleanTickers(list.concat(up(b.add)), R);
    const rm = b.remove ? new Set(up(b.remove)) : null;
    if (rm) list = list.filter((x) => !rm.has(x));
    list = list.slice(0, MAX_FOLLOW);
    const now = new Date().toISOString();
    let asked = (a.asked || []).filter((x) => !(rm && rm.has(x.s)) && !list.includes(x.s));
    for (const x of ask) if (!asked.some((y) => y.s === x)) asked.push({ s: x, at: now });
    asked = asked.slice(-MAX_ASKED);
    const next = { ...a, ...(b.tickers !== undefined ? keepWas(a, list) : {}), follow: list, asked };
    if (b.clear_was) delete next.follow_was;            // the reader dismissed the "put them back" note
    return next;
  });
  if (out.error) return reply({ error: out.error }, out.status || 400);
  if (sess.acct.email_ok && out.acct.follow.some(x => !(sess.acct.follow || []).includes(x))) {
    await metric(s, sess.u, updateAccount, "follow");
  }
  if (ask.length) { try { await enqueue(ask); } catch (e) { console.log("follow: queue unavailable", e.message); } }
  return reply({ ok: true, follow: out.acct.follow, asked: out.acct.asked || [] });
}

async function alerts(req, s, sess) {
  const b = await readBody(req);
  const out = await updateAccount(s, sess.u, (a) => ({
    ...a, alerts: { on: b.on !== undefined ? !!(b.on === true || b.on === "true" || b.on === "on") : (a.alerts || {}).on !== false,
      level: b.level === "light" ? "light" : b.level === "all" ? "all" : (a.alerts || {}).level || "all" },
  }));
  if (out.error) return reply({ error: out.error }, out.status || 400);
  return reply({ ok: true, alerts: out.acct.alerts });
}

async function rules(req, s, sess) {
  const b = await readBody(req);
  const out = await updateAccount(s, sess.u, (a) => ({ ...a, rules: cleanRules(b.rules) }));
  if (out.error) return reply({ error: out.error }, out.status || 400);
  return reply({ ok: true, rules: out.acct.rules });
}

/** The play filter's choice: a ready-made set, or a list of play slugs. */
function cleanPlays(c) {
  if (!c || typeof c !== "object") return null;
  const p = ["all", "top1", "top3", "half", "custom"].includes(c.p) ? c.p : "custom";
  const s = Array.isArray(c.s) ? [...new Set(c.s.filter((x) => typeof x === "string" && /^[a-z0-9-]{1,48}$/.test(x)))].slice(0, 300) : [];
  if (p === "custom" && !s.length) return { p: "all", s: [] };
  return { p, s: p === "custom" ? s : [] };
}

/** The reader's signal: factor weights (0-100) and their Buy and Sell lines. */
function cleanSignal(c) {
  if (!c || typeof c !== "object" || !c.w || typeof c.w !== "object") return null;
  const w = {};
  for (const [k, v] of Object.entries(c.w).slice(0, 40)) {
    const n = Math.round(Number(v));
    if (/^[a-z]{1,12}$/.test(k) && n > 0) w[k] = Math.min(100, n);
  }
  if (!Object.keys(w).length) return null;
  const buy = Math.min(95, Math.max(50, Math.round(Number(c.buy) || 60)));
  const sell = Math.min(buy - 5, Math.max(5, Math.round(Number(c.sell) || 40)));
  // which signal model the weights were saved under (plays.js), so a later change of the standard
  // weights moves readers who were simply on the old standard, and nobody else
  const mv = Math.min(99, Math.max(1, Math.round(Number(c.mv) || 1)));
  return { w, buy, sell, mv };
}

async function plays(req, s, sess) {
  const b = await readBody(req);
  const out = await updateAccount(s, sess.u, (a) => ({
    ...a,
    ...("plays" in b ? { plays: cleanPlays(b.plays) } : {}),
    ...("signal" in b ? { signal: cleanSignal(b.signal) } : {}),
  }));
  if (out.error) return reply({ error: out.error }, out.status || 400);
  return reply({ ok: true, plays: out.acct.plays || null, signal: out.acct.signal || null });
}

/** The AI-tools API key (agentkeys.mjs): members only; the key itself is in this reply and nowhere else. */
async function apikey(req, s, sess) {
  const b = await readBody(req);
  if (b.action === "revoke") {
    const out = await revokeKey(s, sess.u, updateAccount);
    if (out.error) return reply({ error: out.error }, out.status || 400);
    return reply({ ok: true, apikey: null });
  }
  if (b.action !== "create") return reply({ error: 'Send {"action": "create"} or {"action": "revoke"}.' }, 400);
  if (!membership(sess.acct).active) return reply({ error: "Confirm your email to request a personal API key.", member: false }, 403);
  // a confirmed email first, so free accounts can't be made in bulk for keys
  if (!sess.acct.email || !sess.acct.email_ok) return reply({ error: "Confirm your email first: API keys need a confirmed address.", confirm: true }, 403);
  if (await overLimit(s, "rl/" + hashId("apikey:" + sess.u, env("QM_SECRET")), 10, 86400)) return reply({ error: "That's ten new keys today. Try again tomorrow." }, 429);
  const out = await createKey(s, sess.u, updateAccount);
  if (out.error) return reply({ error: out.error }, out.status || 400);
  return reply({ ok: true, key: out.key, mcp_url: siteUrl() + "/mcp/k/" + out.key, apikey: out.apikey });
}

async function changeEmail(req, s, sess) {
  const b = await readBody(req);
  const email = String(b.email || "").trim();
  if (!EMAIL_RX.test(email) || email.length > 254) return reply({ error: "That email address doesn't look right." }, 400);
  if (!(await checkPassword(String(b.password || ""), sess.acct.pw))) return reply({ error: "Your password doesn't match." }, 401);
  if (sess.acct.email && lc(sess.acct.email) === lc(email)) return reply({ ok: true, email, email_ok: !!sess.acct.email_ok });
  const we = await s.setJSON(emailKey(email), { u: sess.u }, { onlyIfNew: true });
  if (we.modified === false) return reply({ error: "That email is already on another account." }, 409);
  const old = sess.acct.email;
  const out = await updateAccount(s, sess.u, (a) => ({ ...a, email, email_ok: false, email_at: new Date().toISOString(), confirm_sent: null }));
  if (out.error) { await s.delete(emailKey(email)).catch(() => {}); return reply({ error: out.error }, out.status || 400); }
  if (old) await s.delete(emailKey(old)).catch(() => {});
  const sent = await sendConfirm(s, sess.u, out.acct).catch(() => false);
  return reply({ ok: true, email, email_ok: false, mail: sent }, 200, hasPaidCookie(req) ? [] : ["qm=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]);
}

async function resend(req, context, s, sess) {
  if (!sess.acct.email) return reply({ error: "Add an email address first." }, 400);
  if (sess.acct.email_ok) return reply({ ok: true, already: true });
  if (!mail.configured()) return reply({ error: "Emails switch on shortly. Your confirm link will arrive as soon as they do." }, 503);
  if (await overLimit(s, "rl/" + hashId("resend:" + sess.u, env("QM_SECRET")), 3, 3600)) return reply({ error: "We've just sent one. Check your inbox and spam folder." }, 429);
  const sent = await sendConfirm(s, sess.u, sess.acct).catch(() => false);
  return sent ? reply({ ok: true }) : reply({ error: "That didn't send. Try again in a minute." }, 502);
}

async function confirm(url, s) {
  const p = readLink(url.searchParams.get("t"), "ec");
  if (!p) return redirectWith("/me/?confirm=expired");
  let firstConfirmation = false;
  const result = await updateAccount(s, p.u, (a) => {
    if (!a.email || emailTag(a.email) !== p.e) return { error: "changed" };
    firstConfirmation = !a.email_ok;
    return { ...a, email_ok: true, email_confirmed: a.email_confirmed || new Date().toISOString() };
  });
  if (firstConfirmation && !result.error) await metric(s, p.u, updateAccount, "verified");
  return redirectWith(!result.error ? "/me/?confirmed=1" : "/me/?confirm=expired");
}

async function forgot(req, context, s) {
  const b = await readBody(req);
  const done = reply({ ok: true, mail: mail.configured() });
  if (await overLimit(s, ipKey(req, context, "forgot"), 6, 3600)) return done;
  const found = await findAccount(s, b.id);
  if (!found || !found.acct.email || !mail.configured()) return done;
  if (await overLimit(s, "rl/" + hashId("forgot:" + found.u, env("QM_SECRET")), 3, 3600)) return done;
  await sendOne(resetMsg(found.u, found.acct)).catch(() => {});
  return done;
}

async function resetPassword(req, s) {
  const b = await readBody(req);
  const p = readLink(b.t, "pr");
  if (!p) return reply({ error: "That reset link has expired. Ask for a new one." }, 400);
  const pw = String(b.password || "");
  let acctOut = null, err = null;
  const out = await updateAccount(s, p.u, async (a) => {
    if ((a.v || 1) !== p.v) { err = "That reset link was already used. Ask for a new one."; return { error: err }; }
    const bad = passwordProblem(pw, a.name, a.email);
    if (bad) { err = bad; return { error: bad }; }
    // a reset link proves the inbox, so the address counts as confirmed too
    acctOut = { ...a, pw: await hashPassword(pw), v: (a.v || 1) + 1, email_ok: true };
    return acctOut;
  });
  if (out.error) return reply({ error: err || out.error }, 400);
  return reply({ ok: true, name: out.acct.name }, 200, signInCookies(req, p.u, out.acct));
}

async function changePassword(req, s, sess) {
  const b = await readBody(req);
  if (!(await checkPassword(String(b.old || ""), sess.acct.pw))) return reply({ error: "Your current password doesn't match." }, 401);
  const pw = String(b.password || "");
  const bad = passwordProblem(pw, sess.acct.name, sess.acct.email);
  if (bad) return reply({ error: bad }, 400);
  const hash = await hashPassword(pw);
  const out = await updateAccount(s, sess.u, (a) => ({ ...a, pw: hash, v: (a.v || 1) + 1 }));
  if (out.error) return reply({ error: out.error }, out.status || 400);
  return reply({ ok: true }, 200, [ptCookie(sess.u, out.acct.v)]);
}

async function remove(req, s, sess) {
  const b = await readBody(req);
  if (!(await checkPassword(String(b.password || ""), sess.acct.pw))) return reply({ error: "That password doesn't match." }, 401);
  await Promise.all(["u/", "p/", "h/", "as/"].map((k) => s.delete(k + sess.u).catch(() => {})));
  if (sess.acct.email) await s.delete(emailKey(sess.acct.email)).catch(() => {});
  if (sess.acct.apikey && sess.acct.apikey.h) await s.delete("k/" + sess.acct.apikey.h).catch(() => {});
  return reply({ ok: true }, 200, signOutCookies(req));
}

async function unsubscribe(req, url, s) {
  let t = url.searchParams.get("t");
  // a plain link (which mail scanners open on their own) only shows the page with the button
  if (req.method !== "POST") return redirectWith("/me/?stop=" + encodeURIComponent(t || "") + "#alerts");
  if (!t) t = (await readBody(req)).t;
  const p = readLink(t, "au");
  if (p) await updateAccount(s, p.u, (a) => ({ ...a, alerts: { ...(a.alerts || {}), on: false } })).catch(() => {});
  if (!req.headers.get("origin")) return new Response("Unsubscribed", { status: 200 });
  return reply({ ok: !!p });
}

export default async (req, context) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/account\/?/, "").replace(/\/$/, "");
  if (!env("QM_SECRET")) return reply({ error: "Accounts aren't set up yet." }, 503);
  let s;
  try { s = store(); } catch (e) { return reply({ error: "Accounts are unavailable right now." }, 503); }
  try {
    if (route === "confirm" && req.method === "GET") return await confirm(url, s);
    if (route === "unsubscribe") return await unsubscribe(req, url, s);
    if (req.method === "GET") {
      if (route === "research-access") return await researchAccess(req, s, session);
      if (route === "me") {
        const sess = await session(req, s);
        if (!sess) return reply({ signed_in: false, free_until: FREE_UNTIL_LABEL });
        // a game account signed in before accounts existed gets its member cookie and display name here
        const cookies = req.headers.get("cookie") || "";
        const extra = /(?:^|;\s*)bp_name=/.test(cookies) && /(?:^|;\s*)qm=/.test(cookies) ? [] : signInCookies(req, sess.u, sess.acct).slice(1);
        return reply(view(await promote(req, s, sess)), 200, extra);
      }
      return reply({ error: "not found" }, 404);
    }
    if (req.method !== "POST") return reply({ error: "method" }, 405);
    if (crossSite(req)) return reply({ error: "Cross-site request refused." }, 403);
    if (route === "signup") return await signup(req, context, s);
    if (route === "code") return await requestCode(req, context, s, { nameFromEmail, metric, tellOwner });
    if (route === "code-verify") return await verifyCode(req, context, s, { metric, tellOwner });
    if (route === "login") return await login(req, context, s);
    if (route === "logout") return reply({ ok: true }, 200, signOutCookies(req));
    if (route === "forgot") return await forgot(req, context, s);
    if (route === "reset") return await resetPassword(req, s);
    const sess = await session(req, s);
    if (!sess) return reply({ error: "Sign in first.", signed_in: false }, 401);
    if (route === "research-view") {
      if (!sess.acct.email || sess.acct.email_ok !== true) return reply({ok:false}, 403);
      await metric(s, sess.u, updateAccount, "research");
      return reply({ok:true});
    }
    if (route === "follow") return await follow(req, s, sess);
    if (route === "alerts") return await alerts(req, s, sess);
    if (route === "rules") return await rules(req, s, sess);
    if (route === "plays") return await plays(req, s, sess);
    if (route === "email") return await changeEmail(req, s, sess);
    if (route === "resend") return await resend(req, context, s, sess);
    if (route === "password") return await changePassword(req, s, sess);
    if (route === "delete") return await remove(req, s, sess);
    if (route === "apikey") return await apikey(req, s, sess);
    return reply({ error: "not found" }, 404);
  } catch (e) {
    console.error("account", route, e);
    return reply({ error: "Something went wrong. Try again." }, 500);
  }
};

export const config = { path: "/api/account/*" };
