import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { unlock } from './admin-unlock.mjs';

// Fake Google: token, channel, analytics and video endpoints.
function fakeGoogle() {
  const calls=[];
  const reply=body=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
  const http=async(url,options={})=>{
    url=String(url);calls.push(url);
    if(url.includes('oauth2.googleapis.com/token')){const f=new URLSearchParams(options.body);return reply(f.get('grant_type')==='authorization_code'?{access_token:'a1',refresh_token:'refresh-SECRET'}:{access_token:'a2'});}
    if(url.includes('/revoke'))return reply({});
    if(url.includes('channels?part=snippet'))return reply({items:[{snippet:{title:'Genshin Tracker'}}]});
    if(url.includes('channels?part=statistics'))return reply({items:[{statistics:{subscriberCount:'120',viewCount:'4500',videoCount:'12'}}]});
    if(url.includes('dimensions=day'))return reply({columnHeaders:[{name:'day'},{name:'views'},{name:'estimatedMinutesWatched'},{name:'subscribersGained'},{name:'subscribersLost'},{name:'likes'}],rows:[['2026-11-28',100,40,3,1,9],['2026-11-29',150,60,5,0,12]]});
    if(url.includes('dimensions=video'))return reply({columnHeaders:[{name:'video'},{name:'views'},{name:'estimatedMinutesWatched'}],rows:[['vid1',200,80]]});
    if(url.includes('videoThumbnailImpressions'))return new Response('{"error":{"message":"not supported"}}',{status:400});
    if(url.includes('/videos?'))return reply({items:[{id:'vid1',snippet:{title:'Mavuika : quoi farmer'}}]});
    return new Response('{}',{status:404});
  };
  return {http,calls};
}

test('youtube: connect via OAuth, token encrypted at rest, stats cached and shown on /market',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-yt-')),google=fakeGoogle();
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async()=>{},marketingEmails:'market@example.com',google:{clientId:'cid',clientSecret:'csecret',http:google.http}});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost',...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    return {status:r.status,location:r.headers.get('location'),body:r.status===302?null:await r.json()};};
  const reg=await api.handle(new Request('http://localhost/api/register',{method:'POST',headers:{host:'localhost',origin:'http://localhost','content-type':'application/json'},body:JSON.stringify({name:'Market',password:'long-password-1',email:'market@example.com',terms:true})}));
  const cookie=reg.headers.get('set-cookie').split(';')[0];api.store.verifyEmail(api.store.userByEmail('market@example.com').id);

  assert.equal((await call('/api/market/youtube/connect',{cookie})).status,403,'2FA first');
  await unlock(call,cookie,'/api/market');
  assert.deepEqual((await call('/api/market',{cookie})).body.youtube,{configured:true,connected:false});

  const go=await call('/api/market/youtube/connect',{cookie}),consent=new URL(go.location);
  assert.equal(consent.host,'accounts.google.com');
  assert.match(consent.searchParams.get('scope'),/youtube\.readonly/);
  const state=consent.searchParams.get('state');
  assert.match((await call('/api/market/youtube/callback?code=c&state=forged')).location,/market\?youtube=Lien/,'forged state refused');
  // The forged attempt burned the state: start again, as a real user would.
  const again=new URL((await call('/api/market/youtube/connect',{cookie})).location).searchParams.get('state');
  assert.notEqual(again,state);
  assert.equal((await call('/api/market/youtube/callback?code=c&state='+again)).location,'http://localhost/market?youtube=ok');
  assert.ok(!JSON.stringify(api.store.db.prepare('SELECT * FROM meta').all()).includes('refresh-SECRET'),'refresh token never stored in clear');

  const yt=(await call('/api/market',{cookie})).body.youtube;
  assert.equal(yt.channel,'Genshin Tracker');
  assert.deepEqual(yt.totals,{subscribers:120,views:4500,videos:12});
  assert.equal(yt.daily.length,2);
  assert.equal(yt.top[0].title,'Mavuika : quoi farmer');
  assert.equal(yt.reach,null,'impressions optional');
  const before=google.calls.length;
  await call('/api/market',{cookie});
  assert.equal(google.calls.length,before,'served from cache');

  assert.equal((await call('/api/market/youtube/disconnect',{method:'POST',cookie})).status,200);
  assert.equal((await call('/api/market',{cookie})).body.youtube.connected,false);
});
