import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { unlock } from './admin-unlock.mjs';

function fakeX() {
  const calls=[];let refresh=0,challenge;
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
  const http=async(url,options={})=>{
    url=new URL(String(url));calls.push(url.pathname);
    if(url.pathname==='/2/oauth2/token'){
      assert.match(options.headers.authorization,/^Basic /,'confidential client');
      const f=new URLSearchParams(options.body);
      if(f.get('grant_type')==='authorization_code'){assert.equal(createHash('sha256').update(f.get('code_verifier')).digest('base64url'),challenge,'PKCE verifier matches');return reply({access_token:'a0',refresh_token:'r0-SECRET'});}
      assert.equal(f.get('refresh_token'),'r'+refresh+(refresh?'':'-SECRET'),'the latest refresh token is used');refresh++;return reply({access_token:'a'+refresh,refresh_token:'r'+refresh});
    }
    if(url.pathname==='/2/oauth2/revoke')return reply({revoked:true});
    if(url.pathname==='/2/users/me')return reply({data:{id:'42',username:'genshintracker',public_metrics:{followers_count:210,tweet_count:55}}});
    if(url.pathname==='/2/users/42/tweets')return reply({data:[{id:'t1',text:'Quoi farmer aujourd’hui ? genshin-tracker.com/go/x-post',created_at:'2026-11-29T10:00:00Z',public_metrics:{like_count:12,retweet_count:3,quote_count:1,reply_count:2,impression_count:900},non_public_metrics:{impression_count:910,url_link_clicks:34,user_profile_clicks:8}}]});
    return reply({},404);
  };
  return {http,calls,setChallenge:c=>{challenge=c;}};
}

test('x: PKCE connect, rotating refresh token sealed, stats cached 12 h',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-x-')),x=fakeX();
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async()=>{},marketingEmails:'market@example.com',twitter:{clientId:'cid',clientSecret:'cs',http:x.http}});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost',...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    return {status:r.status,location:r.headers.get('location'),body:r.status===302?null:await r.json()};};
  const reg=await api.handle(new Request('http://localhost/api/register',{method:'POST',headers:{host:'localhost',origin:'http://localhost','content-type':'application/json'},body:JSON.stringify({name:'Market',password:'long-password-1',email:'market@example.com',terms:true})}));
  const cookie=reg.headers.get('set-cookie').split(';')[0];api.store.verifyEmail(api.store.userByEmail('market@example.com').id);
  await unlock(call,cookie,'/api/market');

  const consent=new URL((await call('/api/market/x/connect',{cookie})).location);
  assert.equal(consent.host,'x.com');
  assert.equal(consent.searchParams.get('code_challenge_method'),'S256');
  assert.doesNotMatch(consent.searchParams.get('scope'),/write/,'read-only');
  x.setChallenge(consent.searchParams.get('code_challenge'));
  assert.equal((await call('/api/market/x/callback?code=c&state='+consent.searchParams.get('state'))).location,'http://localhost/market?x=ok');
  assert.ok(!JSON.stringify(api.store.db.prepare('SELECT * FROM meta').all()).includes('r0-SECRET'),'refresh token sealed');

  let s=(await call('/api/market',{cookie})).body.x;
  assert.deepEqual([s.username,s.followers,s.recent[0].impressions,s.recent[0].linkClicks,s.recent[0].reposts],['genshintracker',210,910,34,4]);
  assert.equal(s.history.length,1);
  const before=x.calls.length;
  await call('/api/market?refresh=youtube',{cookie});
  assert.equal(x.calls.length,before,'refreshing another network does not bill X');
  s=(await call('/api/market?refresh=x',{cookie})).body.x;
  assert.equal(s.error,null,'second refresh uses the rotated token');

  assert.equal((await call('/api/market/x/disconnect',{method:'POST',cookie})).status,200);
  assert.equal((await call('/api/market',{cookie})).body.x.connected,false);
});
