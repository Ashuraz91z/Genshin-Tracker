// YouTube channel stats for /market: OAuth (read-only scopes), refresh token encrypted at rest, reports cached a few hours.
import { createVault } from './vault.mjs';

const scopes='https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
const cacheFor=3*36e5;

export function createYoutube({store,clientId=process.env.GOOGLE_CLIENT_ID??'',clientSecret=process.env.GOOGLE_CLIENT_SECRET??'',http=fetch}) {
  const configured=!!(clientId&&clientSecret);
  const vault=createVault(store,'youtube',clientSecret),token=vault.token;

  async function google(url,options={}) {
    const response=await http(url,options),body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body.error_description??body.error?.message??body.error??('Google '+response.status));
    return body;
  }
  const form=fields=>({method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
  const accessToken=async()=>(await google('https://oauth2.googleapis.com/token',form({client_id:clientId,client_secret:clientSecret,refresh_token:token().refresh,grant_type:'refresh_token'}))).access_token;

  function connectUrl(userId,redirectUri,state) {
    vault.startState(state,userId);
    return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:scopes,access_type:'offline',prompt:'consent',state});
  }
    async function finish(code,state,redirectUri) {
    const by=vault.takeState(state).userId;
    const grant=await google('https://oauth2.googleapis.com/token',form({client_id:clientId,client_secret:clientSecret,code,redirect_uri:redirectUri,grant_type:'authorization_code'}));
    if(!grant.refresh_token)throw new Error('Google n’a pas renvoyé de jeton durable. Retirez l’accès de l’app dans votre compte Google, puis reconnectez.');
    const channel=(await google('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',{headers:{authorization:'Bearer '+grant.access_token}})).items?.[0];
    if(!channel)throw new Error('Ce compte Google n’a pas de chaîne YouTube.');
    vault.seal({refresh:grant.refresh_token,channel:channel.snippet.title,by});vault.drop('cache');
    return by;
  }
  async function disconnect() {
    const t=token();vault.drop('token');vault.drop('cache');
    if(t)await http('https://oauth2.googleapis.com/revoke',form({token:t.refresh})).catch(()=>{});
  }
  async function stats({force=false,now=Date.now()}={}) {
    if(!configured)return {configured:false};
    const t=token();if(!t)return {configured:true,connected:false};
    const cached=vault.get('cache');
    if(cached&&!force&&now-cached.updated<cacheFor)return {configured:true,connected:true,channel:t.channel,...cached};
    try {
      const auth={headers:{authorization:'Bearer '+await accessToken()}},day=d=>new Date(d).toISOString().slice(0,10);
      const report=params=>google('https://youtubeanalytics.googleapis.com/v2/reports?'+new URLSearchParams({ids:'channel==MINE',startDate:day(now-30*864e5),endDate:day(now),...params}),auth);
      const rows=r=>r.rows?.map(row=>Object.fromEntries(r.columnHeaders.map((h,i)=>[h.name,row[i]])))??[];
      const [channel,daily,top]=await Promise.all([
        google('https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true',auth),
        report({metrics:'views,estimatedMinutesWatched,subscribersGained,subscribersLost,likes',dimensions:'day',sort:'day'}),
        report({metrics:'views,estimatedMinutesWatched',dimensions:'video',sort:'-views',maxResults:'10'})]);
      // Thumbnail impressions are not offered on every channel or period: shown when YouTube returns them.
      const reach=await report({metrics:'videoThumbnailImpressions,videoThumbnailImpressionsClickRate'}).then(rows).catch(()=>[]);
      const videos=rows(top),titles=videos.length?(await google('https://www.googleapis.com/youtube/v3/videos?part=snippet&id='+videos.map(v=>v.video).join(','),auth)).items:[];
      const s=channel.items?.[0]?.statistics??{};
      const result={updated:now,error:null,totals:{subscribers:Number(s.subscriberCount??0),views:Number(s.viewCount??0),videos:Number(s.videoCount??0)},
        reach:reach[0]?{impressions:reach[0].videoThumbnailImpressions,ctr:reach[0].videoThumbnailImpressionsClickRate}:null,
        daily:rows(daily),top:videos.map(v=>({id:v.video,title:titles.find(x=>x.id===v.video)?.snippet.title??v.video,views:v.views,minutes:v.estimatedMinutesWatched}))};
      vault.set('cache',result);
      return {configured:true,connected:true,channel:t.channel,...result};
    } catch(error) {
      // Keep showing the last good numbers, with the reason they are not fresh.
      return {configured:true,connected:true,channel:t.channel,...(cached??{}),error:error.message};
    }
  }
  return {configured,connectUrl,finish,disconnect,stats,token};
}
