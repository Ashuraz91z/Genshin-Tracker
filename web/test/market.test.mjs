import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { unlock } from './admin-unlock.mjs';

test('market: staff-only with 2FA, tracked links count clicks and sign-ups',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-market-'));
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async()=>{},adminEmails:'boss@example.com',marketingEmails:'market@example.com'});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie,headers={}}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,redirect:'manual',headers:{host:'localhost',origin:'http://localhost',...headers,...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],location:r.headers.get('location'),body:r.status===302?null:await r.json()};};
  const register=(name,email,cookie)=>call('/api/register',{method:'POST',cookie,data:{name,password:'long-password-1',email,terms:true}});
  const market=await register('Market','market@example.com'),player=await register('Joueuse','joueuse@example.com');
  for(const email of ['market@example.com','joueuse@example.com'])api.store.verifyEmail(api.store.userByEmail(email).id);

  assert.equal((await call('/api/market',{cookie:player.cookie})).status,403,'players are refused');
  assert.equal((await call('/api/market',{cookie:market.cookie})).body.twoFactor,'setup','marketing needs 2FA too');
  await unlock(call,market.cookie,'/api/market');
  assert.equal((await call('/api/market',{cookie:market.cookie})).status,200);
  assert.equal((await call('/api/admin',{cookie:market.cookie})).status,403,'marketing does not open the admin panel');

  const add=data=>call('/api/market/links',{method:'POST',data,cookie:market.cookie});
  assert.equal((await add({slug:'yt-bio',network:'youtube',target:'/',label:'Bio YouTube'})).status,200);
  assert.equal((await add({slug:'yt-bio',network:'youtube',target:'/'})).status,409);
  assert.equal((await add({slug:'evil',network:'x',target:'//evil.test'})).status,400,'no open redirect');
  assert.equal((await add({slug:'evil',network:'x',target:'https://evil.test'})).status,400);
  assert.equal((await add({slug:'Bad Slug',network:'x',target:'/'})).status,400);

  const human={'x-forwarded-for':'1.2.3.4','user-agent':'Mozilla/5.0 Firefox/130'};
  const go=await call('/go/yt-bio',{headers:human});
  assert.equal(go.status,302);
  assert.equal(go.location,'http://localhost/?utm_source=youtube&utm_medium=social&utm_campaign=yt-bio');
  assert.equal(go.cookie,'gt_ref=yt-bio');
  await call('/go/yt-bio',{headers:human});
  await call('/go/yt-bio',{headers:{'x-forwarded-for':'9.9.9.9','user-agent':'Twitterbot/1.0'}});
  assert.equal((await call('/go/nope')).location,'http://localhost/','unknown links land on the home page');

  await register('Nouvelle','nouvelle@example.com',go.cookie);
  const {links,daily}=(await call('/api/market',{cookie:market.cookie})).body;
  assert.deepEqual([links[0].clicks,links[0].visitors,links[0].signups],[2,1,1],'bot preview not counted, sign-up attributed');
  assert.equal(daily[0].network,'youtube');
});
