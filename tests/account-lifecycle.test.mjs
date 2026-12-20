// Exercise the actual account handler with isolated in-memory storage and a local mail outbox.
// No account, storage, mail or credentials on the deployed site are used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { cp, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

test('registration through confirmation, gated research, sign-out and changing email', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'btp-account-'));
  const outbox = [];
  const base = 'https://preview.example.invalid';
  t.after(async () => { await rm(dir,{recursive:true,force:true}); });
  await cp(new URL('../netlify/',import.meta.url),join(dir,'netlify'),{recursive:true});
  const lib=join(dir,'node_modules/@netlify/blobs');
  await mkdir(lib,{recursive:true});
  await writeFile(join(lib,'package.json'),JSON.stringify({type:'module',exports:'./index.js'}));
  await writeFile(join(lib,'index.js'), [
    'const db = new Map();',
    'export const getStore=()=>({',
    'get:async k=>structuredClone(db.get(k)),',
    'getWithMetadata:async k=>db.has(k)?{data:structuredClone(db.get(k)),etag:"test"}:null,',
    'setJSON:async(k,v,opt)=>{if(opt?.onlyIfNew && db.has(k))return {modified:false};db.set(k,structuredClone(v));return {modified:true}},',
    'async *list({prefix}){yield {blobs:[...db.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}},',
    'delete:async k=>db.delete(k)',
    '});'
  ].join('\n'));
  Object.assign(process.env,{QM_SECRET:randomBytes(32).toString('hex'),RESEND_API_KEY:'fixture-only',URL:base,QM_OWNER_EMAIL:''});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(String(url)!=='https://api.resend.com/emails/batch') throw Error('Unexpected network request');
    outbox.push(...JSON.parse(options.body));
    return Response.json({});
  });
  const {default:handler} = await import(pathToFileURL(join(dir,'netlify/functions/account.mjs')).href);
  const cookies=new Map();
  async function call(path,body) {
    const headers = new Headers({cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),origin:base});
    if(body) headers.set('content-type','application/json');
    const request=new Request(new URL(path,base+'/api/account/'),{headers,method:body?'POST':'GET',body:body&&JSON.stringify(body)});
    const response=await handler(request,{ip:'192.0.2.1'});
    for(const cookie of response.headers.getSetCookie()) {
      const [k,v]=cookie.split(';')[0].split('=');
      if(v)cookies.set(k,v);else cookies.delete(k);
    }
    return response;
  }
  const password=randomBytes(16).toString('hex');
  const email='visitor@example.invalid';
  assert.equal((await call('research-access')).status,401);
  assert.equal((await call('signup',{email,password})).status,200);
  assert.equal(outbox.length,1);
  assert.equal((await call('research-access')).status,403);
  const confirmation=outbox[0].text.match(/https:\/\/preview\.example\.invalid\/api\/account\/confirm\?t=[^\s]+/)[0];
  assert.equal((await call(confirmation)).headers.get('location'),'/me/?confirmed=1');
  assert.equal((await call('research-access')).status,204);
  const account=await (await call('me')).json();
  assert.equal(account.email_ok,true);
  assert.equal(account.alerts.on,false);
  assert.equal(account.free_until,null);
  assert.equal((await call('research-view',{})).status,200);
  const {default:owner,stats}=await import(pathToFileURL(join(dir,'netlify/functions/owner.mjs')).href);
  assert.equal((await owner(new Request(base+'/api/owner/stats'))).status,401);
  assert.equal((await stats()).research_days,undefined);
  const report=await stats({withEmail:true});
  assert.equal(report.research_days.length,7);
  for(const key of ['registered','verified','research']) assert.equal(report.research_days[0][key],1);
  assert.equal(report.research_days[0].research_return,0);
  assert.equal(report.research_days[0].follow,0);
  assert.equal((await call('logout',{})).status,200);
  assert.equal((await call('research-access')).status,401);
  assert.equal((await call('login',{id:email,password})).status,200);
  assert.equal((await call('research-access')).status,204);
  assert.equal((await call('email',{email:'changed@example.invalid',password})).status,200);
  assert.equal((await call('research-access')).status,403);
  assert.equal((await call(confirmation)).headers.get('location'),'/me/?confirm=expired');
  assert.equal((await call('research-access')).status,403);
});
