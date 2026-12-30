// Audience and business figures shared by /admin and the read-only MCP: one computation, one definition of each number.
import { plans } from './plans.mjs';

const day=864e5;
const sites=[[/^google\.[a-z.]{2,6}$|googlequicksearchbox/,'Google','Recherche'],[/(^|\.)bing\.com$/,'Bing','Recherche'],[/(^|\.)duckduckgo\.com$/,'DuckDuckGo','Recherche'],[/(^|\.)ecosia\.org$/,'Ecosia','Recherche'],[/(^|\.)qwant\.com$/,'Qwant','Recherche'],[/(^|\.)yahoo\./,'Yahoo','Recherche'],[/^search\.brave\.com$/,'Brave','Recherche'],
  [/(^|\.)(chatgpt\.com|openai\.com)$/,'ChatGPT','IA'],[/(^|\.)perplexity\.ai$/,'Perplexity','IA'],[/(^|\.)claude\.ai$/,'Claude','IA'],[/^gemini\.google\.com$/,'Gemini','IA'],[/^copilot\.microsoft\.com$/,'Copilot','IA'],
  [/^(t\.co|x)$|(^|\.)(twitter|x)\.com$/,'X','Réseaux'],[/^youtube$|(^|\.)youtube\.com$|^youtu\.be$/,'YouTube','Réseaux'],[/^instagram$|(^|\.)instagram\.com$/,'Instagram','Réseaux'],[/^tiktok$|(^|\.)tiktok\.com$/,'TikTok','Réseaux'],[/^reddit$|(^|\.)reddit\.com$|^com\.reddit\./,'Reddit','Réseaux'],[/^discord$|(^|\.)discord(app)?\.com$/,'Discord','Réseaux'],[/(^|\.)facebook\.com$/,'Facebook','Réseaux']];
const channels=Object.fromEntries(sites.map(([,name,channel])=>[name,channel]));
export const channelOf=source=>source==='Direct'?'Direct':channels[source]??'Autre site';
// Referrer host or utm_source sent by the browser → a clean label. null = our own payment/sign-in round trip, not a visit.
export function sourceOf(raw) {
  const host=String(raw??'').trim().toLowerCase().replace(/^www\./,'');
  if(!host)return 'Direct';
  if(/(^|\.)stripe\.com$|^accounts\.google\.com$/.test(host))return null;
  return sites.find(([pattern])=>pattern.test(host))?.[1]??(/^[a-z0-9.-]{1,60}$/.test(host)?host:'Autre');
}
export const cleanPage=value=>{const page=String(value??'').split(/[?#]/)[0].replace(/(.)\/+$/,'$1');return /^\/[\w\-./%]{0,119}$/.test(page)?page:null;};

// Google's thresholds: « bon » up to the first, « mauvais » above the second (75th percentile of visits).
export const vitalLimits={LCP:[2500,4000],INP:[200,500],CLS:[.1,.25],TTFB:[800,1800]};
export const rate=(name,value)=>value<=vitalLimits[name][0]?'bon':value<=vitalLimits[name][1]?'à améliorer':'mauvais';
const p75=values=>values.sort((a,b)=>a-b)[Math.ceil(values.length*.75)-1];
const price=id=>Number(plans.find(p=>p.id===id).price.replace(',','.').replace(/[^\d.]/g,''));

export function adminStats(db,{internal=[],days=30,now=Date.now()}={}) {
  const from=now-days*day,before=from-days*day,iso=t=>new Date(t).toISOString(),marks=internal.map(()=>'?').join(',');
  const notIn=column=>internal.length?` AND (${column} IS NULL OR ${column} NOT IN (${marks}))`:'';
  const visitors=(a,b)=>db.prepare(`SELECT COUNT(DISTINCT visitor) n FROM events WHERE at>? AND at<=? AND kind IN ('page','click') AND visitor IS NOT NULL${notIn('user_id')}`).get(a,b,...internal).n;
  const signups=(a,b)=>db.prepare(`SELECT COUNT(*) n FROM users WHERE created>? AND created<=?${notIn('id')}`).get(iso(a),iso(b),...internal).n;
  const cohort=db.prepare(`SELECT id,email_verified verified,sub_status status,sub_until until,created,COALESCE(source,'Inconnue') source,
    EXISTS(SELECT 1 FROM scans s WHERE s.user_id=u.id) loaded,(SELECT MAX(at) FROM events e WHERE e.user_id=u.id) seen FROM users u WHERE created>?${notIn('id')}`).all(iso(from),...internal);
  const paying=u=>['active','trialing','past_due'].includes(u.status)&&u.until>now;
  const count=test=>cohort.filter(test).length;
  const subs=db.prepare(`SELECT sub_plan plan,COUNT(*) n FROM users WHERE sub_status='active' AND sub_until>?${notIn('id')} GROUP BY sub_plan`).all(now,...internal);
  const plan=id=>subs.find(s=>s.plan===id)?.n??0,month=plan('month'),year=plan('year');
  const visits=(column,limit=30)=>db.prepare(`SELECT ${column} name,COUNT(*) visits,COUNT(DISTINCT visitor) visitors FROM visits WHERE at>? GROUP BY ${column} ORDER BY visits DESC,name LIMIT ${limit}`).all(from);
  const bySource=new Map(visits('source').map(s=>[s.name,{...s,signups:0}]));
  for(const u of cohort)if(u.source!=='Inconnue'){if(!bySource.has(u.source))bySource.set(u.source,{name:u.source,visits:0,visitors:0,signups:0});bySource.get(u.source).signups++;}
  const traffic=new Map(db.prepare(`SELECT date(at/1000,'unixepoch') day,COUNT(DISTINCT visitor) visitors,SUM(kind='error' OR status>=500) errors FROM events WHERE at>? AND visitor IS NOT NULL${notIn('user_id')} GROUP BY day`).all(from,...internal).map(d=>[d.day,d]));
  const daily=[];
  for(let t=Math.floor(from/day)*day+day;t<=now;t+=day){const key=iso(t).slice(0,10),d=traffic.get(key);daily.push({day:key,visitors:d?.visitors??0,signups:count(u=>u.created.startsWith(key)),errors:d?.errors??0});}
  // shortcut: every measure of the period is loaded to compute the percentiles; precompute per day past ~100 000 visits a quarter.
  const samples=new Map();
  for(const v of db.prepare('SELECT page,name,value,device FROM vitals WHERE at>?').all(from))for(const key of [`*|${v.device}|${v.name}`,`${v.page}|*|${v.name}`]){if(!samples.has(key))samples.set(key,[]);samples.get(key).push(v.value);}
  const vitals=[...samples].map(([key,values])=>{const [page,device,name]=key.split('|'),n=values.length,value=p75(values);return {page,device,name,value:Math.round(value*1000)/1000,rating:rate(name,value),n};});
  // Events are kept 90 days: no earlier visitors to compare a 90-day window with. Accounts are kept, so sign-ups always compare.
  return {days,
    visitors:{now:visitors(from,now),before:days*2<=90?visitors(before,from):null},signups:{now:signups(from,now),before:signups(before,from)},
    funnel:[['Comptes créés',cohort.length],['E-mail confirmé',count(u=>u.verified)],['Inventaire importé',count(u=>u.loaded)],['Connectés un autre jour',count(u=>u.seen>Date.parse(u.created)+day)],['Abonnés',count(paying)]].map(([label,value])=>({label,value})),
    revenue:{month,year,monthly:Math.round((month*price('month')+year*price('year')/12)*100)/100,
      leaving:db.prepare(`SELECT COUNT(*) n FROM users WHERE sub_status='active' AND sub_cancel=1 AND sub_until>?${notIn('id')}`).get(now,...internal).n,
      trialsEnding:db.prepare(`SELECT COUNT(*) n FROM users WHERE sub_status IS NULL AND COALESCE(disabled,0)=0 AND trial_ends BETWEEN ? AND ?${notIn('id')}`).get(iso(now),iso(now+3*day),...internal).n},
    daily,sources:[...bySource.values()].map(s=>({...s,channel:channelOf(s.name)})),landings:visits('page'),devices:visits('device'),languages:visits('lang'),
    vitals,since:db.prepare('SELECT MIN(at) at FROM visits').get().at};
}
