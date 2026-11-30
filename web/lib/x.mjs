// X stats for /market: OAuth 2.0 with PKCE (read-only scopes). Access tokens last 2 h; each refresh returns a new refresh token, saved at once.
// The API is pay-per-use: reads are cached 12 h and limited to the profile plus the last 10 posts (a few cents a day at most).
import { createHash, randomBytes } from 'node:crypto';
import { createVault } from './vault.mjs';

const scopes='tweet.read users.read offline.access';
const cacheFor=12*36e5;

export function createX({store,clientId=process.env.X_CLIENT_ID??'',clientSecret=process.env.X_CLIENT_SECRET??'',http=fetch}) {
  const configured=!!(clientId&&clientSecret),vault=createVault(store,'x',clientSecret);
  async function call(url,options={}) {
    const response=await http(url,options),body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body.error_description??body.detail??body.title??body.error??('X '+response.status));
    return body;
  }
  const tokenRequest=(fields,endpoint='token')=>call('https://api.x.com/2/oauth2/'+endpoint,{method:'POST',
    headers:{'content-type':'application/x-www-form-urlencoded',authorization:'Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64')},body:new URLSearchParams(fields)});

  function connectUrl(userId,redirectUri,state) {
    const verifier=randomBytes(32).toString('base64url');vault.startState(state,userId,{verifier});
    return 'https://x.com/i/oauth2/authorize?'+new URLSearchParams({response_type:'code',client_id:clientId,redirect_uri:redirectUri,scope:scopes,state,
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
  }
  async function finish(code,state,redirectUri) {
    const {userId,verifier}=vault.takeState(state);
    const grant=await tokenRequest({grant_type:'authorization_code',code,redirect_uri:redirectUri,code_verifier:verifier});
    if(!grant.refresh_token)throw new Error('X n’a pas renvoyé de jeton durable. Reconnectez.');
    const me=(await call('https://api.x.com/2/users/me',{headers:{authorization:'Bearer '+grant.access_token}})).data;
    vault.seal({refresh:grant.refresh_token,id:me.id,username:me.username,by:userId});vault.drop('cache');
    return userId;
  }
  async function accessToken() {
    const t=vault.token(),grant=await tokenRequest({grant_type:'refresh_token',refresh_token:t.refresh});
    if(grant.refresh_token)vault.seal({...t,refresh:grant.refresh_token});
    return grant.access_token;
  }
  async function disconnect() {
    const t=vault.token();vault.drop('token');vault.drop('cache');
    if(t)await tokenRequest({token:t.refresh,token_type_hint:'refresh_token'},'revoke').catch(()=>{});
  }
  async function stats({force=false,now=Date.now()}={}) {
    if(!configured)return {configured:false};
    const t=vault.token();if(!t)return {configured:true,connected:false};
    const cached=vault.get('cache');
    if(cached&&!force&&now-cached.updated<cacheFor)return {configured:true,connected:true,username:t.username,...cached};
    try {
      const auth={headers:{authorization:'Bearer '+await accessToken()}};
      const me=(await call('https://api.x.com/2/users/me?user.fields=public_metrics',auth)).data;
      // Private metrics (link and profile clicks) exist only for the account's own posts from the last 30 days.
      const posts=(await call('https://api.x.com/2/users/'+t.id+'/tweets?'+new URLSearchParams({max_results:'10',exclude:'retweets,replies','tweet.fields':'created_at,public_metrics,non_public_metrics'}),auth)).data??[];
      const m=me.public_metrics??{},day=new Date(now).toISOString().slice(0,10);
      // X has no cheap daily account report: the follower count is kept once a day to draw its curve.
      const history=[...(cached?.history??[]).filter(h=>h.day!==day),{day,followers:m.followers_count??0}].slice(-90);
      const result={updated:now,error:null,followers:m.followers_count??0,posts:m.tweet_count??0,history,
        recent:posts.map(p=>({id:p.id,text:p.text.slice(0,100),at:p.created_at,impressions:p.non_public_metrics?.impression_count??p.public_metrics?.impression_count??null,
          likes:p.public_metrics?.like_count??0,reposts:(p.public_metrics?.retweet_count??0)+(p.public_metrics?.quote_count??0),replies:p.public_metrics?.reply_count??0,
          linkClicks:p.non_public_metrics?.url_link_clicks??null,profileClicks:p.non_public_metrics?.user_profile_clicks??null}))};
      vault.set('cache',result);
      return {configured:true,connected:true,username:t.username,...result};
    } catch(error) {
      return {configured:true,connected:true,username:t.username,...(cached??{}),error:error.message};
    }
  }
  return {configured,connectUrl,finish,disconnect,stats};
}
