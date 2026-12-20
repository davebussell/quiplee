import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {session, membership, signInCookies, signOutCookies, updateAccount} from "../netlify/lib/account.mjs";
import {researchAccess} from "../netlify/lib/research-access.mjs";
import {metric} from "../netlify/lib/research-metrics.mjs";
import {stock, search} from "../netlify/lib/agentdata.mjs";

function fixture() {
  const data = new Map();
  return {
    get: async key => data.get(key),
    getWithMetadata: async key => data.has(key) ? {data:data.get(key),etag:"fixture"} : null,
    setJSON: async (key, value) => { data.set(key, value); return {modified:true}; }
  };
}
test("only verified, current sessions get free research, including after the retired cutoff",async t=>{
  process.env.QM_SECRET = randomBytes(32).toString("hex");
  t.after(()=>{delete process.env.QM_SECRET});
  const store = fixture();
  const account = {name:"example",v:1,email:"reader@example.invalid",email_ok:false};
  const url = "https://example.invalid/api/account/research-access";
  const unsigned = new Request(url);
  const cookies = signInCookies(unsigned,"example",account);
  const req = new Request(url,{headers:{cookie:cookies[0].split(";")[0]}});
  const status = async () => (await researchAccess(req,store,session)).status;
  await store.setJSON("u/example", account);
  assert.equal(await status(),403);
  assert.equal(membership(account).active,false);
  account.email_ok = true;
  assert.equal(await status(),204);
  assert.equal(membership(account).kind,"free");
  assert.equal(membership(account).until,null);
  assert.equal(membership({...account,paid_through:"2099-01-01"}).kind,"paid");
  const loggedOut = new Request(url,{headers:{cookie:signOutCookies(req)[0].split(";")[0]}});
  assert.equal((await researchAccess(loggedOut,store,session)).status,401);
  account.email_ok = false;
  assert.equal(await status(),403);
  account.email_ok = true;
  account.v++;
  assert.equal(await status(),401);
});
test("the same user is counted once per day and across-day returns are separate", async ()=>{
  const store = fixture(), day = new Date().toISOString().slice(0,10);
  await store.setJSON("u/example",{activity_days:{research:"2024-01-01"}});
  for(const event of ["registered","registered","research","research","follow","follow"]) {
    await metric(store,"example",updateAccount,event);
  }
  for(const event of ["registered","research","research_return","follow"]) {
    assert.deepEqual(await store.get("metrics/"+day+"/"+event),{count:1});
  }
  assert.equal(await store.get("metrics/"+day+"/follow_return"),undefined);
});
test("stock and search samples return names only",()=>{
  const D = {R:{asof:"2026-12-18",t:{XYZ:{n:"Example Co",s:"XYZ",g:"Technology",u:"xyz",S:1,sc:72,k:48,of:100}}}};
  for (const response of [stock(D,"XYZ"), search(D,"XYZ")]) {
    assert.equal(response.status,200);
    const row = (response.body.results || [response.body])[0];
    assert.equal(row.ticker,"XYZ");
    for(const key of ["score","signal","plays_in","read","factors"]) assert.equal(row[key],undefined);
  }
});
