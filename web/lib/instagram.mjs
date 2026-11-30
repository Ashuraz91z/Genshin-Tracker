// Instagram stats for /market through the "Instagram API with Instagram Login" (pro account, no Facebook page needed).
// Tokens last 60 days and have no refresh token: refreshed here once a week, from /market and from the server timer.
import { createVault } from './vault.mjs';

const scopes='instagram_business_basic,instagram_business_manage_insights';
const cacheFor=3*36e5,refreshAfter=7*864e5;
const totals=['views','reach','profile_views','website_clicks','accounts_engaged','total_interactions'];

export function createInstagram({store,appId=process.env.INSTAGRAM_APP_ID??'',appSecret=process.env.INSTAGRAM_APP_SECRET??'',http=fetch}) {
  const configured=!!(appId&&appSecret),vault=createVault(store,'instagram',appSecret);
  async function call(url,options) {
    const response=await http(url,options),body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body.error_message??body.error?.message??('Instagram '+response.status));
    return body;
  }
  const graph=(path,params,token)=>call('https://graph.instagram.com/'+path+'?'+new URLSearchParams({...params,access_token:token}));

  function connectUrl(userId,redirectUri,state) {
    vault.startState(state,userId);
    return 'https://www.instagram.com/oauth/authorize?'+new URLSearchParams({client_id:appId,redirect_uri:redirectUri,response_type:'code',scope:scopes,state});
  }
  async function finish(code,state,redirectUri) {
    const by=vault.takeState(state).userId;
    const short=await call('https://api.instagram.com/oauth/access_token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:appId,client_secret:appSecret,grant_type:'authorization_code',redirect_uri:redirectUri,code:code.replace(/#_$/,'')})});
    const long=await graph('access_token',{grant_type:'ig_exchange_token',client_secret:appSecret},short.access_token);
    const me=await graph('me',{fields:'username'},long.access_token);
    vault.seal({token:long.access_token,username:me.username,obtained:Date.now(),by});vault.drop('cache');
    return by;
  }
  // Long-lived tokens can be refreshed once at least a day old and still valid.
  async function keepAlive(now=Date.now()) {
    const t=vault.token();if(!configured||!t||now-t.obtained<refreshAfter)return false;
    const fresh=await graph('refresh_access_token',{grant_type:'ig_refresh_token'},t.token);
    vault.seal({...t,token:fresh.access_token,obtained:now});return true;
  }
  function disconnect(){vault.drop('token');vault.drop('cache');}

  async function stats({force=false,now=Date.now()}={}) {
    if(!configured)return {configured:false};
    const t=vault.token();if(!t)return {configured:true,connected:false};
    const cached=vault.get('cache');
    if(cached&&!force&&now-cached.updated<cacheFor)return {configured:true,connected:true,username:t.username,...cached};
    try {
      await keepAlive(now).catch(error=>console.error('[instagram] refresh',error.message));
      const token=vault.token().token,range={since:String(Math.floor((now-29*864e5)/1000)),until:String(Math.floor(now/1000))};
      // Each metric on its own: Meta drops some for small accounts (under 100 followers) and returns an empty set instead of 0.
      const metric=(name,extra)=>graph('me/insights',{metric:name,period:'day',...range,...extra},token).then(r=>r.data?.[0]).catch(()=>null);
      const [profile,daily,media,...sums]=await Promise.all([
        graph('me',{fields:'username,followers_count,media_count'},token),
        metric('reach'),
        graph('me/media',{fields:'id,caption,media_type,permalink,timestamp,like_count,comments_count',limit:'10'},token).catch(()=>({data:[]})),
        ...totals.map(name=>metric(name,{metric_type:'total_value'}))]);
      const posts=await Promise.all((media.data??[]).map(async m=>{
        const insight=await graph(m.id+'/insights',{metric:'views,reach'},token).catch(()=>({data:[]}));
        const value=name=>insight.data?.find(d=>d.name===name)?.values?.[0]?.value??null;
        return {id:m.id,caption:(m.caption??'').slice(0,90),type:m.media_type,url:m.permalink,at:m.timestamp,likes:m.like_count??0,comments:m.comments_count??0,views:value('views'),reach:value('reach')};
      }));
      const result={updated:now,error:null,followers:profile.followers_count??0,posts:profile.media_count??0,
        totals:Object.fromEntries(totals.map((name,i)=>[name,sums[i]?.total_value?.value??null])),
        daily:(daily?.values??[]).map(v=>({day:v.end_time.slice(0,10),reach:v.value})),recent:posts};
      vault.set('cache',result);
      return {configured:true,connected:true,username:t.username,...result};
    } catch(error) {
      return {configured:true,connected:true,username:t.username,...(cached??{}),error:error.message};
    }
  }
  return {configured,connectUrl,finish,disconnect,stats,keepAlive};
}
