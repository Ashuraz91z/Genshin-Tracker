import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { cleanPage, rate, sourceOf } from '../lib/stats.mjs';
import { unlock } from './admin-unlock.mjs';

function setup(t,options={}) {
  const folder=mkdtempSync(join(tmpdir(),'gt-mcp-'));
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async()=>{},adminEmails:'boss@example.com',...options});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie,headers={}}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost',...headers,...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    const text=await r.text();return {status:r.status,location:r.headers.get('location'),cookie:r.headers.get('set-cookie')?.split(';')[0],body:text?JSON.parse(text):null};};
  const register=(name,email,headers)=>call('/api/register',{method:'POST',headers,data:{name,password:'long-password-1',email,terms:true}});
  const boss=async()=>{const {cookie}=await register('Boss','boss@example.com');api.store.verifyEmail(api.store.userByEmail('boss@example.com').id);await unlock(call,cookie);return cookie;};
  return {api,call,register,boss};
}

test('mcp: read-only, key created behind 2FA, revocable, no e-mail nor IP nor secret in any answer',async t=>{
  const {api,call,register,boss}=setup(t),cookie=await boss(),player=await register('Joueuse','joueuse@example.com',{'x-forwarded-for':'203.0.113.7'});
  await call('/api/login',{method:'POST',data:{name:'Joueuse',password:'nope'},headers:{'x-forwarded-for':'203.0.113.7'}});
  await call('/api/support',{method:'POST',cookie:player.cookie,data:{subject:'Écrivez à joueuse@example.com',body:'Un message privé.'}});

  assert.equal((await call('/api/admin/keys',{method:'POST',data:{name:'x'},cookie:player.cookie})).status,403);
  const key=(await call('/api/admin/keys',{method:'POST',data:{name:'Claude'},cookie})).body.key;
  assert.ok(!JSON.stringify(api.store.db.prepare('SELECT * FROM admin_keys').all()).includes(key),'only the hash is stored');
  const rpc=(method,params,{token=key,id=1,headers={}}={})=>call('/api/mcp',{method:'POST',headers:{authorization:'Bearer '+token,...headers},data:{jsonrpc:'2.0',id,method,params}});
  assert.equal((await rpc('tools/list',{},{token:'gta_wrong'})).status,401);
  assert.equal((await call('/api/mcp',{method:'POST',cookie,data:{jsonrpc:'2.0',id:1,method:'ping'}})).status,401,'a browser session is not a key');
  assert.equal((await rpc('ping',{},{headers:{origin:'https://evil.test'}})).status,403);
  assert.equal((await call('/api/mcp')).status,405);
  assert.equal((await call('/api/mcp',{method:'POST',headers:{authorization:'Bearer '+key},data:{jsonrpc:'2.0',method:'notifications/initialized'}})).status,202);
  assert.equal((await rpc('initialize',{protocolVersion:'2025-06-18'})).body.result.protocolVersion,'2025-06-18');

  const {tools}=(await rpc('tools/list')).body.result;
  assert.ok(tools.every(x=>x.annotations.readOnlyHint));
  const count=table=>JSON.stringify(api.store.db.prepare(`SELECT * FROM ${table}`).all()),before=['users','tickets','ticket_messages','sessions'].map(count);
  let all='';
  for(const {name} of tools){const {result}=(await rpc('tools/call',{name,arguments:{}})).body;assert.ok(!result.isError,name);all+=result.content[0].text;}
  assert.deepEqual(['users','tickets','ticket_messages','sessions'].map(count),before,'no tool writes');
  assert.ok(all.includes('Joueuse')&&all.includes('j***@example.com'));
  for(const hidden of ['joueuse@example.com','boss@example.com','203.0.113.7','Un message privé'])assert.ok(!all.includes(hidden),hidden);
  assert.ok((await rpc('tools/call',{name:'resume',arguments:{jours:5}})).body.result.isError);
  assert.ok((await rpc('tools/call',{name:'utilisateurs',arguments:{action:'delete'}})).body.result.isError);
  assert.equal((await rpc('tools/call',{name:'extend'})).body.error.code,-32602);
  // The key is worth nothing on the panel itself.
  assert.equal((await call('/api/admin',{headers:{authorization:'Bearer '+key}})).status,401);

  const [{id}]=(await call('/api/admin',{cookie})).body.keys;
  assert.equal((await call('/api/admin/keys/'+id,{method:'DELETE',cookie})).status,200);
  assert.equal((await rpc('ping')).status,401,'revoked');
  const second=(await call('/api/admin/keys',{method:'POST',data:{name:'B'},cookie})).body.key;
  api.store.db.prepare('UPDATE admin_keys SET expires=1').run();assert.equal((await rpc('ping',{},{token:second})).status,401,'expired');
  const third=(await call('/api/admin/keys',{method:'POST',data:{name:'C'},cookie})).body.key;
  api.store.db.prepare("UPDATE users SET email='other@example.com' WHERE name='Boss'").run();assert.equal((await rpc('ping',{},{token:third})).status,401,'owner no longer admin');
});

test('audience: sources, landing pages, speed and sign-up origin; robots and internal accounts left out',async t=>{
  const {api,call,register,boss}=setup(t),cookie=await boss(),ua={'user-agent':'Mozilla/5.0 (iPhone) Mobile','x-forwarded-for':'1.2.3.4'};
  const send=(events,headers=ua,who)=>call('/api/events',{method:'POST',data:{events},headers,cookie:who});
  await send([{kind:'entry',name:'/farm?token=secret',detail:'www.google.fr'},{kind:'vital',name:'/farm',metric:'LCP',value:1800},{kind:'vital',name:'/farm',metric:'LCP',value:'x'},{kind:'vital',name:'/farm',metric:'NOPE',value:1},{kind:'page',name:'/farm'}]);
  await send([{kind:'entry',name:'/farm',detail:'google.com'}],{'user-agent':'Googlebot/2.1','x-forwarded-for':'9.9.9.9'});
  await send([{kind:'entry',name:'/',detail:''}],{'user-agent':'Firefox','x-forwarded-for':'8.8.8.8'},cookie);
  await register('Joueuse','joueuse@example.com',ua);
  const {stats}=(await call('/api/admin?days=7',{cookie})).body;
  assert.equal(stats.days,7);assert.equal(stats.daily.length,7);
  assert.deepEqual(stats.sources,[{name:'Google',visits:1,visitors:1,signups:1,channel:'Recherche'}]);
  assert.deepEqual(stats.landings.map(p=>p.name),['/farm'],'no query string kept');
  assert.deepEqual(stats.vitals.map(v=>[v.page,v.device,v.name,v.value,v.rating]),[['*','mobile','LCP',1800,'bon'],['/farm','*','LCP',1800,'bon']]);
  assert.equal(stats.funnel[0].value,1,'the admin is not counted');assert.equal(stats.signups.now,1);
  for(const [days,ago] of [[1,1.5],[90,100]]){
    api.store.db.prepare("UPDATE users SET created=? WHERE name='Joueuse'").run(new Date(Date.now()-ago*864e5).toISOString());
    const period=(await call('/api/admin?days='+days,{cookie})).body.stats;assert.equal(period.days,days);assert.deepEqual(period.signups,{now:0,before:1});
  }
  api.store.db.prepare("UPDATE users SET sub_status='active',sub_plan='year',sub_until=? WHERE name='Joueuse'").run(Date.now()+864e5);
  assert.equal(api.store.adminStats(new Set(['boss@example.com']),30).revenue.monthly,1.25);
  api.store.purge(Date.now()+91*864e5);assert.equal(api.store.db.prepare('SELECT COUNT(*) n FROM visits').get().n,0,'kept 90 days');
});

test('audience: source names and limits',()=>{
  assert.deepEqual(['','www.google.co.uk','gemini.google.com','mail.google.com','t.co','x','netflix.com','checkout.stripe.com','<script>'].map(sourceOf),['Direct','Google','Gemini','mail.google.com','X','X','netflix.com',null,'Autre']);
  assert.equal(cleanPage('/en/farm/?a=1'),'/en/farm');assert.equal(cleanPage('/'),'/');assert.equal(cleanPage('javascript:1'),null);
  assert.deepEqual([rate('CLS',.1),rate('CLS',.2),rate('LCP',5000)],['bon','à améliorer','mauvais']);
});

test('search console: connect, read-only scope, token sealed, figures cached',async t=>{
  const calls=[],reply=body=>new Response(JSON.stringify(body));
  const http=async(url,options={})=>{url=String(url);calls.push(url);
    if(url.includes('/token'))return reply(new URLSearchParams(options.body).get('grant_type')==='authorization_code'?{access_token:'a',refresh_token:'refresh-SECRET'}:{access_token:'b'});
    if(url.endsWith('/sites'))return reply({siteEntry:[{siteUrl:'sc-domain:localhost',permissionLevel:'siteOwner'}]});
    const {dimensions}=JSON.parse(options.body);return reply({rows:[{...(dimensions&&{keys:['genshin tracker']}),clicks:3,impressions:40,ctr:.075,position:8.2}]});};
  const {api,call,boss}=setup(t,{publicUrl:'http://localhost',google:{clientId:'c',clientSecret:'s',http}}),cookie=await boss();
  const consent=new URL((await call('/api/market/search/connect',{cookie})).location);
  assert.equal(consent.searchParams.get('scope'),'https://www.googleapis.com/auth/webmasters.readonly');
  assert.equal((await call('/api/market/search/callback?code=c&state='+consent.searchParams.get('state'))).location,'http://localhost/admin?search=ok');
  assert.ok(!JSON.stringify(api.store.db.prepare('SELECT * FROM meta').all()).includes('refresh-SECRET'));
  const {search}=(await call('/api/admin',{cookie})).body;
  assert.equal(search.total.clicks,3);assert.equal(search.queries[0].before,8.2);assert.ok(!JSON.stringify(search).includes('SECRET'));
  const n=calls.length;await call('/api/admin',{cookie});assert.equal(calls.length,n,'cached');
});
