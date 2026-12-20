import { test } from "node:test";
import assert from "node:assert/strict";
import { researchAccess } from "../netlify/lib/research-access.mjs";

const request = new Request("https://example.invalid/api/account/research-access");
for (const [name, account, expected] of [
 ["signed out", null, 401],
 ["no email", {acct:{email_ok:true}}, 403],
 ["unverified email", {acct:{email:"fixture@example.invalid",email_ok:false}}, 403],
 ["nonboolean flags", {acct:{email:"fixture@example.invalid",email_ok:"true"}}, 403],
 ["verified email", {acct:{email:"fixture@example.invalid",email_ok:true}}, 204]
]) test(name, async () => {
 const response=await researchAccess(request, {}, async () => account);
 assert.equal(response.status,expected);
 assert.equal(await response.text(),"");
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 assert.equal(response.headers.get("vary"),"cookie");
});
test("failure to validate does not authorize",async ()=>{
 await assert.rejects(researchAccess(request, {}, async()=>{throw Error("unavailable")}));
});
