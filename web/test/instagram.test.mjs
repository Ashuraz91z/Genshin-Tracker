import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { unlock } from './admin-unlock.mjs';

function fakeMeta() {
  const calls=[];
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
  const http=async url=>{
    url=new URL(String(url));calls.push(url.pathname+'?'+url.searchParams.get('metric'));const p=url.pathname,metric=url.searchParams.get('metric');
    if(url.host==='api.instagram.com')return reply({access_token:'short',user_id:'1'});
    if(p==='/access_token')return reply({access_token:'long-SECRET',expires_in:5184000});
    if(p==='/refresh_access_token')return reply({access_token:'long-2',expires_in:5184000});
    if(p==='/me'&&url.searchParams.get('fields')==='username')return reply({username:'genshintracker'});
    if(p==='/me')return reply({username:'genshintracker',followers_count:87,media_count:14});
    if(p==='/me/insights'&&metric==='reach'&&!url.searchParams.get('metric_type'))return reply({data:[{name:'reach',values:[{value:30,end_time:'2026-11-28T08:00:00+0000'},{value:45,end_time:'2026-11-29T08:00:00+0000'}]}]});
    if(p==='/me/insights'&&metric==='website_clicks')return reply({error:{message:'not available'}},400);
    if(p==='/me/insights')return reply({data:[{name:metric,total_value:{value:metric==='views'?1200:300}}]});
    if(p==='/me/media')return reply({data:[{id:'m1',caption:'Quoi farmer aujourd’hui ?',media_type:'VIDEO',permalink:'https://instagram.com/p/m1',timestamp:'2026-11-29T10:00:00+0000',like_count:21,comments_count:3}]});
    if(p==='/m1/insights')return reply({data:[{name:'views',values:[{value:640}]},{name:'reach',values:[{value:410}]}]});
    return reply({},404);
  };
  return {http,calls};
}

test('instagram: Instagram Login, long-lived token sealed and refreshed weekly, stats on /market',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-ig-')),meta=fakeMeta();
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async()=>{},marketingEmails:'market@example.com',meta:{appId:'app',appSecret:'s',http:meta.http}});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost',...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    return {status:r.status,location:r.headers.get('location'),body:r.status===302?null:await r.json()};};
  const reg=await api.handle(new Request('http://localhost/api/register',{method:'POST',headers:{host:'localhost',origin:'http://localhost','content-type':'application/json'},body:JSON.stringify({name:'Market',password:'long-password-1',email:'market@example.com',terms:true})}));
  const cookie=reg.headers.get('set-cookie').split(';')[0];api.store.verifyEmail(api.store.userByEmail('market@example.com').id);
  await unlock(call,cookie,'/api/market');

  assert.equal((await call('/api/market',{cookie})).body.instagram.connected,false);
  const consent=new URL((await call('/api/market/instagram/connect',{cookie})).location);
  assert.equal(consent.host,'www.instagram.com');
  assert.match(consent.searchParams.get('scope'),/instagram_business_manage_insights/);
  assert.equal((await call('/api/market/instagram/callback?code=abc%23_&state='+consent.searchParams.get('state'))).location,'http://localhost/market?instagram=ok');
  assert.ok(!JSON.stringify(api.store.db.prepare('SELECT * FROM meta').all()).includes('long-SECRET'),'token sealed at rest');

  const ig=(await call('/api/market',{cookie})).body.instagram;
  assert.equal(ig.username,'genshintracker');
  assert.equal(ig.followers,87);
  assert.equal(ig.totals.views,1200);
  assert.equal(ig.totals.website_clicks,null,'a refused metric does not break the rest');
  assert.deepEqual(ig.daily,[{day:'2026-11-28',reach:30},{day:'2026-11-29',reach:45}]);
  assert.deepEqual([ig.recent[0].views,ig.recent[0].likes],[640,21]);

  assert.equal(await api.keepSocialsAlive(),false,'fresh token left alone');
  const sealed=api.store.db.prepare("SELECT value FROM meta WHERE key='instagram_token'").get().value;
  const ig2=await import('../lib/instagram.mjs').then(m=>m.createInstagram({store:api.store,appId:'app',appSecret:'s',http:meta.http}));
  assert.equal(await ig2.keepAlive(Date.now()+8*864e5),true,'refreshed after a week');
  assert.notEqual(api.store.db.prepare("SELECT value FROM meta WHERE key='instagram_token'").get().value,sealed);

  assert.equal((await call('/api/market/instagram/disconnect',{method:'POST',cookie})).status,200);
  assert.equal((await call('/api/market',{cookie})).body.instagram.connected,false);
});
