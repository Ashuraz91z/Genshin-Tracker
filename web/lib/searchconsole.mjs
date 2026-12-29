// Google Search Console for /admin and the MCP (read-only): same Google app and same sealed token storage as YouTube.
import { createVault } from './vault.mjs';

const cacheFor=6*36e5,day=864e5;

export function createSearchConsole({store,host='genshin-tracker.com',clientId=process.env.GOOGLE_CLIENT_ID??'',clientSecret=process.env.GOOGLE_CLIENT_SECRET??'',http=fetch}) {
  const configured=!!(clientId&&clientSecret),vault=createVault(store,'search',clientSecret),token=vault.token;
  async function google(url,options={}) {
    const response=await http(url,options),body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body.error_description??body.error?.message??body.error??('Google '+response.status));
    return body;
  }
  const grant=fields=>google('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,...fields})});
  function connectUrl(userId,redirectUri,state) {
    vault.startState(state,userId);
    return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:'https://www.googleapis.com/auth/webmasters.readonly',access_type:'offline',prompt:'consent',state});
  }
  async function finish(code,state,redirectUri) {
    const by=vault.takeState(state).userId,given=await grant({code,redirect_uri:redirectUri,grant_type:'authorization_code'});
    if(!given.refresh_token)throw new Error('Google n’a pas renvoyé de jeton durable. Retirez l’accès de l’app dans votre compte Google, puis reconnectez.');
    const {siteEntry=[]}=await google('https://www.googleapis.com/webmasters/v3/sites',{headers:{authorization:'Bearer '+given.access_token}});
    const site=['sc-domain:'+host,`https://${host}/`].find(url=>siteEntry.some(s=>s.siteUrl===url&&s.permissionLevel!=='siteUnverifiedUser'));
    if(!site)throw new Error('Ce compte Google n’a pas accès à '+host+' dans Search Console.');
    vault.seal({refresh:given.refresh_token,site,by});vault.drop('cache');return by;
  }
  async function disconnect() {
    const t=token();vault.drop('token');vault.drop('cache');
    if(t)await http('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:t.refresh})}).catch(()=>{});
  }
  async function stats({force=false,now=Date.now()}={}) {
    if(!configured)return {configured:false};
    const t=token();if(!t)return {configured:true,connected:false};
    const cached=vault.get('cache'),base={configured:true,connected:true,site:t.site};
    if(cached&&!force&&now-cached.updated<cacheFor)return {...base,...cached};
    try {
      const {access_token}=await grant({refresh_token:t.refresh,grant_type:'refresh_token'}),date=d=>new Date(now-d*day).toISOString().slice(0,10);
      const query=async(from,to,dimension,rowLimit)=>((await google(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(t.site)}/searchAnalytics/query`,{method:'POST',headers:{authorization:'Bearer '+access_token,'content-type':'application/json'},
        body:JSON.stringify({startDate:date(from),endDate:date(to),...(dimension&&{dimensions:[dimension],rowLimit})})})).rows??[]).map(({keys,clicks,impressions,ctr,position})=>({...(keys&&{name:keys[0]}),clicks,impressions,ctr,position}));
      // Google publishes with about three days of delay: 28 full days, compared with the 28 before.
      const [total,past,queries,oldQueries,pages]=await Promise.all([query(30,3),query(58,31),query(30,3,'query',100),query(58,31,'query',250),query(30,3,'page',50)]);
      const old=new Map(oldQueries.map(q=>[q.name,q.position])),none={clicks:0,impressions:0,ctr:0,position:null};
      const result={updated:now,error:null,from:date(30),to:date(3),total:total[0]??none,before:past[0]??none,queries:queries.map(q=>({...q,before:old.get(q.name)??null})),pages};
      vault.set('cache',result);return {...base,...result};
    } catch(error) {return {...base,...(cached??{}),error:error.message};}
  }
  return {configured,connectUrl,finish,disconnect,stats,token};
}
