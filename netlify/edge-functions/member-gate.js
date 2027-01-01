// Member pages on the same canonical URLs. Signed-out readers get the locked version (most of the page).
// The legacy paid and owner cookies remain valid, but a free account always needs
// a current, server-verified session. Nothing in this path creates a subscription.
const enc = new TextEncoder();

function unb64u(s) {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

function b64u(bytes) {
  let s = "";
  for (const x of new Uint8Array(bytes)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function readCookie(req, name) {
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const j = part.indexOf("=");
    if (j > 0 && part.slice(0, j).trim() === name) return part.slice(j + 1).trim();
  }
  return null;
}

async function memberState(req) {
  const secret = Netlify.env.get("QM_SECRET");
  const token = readCookie(req, "qm");
  if (!secret || !token || token.length > 2000 || !token.startsWith("v1.")) return "none";
  const i = token.lastIndexOf(".");
  const body = token.slice(0, i);
  let payload;
  try {
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("HMAC", key, unb64u(token.slice(i + 1)), enc.encode(body)))) return "none";
    payload = JSON.parse(new TextDecoder().decode(unb64u(body.slice(3))));
  } catch (e) {
    return "none";
  }
  const live = typeof payload.exp === "number" && payload.exp > Date.now() / 1000;
  if (payload.k === "pw") {
    const stored = Netlify.env.get("QM_PASS_HASH");
    if (!stored || !live) return "none";
    const tag = b64u(await crypto.subtle.digest("SHA-256", enc.encode(stored))).slice(0, 12);
    return payload.h === tag ? "member" : "none";
  }
  if (payload.k === "sub" && payload.id) return live ? "member" : "renew";
  return "none";
}

const PRIVATE = {"cache-control":"private, no-store", "netlify-cdn-cache-control":"no-store", vary:"Cookie"};
const OPEN = new Set(["build","practice","names","glossary","plays","lookup","chooser"]);
const OLD_HOSTS = new Set(["quiplee.com","www.quiplee.com"]);

async function internal(req, path) {
  const proof = req.headers.get("x-btp-snapshot");
  if (!proof || !/^\/data\/(reads|screen|playset|watch|api)\.json$/.test(path)) return false;
  const secret = Netlify.env.get("QM_SECRET");
  if (!secret || !/^\d{10}\.[\w-]{43}$/.test(proof)) return false;
  const [ts, mac] = proof.split(".");
  if (Math.abs(Number(ts) - Date.now()/1000) > 60) return false;
  const key = await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  return crypto.subtle.verify("HMAC",key,unb64u(mac),enc.encode("snapshot-v1\n"+ts+"\n"+path));
}

async function access(req, url) {
  const pt = readCookie(req, "pt");
  if (!pt || pt.length > 2000) return 401;
  try {
    const response = await fetch(new URL("/api/account/research-access", url), {
      headers: {cookie:"pt="+pt}, redirect:"error", cache:"no-store"
    });
    return response.status;
  } catch { return 503; }
}

function response(res) {
  const headers = new Headers(res.headers);
  for (const [k,v] of Object.entries(PRIVATE)) headers.set(k,v);
  headers.delete("etag");
  headers.delete("last-modified");
  return new Response(res.body, {status:res.status, headers});
}

export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  if (OLD_HOSTS.has(url.hostname)) return new Response(null,{status:301,headers:{location:"https://bethepuck.com"+path+url.search}});
  const data = path.startsWith("/data/");
  if (data && OPEN.has(path.match(/^\/data\/([a-z]+)\.json$/)?.[1])) return context.next();
  if (!data && !path.endsWith("/") && !/\.[a-z0-9]{1,5}$/i.test(path))
    return new Response(null, {status:301,headers:{location:path+"/"+url.search}});
  if (data && await internal(req, path)) return response(await context.next());
  const state = await memberState(req);
  const status = state === "member" ? 204 : await access(req,url);
  if (status === 204) return response(await context.next());
  if (data) return new Response(null,{status:status === 403 ? 403 : status === 401 ? 401 : 503, headers:PRIVATE});
  if (state === "renew") return new Response(null,{status:302,headers:{...PRIVATE,location:"/api/member/refresh?next="+encodeURIComponent(path)}});
  // Only canonical directory pages or explicit index files have public variants.
  // Neither an invalid session nor a missing preview may fall back to live HTML.
  const canonical = path.replace(/index\.html$/, "");
  if (!/^\/(?:[a-z0-9_.-]+\/)*$/.test(canonical)) return new Response("Not found",{status:404,headers:PRIVATE});
  let locked;
  try {
    locked = await fetch(new URL("/locked" + canonical, url), {headers:{accept:"text/html"},redirect:"manual"});
  } catch { return new Response("Research preview unavailable", {status:503,headers:PRIVATE}); }
  if (locked.status !== 200) {
    const pair = canonical.match(/^\/stocks\/([a-z0-9_.-]+)\/([a-z0-9-]+)\/$/);
    if (pair && locked.status === 404) return new Response(null,{status:301,headers:{...PRIVATE,location:"/stocks/"+pair[1]+"/?play="+pair[2]}});
    return new Response("Not found",{status:locked.status === 404 ? 404 : 503,headers:PRIVATE});
  }
  return new Response(locked.body, {headers:{"content-type":"text/html; charset=utf-8",...PRIVATE}});
};

export const config = {
  // Dec 21, 2026 (Dave): every main page stays open, with at most 30% of a page's valued content gated.
  // Gated: the top-picks tracker (its five current picks), Your rules (a tool) and the member reports,
  // whose locked versions keep about 70% of the page (tools/qstrat/members.py preview_part).
  path: ["/picks", "/picks/*", "/articles/*", "/rules", "/rules/*"],
  // the hub, the free pieces on risk and selling (tools/qstrat/riskpieces.py FREE), before-you-automate (automate.py FREE)
  // what-has-an-edge (edgepiece.py), the two sell-off pieces (selloff.py PATHS), the Dec 7 pieces (dec2026.py FREE)
  // and 2026-in-review (review2026.py FREE)
  excludedPath: ["/articles/", "/articles/index.html",
    "/articles/why-your-signal-changed", "/articles/why-your-signal-changed/", "/articles/why-your-signal-changed/index.html",
    "/articles/when-to-sell", "/articles/when-to-sell/", "/articles/when-to-sell/index.html",
    "/articles/one-stock-too-many", "/articles/one-stock-too-many/", "/articles/one-stock-too-many/index.html",
    "/articles/old-vs-new-signal", "/articles/old-vs-new-signal/", "/articles/old-vs-new-signal/index.html",
    "/articles/calls-graded", "/articles/calls-graded/", "/articles/calls-graded/index.html",
    "/articles/before-you-automate", "/articles/before-you-automate/", "/articles/before-you-automate/index.html",
    "/articles/what-has-an-edge", "/articles/what-has-an-edge/", "/articles/what-has-an-edge/index.html",
    "/articles/the-ai-sell-off", "/articles/the-ai-sell-off/", "/articles/the-ai-sell-off/index.html",
    "/articles/did-we-see-it-coming", "/articles/did-we-see-it-coming/", "/articles/did-we-see-it-coming/index.html",
    "/articles/correction-to-coin-flip", "/articles/correction-to-coin-flip/", "/articles/correction-to-coin-flip/index.html",
    "/articles/trading-the-holidays", "/articles/trading-the-holidays/", "/articles/trading-the-holidays/index.html",
    "/articles/choosing-stocks-when-ai-gets-cheaper", "/articles/choosing-stocks-when-ai-gets-cheaper/", "/articles/choosing-stocks-when-ai-gets-cheaper/index.html",
    "/articles/2026-in-review", "/articles/2026-in-review/", "/articles/2026-in-review/index.html",
    "/articles/the-23-hour-market", "/articles/the-23-hour-market/", "/articles/the-23-hour-market/index.html"],
};
