import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { code, step } from '../lib/totp.mjs';

test('totp: RFC 6238 vectors',()=>{
  const rfc='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890"
  assert.equal(code(rfc,step(59e3)),'287082');
  assert.equal(code(rfc,step(1111111109e3)),'081804');
});

test('admin panel needs a TOTP code on every new session',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-2fa-'));
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async()=>{},adminEmails:'boss@example.com'});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost',...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],body:await r.json()};};
  const boss=await call('/api/register',{method:'POST',data:{name:'Boss',password:'long-password-1',email:'boss@example.com',terms:true}});
  api.store.verifyEmail(api.store.userByEmail('boss@example.com').id);

  let r=await call('/api/admin',{cookie:boss.cookie});
  assert.deepEqual([r.status,r.body.twoFactor],[403,'setup'],'password + confirmed inbox are not enough');
  const {secret,uri}=(await call('/api/admin/2fa',{method:'POST',data:{action:'setup'},cookie:boss.cookie})).body;
  assert.match(uri,/^otpauth:\/\/totp\/.+secret=[A-Z2-7]+/);
  assert.equal((await call('/api/admin/2fa',{method:'POST',data:{code:'000000'},cookie:boss.cookie})).status,400);
  const first=code(secret);
  assert.equal((await call('/api/admin/2fa',{method:'POST',data:{code:first},cookie:boss.cookie})).status,200);
  assert.equal((await call('/api/admin',{cookie:boss.cookie})).status,200);
  assert.equal((await call('/api/admin/2fa',{method:'POST',data:{action:'setup'},cookie:boss.cookie})).status,409,'an enrolled secret cannot be replaced from the web');

  // A second login (stolen password) lands on the code prompt, and a used code cannot be replayed.
  const other=await call('/api/login',{method:'POST',data:{name:'Boss',password:'long-password-1'}});
  r=await call('/api/admin',{cookie:other.cookie});
  assert.deepEqual([r.status,r.body.twoFactor],[403,'code']);
  assert.equal((await call('/api/admin/2fa',{method:'POST',data:{code:first},cookie:other.cookie})).status,400,'replay refused');
  assert.equal((await call('/api/admin/users/x',{method:'POST',data:{action:'disable'},cookie:other.cookie})).status,403,'writes are locked too');
});
