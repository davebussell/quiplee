import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHmac } from "node:crypto";
import { now, pwTag, sign } from "../netlify/lib/qm.mjs";
import { researchAccess } from "../netlify/lib/research-access.mjs";
import { snapshot } from "../netlify/lib/snapshot.mjs";

// The Netlify edge entrypoint is a standalone ESM .js file in a Node 20
// package with no "type" field. Load that exact source as a module.
const source = await readFile(new URL("../netlify/edge-functions/member-gate.js", import.meta.url));
const { default: gate, config } = await import("data:text/javascript;base64," + source.toString("base64"));
const origin = "https://research.example.invalid";
const secret = "fixture-only-session-and-snapshot-key";
const ownerHash = "fixture-owner-password-hash";
const verified = { acct: { email: "fixture@example.invalid", email_ok: true } };
const snapshots = ["reads", "screen", "playset", "watch", "api"].map(s => "/data/" + s + ".json");

function fixture(t, { account = null, upstream, locked = 200 } = {}) {
  const previous = globalThis.Netlify;
  const env = { QM_SECRET: secret, QM_PASS_HASH: ownerHash };
  globalThis.Netlify = { env: { get: key => env[key] } };
  t.after(() => {
    if (previous === undefined) delete globalThis.Netlify;
    else globalThis.Netlify = previous;
  });
  const calls = [], released = [];
  function serve(req) {
    return gate(req, { next: async () => {
      released.push(new URL(req.url).pathname);
      return new Response("FULL", { headers: {
        "cache-control": "public, max-age=600", "netlify-cdn-cache-control": "public",
        etag: '"fixture"', "last-modified": "Mon, 01 Jan 2024 00:00:00 GMT"
      } });
    } });
  }
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const req = new Request(url, init);
    calls.push(req);
    const { pathname, origin: target } = new URL(req.url);
    assert.equal(target, origin);
    if (pathname === "/api/account/research-access") {
      if (upstream === "offline") throw Error("session store unavailable");
      if (upstream) return new Response(null, { status: upstream });
      return researchAccess(req, {}, async () => account);
    }
    if (pathname.startsWith("/locked/")) {
      return new Response(locked === 200 ? "PREVIEW" : "UPSTREAM ERROR", {status: locked});
    }
    if (snapshots.includes(pathname)) return serve(req);
    throw Error("Unexpected fixture request: " + pathname);
  });
  return {
    calls, released,
    get: (path, headers = {}) => serve(new Request(origin + path, { headers }))
  };
}

async function checkPrivate(response, status, body) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("netlify-cdn-cache-control"), "no-store");
  assert.equal(response.headers.get("vary")?.toLowerCase(), "cookie");
  assert.equal(response.headers.has("etag"), false);
  assert.equal(response.headers.has("last-modified"), false);
  const received = await response.text();
  if (body !== undefined) assert.equal(received, body);
  else assert.doesNotMatch(received, /FULL|UPSTREAM ERROR/);
}

test("anonymous visitors see the corresponding public preview at canonical URLs", async t => {
  const f = fixture(t);
  for (const path of ["/", "/index.html", "/stocks/example-co/index.html", "/picks/", "/articles/example/"]) {
    await checkPrivate(await f.get(path + "?source=fixture"), 200, "PREVIEW");
    const preview = f.calls.at(-1);
    assert.equal(preview.url, origin + "/locked" + path.replace(/index\.html$/, ""));
    assert.equal(preview.headers.get("cookie"), null);
    assert.equal(preview.redirect, "manual");
  }
  assert.deepEqual(f.released, []);
  // Dec 21, 2026: main pages and their data stay open; only member pages are routed through the gate.
  assert.ok(config.path.includes("/picks/*") && config.path.includes("/articles/*") && config.path.includes("/rules/*"));
  for (const open of ["/", "/stocks/*", "/markets/*", "/earnings/*", "/strategies/*", "/theory/*", "/watchlist/*", "/data/*"])
    assert.ok(!config.path.includes(open), open + " must stay open");
  assert.ok(config.excludedPath.includes("/articles/when-to-sell/"));
});

test("private data defaults to closed while the educational lookup remains public", async t => {
  const f = fixture(t);
  for (const path of [...snapshots, "/data/other.json"]) {
    await checkPrivate(await f.get(path), 401, "");
  }
  assert.deepEqual(f.released, []);
  assert.equal((await f.get("/data/glossary.json")).status, 200);
  assert.deepEqual(f.released, ["/data/glossary.json"]);
  assert.equal(f.calls.length, 0);
});

test("each free HTML or data request needs a current server validation of the pt session only", async t => {
  const f = fixture(t, {account: verified});
  const headers = {cookie: "other=ignored; pt=verified-fixture; more=ignored"};
  for (const path of ["/stocks/example-co/", "/data/screen.json"]) {
    await checkPrivate(await f.get(path, headers), 200, "FULL");
  }
  assert.deepEqual(f.released, ["/stocks/example-co/", "/data/screen.json"]);
  assert.equal(f.calls.length, 2);
  for (const req of f.calls) {
    assert.equal(req.url, origin + "/api/account/research-access");
    assert.equal(req.headers.get("cookie"), "pt=verified-fixture");
    assert.equal(req.cache, "no-store");
    assert.equal(req.redirect, "error");
  }
});

for (const [label, options, status] of [
  ["expired session", {}, 401],
  ["email not verified", {account:{acct:{email:"fixture@example.invalid",email_ok:false}}}, 403],
  ["unexpected successful page", {upstream:200}, 503],
  ["session service failure", {upstream:500}, 503],
  ["session network failure", {upstream:"offline"}, 503]
]) test(label + " cannot release live data or HTML", async t => {
  const f = fixture(t, options);
  const headers = {cookie: "pt=fixture"};
  await checkPrivate(await f.get("/data/watch.json", headers), status, "");
  await checkPrivate(await f.get("/", headers), 200, "PREVIEW");
  assert.deepEqual(f.released, []);
  assert.equal(f.calls.at(-1).headers.get("cookie"), null);
});

for (const status of [404, 500, 302]) test("a preview response of " + status + " cannot release the original page", async t => {
  const f = fixture(t, { locked: status });
  await checkPrivate(await f.get("/stocks/example/"), status === 404 ? 404 : 503);
  assert.deepEqual(f.released, []);
});

test("signed owner and current paid sessions keep access without requiring a free account", async t => {
  const f = fixture(t);
  for (const payload of [{k:"pw",h:pwTag(ownerHash)}, {k:"sub",id:"fixture-subscription"}]) {
    const cookie = "qm=" + sign({...payload,exp:now()+3600},secret);
    for (const path of ["/picks/", "/data/reads.json"]) {
      await checkPrivate(await f.get(path, {cookie}), 200, "FULL");
    }
  }
  assert.equal(f.calls.length, 0);
  assert.equal(f.released.length, 4);
});

test("stale owner and legacy account cookies cannot replace verification, paid renewal stays separate", async t => {
  const f = fixture(t);
  for (const payload of [{k:"pw",h:pwTag("previous-owner-hash")},{k:"acct",u:"fixture-account"}]) {
    const cookie = "qm=" + sign({...payload,exp:now()+3600},secret);
    await checkPrivate(await f.get("/data/screen.json", {cookie}), 401, "");
  }
  const cookie = "qm=" + sign({k:"sub",id:"fixture-subscription",exp:now()-300},secret);
  const res = await f.get("/picks/", {cookie});
  await checkPrivate(res, 302, "");
  assert.equal(res.headers.get("location"), "/api/member/refresh?next=%2Fpicks%2F");
  await checkPrivate(await f.get("/data/reads.json", {cookie}), 401, "");
  assert.deepEqual(f.released, []);
});

test("server job snapshots pass through the edge only with a fresh proof for that exact data file", async t => {
  const f = fixture(t);
  for (const path of snapshots) {
    const response = await snapshot(origin + path, {headers:{accept:"application/json"}});
    await checkPrivate(response, 200, "FULL");
    const req = f.calls.at(-1);
    assert.equal(req.redirect, "error");
    assert.equal(req.headers.get("cookie"), null);
    assert.equal(req.headers.get("accept"), "application/json");
    assert.ok(req.headers.has("x-btp-snapshot"));
  }
  const wrongPath = f.calls.at(-1).headers.get("x-btp-snapshot");
  await checkPrivate(await f.get("/data/reads.json", {"x-btp-snapshot":wrongPath}), 401, "");
  const ts = now()-120;
  const expired = createHmac("sha256", secret).update("snapshot-v1\n"+ts+"\n/data/reads.json").digest("base64url");
  await checkPrivate(await f.get("/data/reads.json", {"x-btp-snapshot":ts+"."+expired}), 401, "");
  assert.throws(() => snapshot(origin + "/picks/"), /Not a research snapshot/);
  assert.deepEqual(f.released, snapshots);
});
