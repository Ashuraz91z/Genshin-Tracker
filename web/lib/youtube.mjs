// YouTube channel stats for /market: OAuth (read-only scopes), refresh token encrypted at rest, reports cached a few hours.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const scopes='https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
const cacheFor=3*36e5;

export function createYoutube({store,clientId=process.env.GOOGLE_CLIENT_ID??'',clientSecret=process.env.GOOGLE_CLIENT_SECRET??'',http=fetch}) {
  const configured=!!(clientId&&clientSecret);
  // The key comes from the client secret: a copied database alone does not give the token away. Changing the secret means reconnecting.
  const key=createHash('sha256').update('youtube-token:'+clientSecret).digest();
  const seal=value=>{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(value)),c.final()]);return [iv,c.getAuthTag(),data].map(b=>b.toString('base64url')).join('.');};
  const open=text=>{try{const [iv,tag,data]=text.split('.').map(x=>Buffer.from(x,'base64url')),d=createDecipheriv('aes-256-gcm',key,iv);d.setAuthTag(tag);return JSON.parse(Buffer.concat([d.update(data),d.final()]).toString());}catch{return null;}};
  const meta={get:k=>store.db.prepare('SELECT value FROM meta WHERE key=?').get(k)?.value,
    set:(k,v)=>store.db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v),
    drop:k=>store.db.prepare('DELETE FROM meta WHERE key=?').run(k)};
  const token=()=>{const raw=meta.get('youtube_token');return raw?open(raw):null;};

  async function google(url,options={}) {
    const response=await http(url,options),body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body.error_description??body.error?.message??body.error??('Google '+response.status));
    return body;
  }
  const form=fields=>({method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
  const accessToken=async()=>(await google('https://oauth2.googleapis.com/token',form({client_id:clientId,client_secret:clientSecret,refresh_token:token().refresh,grant_type:'refresh_token'}))).access_token;

  function connectUrl(userId,redirectUri,state) {
    meta.set('youtube_state',JSON.stringify({state,userId,until:Date.now()+6e5}));
    return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:scopes,access_type:'offline',prompt:'consent',state});
  }
  // The callback comes from Google (cross-site, no session cookie): the single-use state created by a signed-in staff member is the proof.
  async function finish(code,state,redirectUri) {
    const saved=JSON.parse(meta.get('youtube_state')??'null');meta.drop('youtube_state');
    if(!saved||saved.state!==state||saved.until<Date.now())throw new Error('Lien de connexion expiré. Recommencez depuis /market.');
    const grant=await google('https://oauth2.googleapis.com/token',form({client_id:clientId,client_secret:clientSecret,code,redirect_uri:redirectUri,grant_type:'authorization_code'}));
    if(!grant.refresh_token)throw new Error('Google n’a pas renvoyé de jeton durable. Retirez l’accès de l’app dans votre compte Google, puis reconnectez.');
    const channel=(await google('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',{headers:{authorization:'Bearer '+grant.access_token}})).items?.[0];
    if(!channel)throw new Error('Ce compte Google n’a pas de chaîne YouTube.');
    meta.set('youtube_token',seal({refresh:grant.refresh_token,channel:channel.snippet.title,by:saved.userId}));meta.drop('youtube_cache');
    return saved.userId;
  }
  async function disconnect() {
    const t=token();meta.drop('youtube_token');meta.drop('youtube_cache');
    if(t)await http('https://oauth2.googleapis.com/revoke',form({token:t.refresh})).catch(()=>{});
  }
  async function stats({force=false,now=Date.now()}={}) {
    if(!configured)return {configured:false};
    const t=token();if(!t)return {configured:true,connected:false};
    const cached=JSON.parse(meta.get('youtube_cache')??'null');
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
      meta.set('youtube_cache',JSON.stringify(result));
      return {configured:true,connected:true,channel:t.channel,...result};
    } catch(error) {
      // Keep showing the last good numbers, with the reason they are not fresh.
      return {configured:true,connected:true,channel:t.channel,...(cached??{}),error:error.message};
    }
  }
  return {configured,connectUrl,finish,disconnect,stats,token};
}
