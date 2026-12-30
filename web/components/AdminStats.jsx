'use client';
// Figures of the admin panel: overview, traffic/SEO and the keys of the read-only MCP.
import { useState } from 'react';
import styles from './support.module.css';
import { api } from './staff';
import { access } from './activity.mjs';

const nf=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}),euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}),pct=(a,b)=>b?Math.round(a/b*100)+' %':'—';
const dayLabel=value=>new Date(value+'T12:00:00Z').toLocaleDateString('fr-FR',{day:'numeric',month:'short'});
const shortDate=value=>new Date(value).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});
function trend({now,before}) {
  if(before===null)return 'pas de période de comparaison';
  if(before===0)return now?'aucun sur la période d’avant':'comme la période d’avant';
  const change=Math.round((now-before)/before*100);return `${change>0?'+':change<0?'−':''}${Math.abs(change)} % par rapport à avant (${before})`;
}

// One measure per chart; pointer, touch or arrow keys pick a day, and the table repeats every value.
function DayChart({title,rows,field,tone}) {
  const [picked,setPicked]=useState(null),max=Math.max(1,...rows.map(r=>r[field])),row=rows[picked],total=rows.reduce((n,r)=>n+r[field],0);
  const pick=e=>{const box=e.currentTarget.getBoundingClientRect();setPicked(Math.max(0,Math.min(rows.length-1,Math.floor((e.clientX-box.left)/box.width*rows.length))));};
  const move=e=>{const step={ArrowLeft:-1,ArrowRight:1}[e.key];if(!step)return;e.preventDefault();setPicked(i=>Math.max(0,Math.min(rows.length-1,(i??rows.length-1)+step)));};
  return <section className={styles.card} data-tone={tone}><div className={styles.plotHead}><h2>{title}</h2><output>{row?<><strong>{nf.format(row[field])}</strong> · {dayLabel(row.day)}</>:<span className={styles.muted}>Maximum : {max===1&&!total?0:nf.format(max)}</span>}</output></div>
    <div className={styles.plot} role="group" tabIndex={0} aria-label={`${title}, ${rows.length} jours. Flèches gauche et droite pour lire chaque jour.`} onPointerMove={pick} onPointerDown={pick} onPointerLeave={()=>setPicked(null)} onBlur={()=>setPicked(null)} onKeyDown={move}>
      {rows.map((r,i)=><div key={r.day} className={i===picked?styles.on:undefined}><span style={{height:r[field]/max*100+'%'}}/></div>)}</div>
    <div className={styles.axis}><span>{dayLabel(rows[0].day)}</span><span>{dayLabel(rows.at(-1).day)}</span></div>
    <details className={styles.disclosure}><summary>Voir les chiffres</summary><table className={`${styles.table} ${styles.compact}`}><thead><tr><th>Jour</th><th className={styles.num}>{title}</th></tr></thead><tbody>{[...rows].reverse().map(r=><tr key={r.day}><td>{dayLabel(r.day)}</td><td className={styles.num}>{r[field]}</td></tr>)}</tbody></table></details></section>;
}
function Bars({rows,empty='Pas encore de données.'}) {
  const max=Math.max(1,...rows.map(r=>r.value));
  return rows.length?<ul className={styles.bars}>{rows.map(r=><li key={r.label}><span>{r.label} {r.hint&&<small>{r.hint}</small>}</span><strong>{nf.format(r.value)}</strong><span className={styles.track} aria-hidden="true"><span style={{width:r.value/max*100+'%'}}/></span></li>)}</ul>:<p className={styles.empty}>{empty}</p>;
}
const Kpi=({label,value,hint,tone})=><div className={styles.kpi} data-tone={tone}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>;
const sourceRows=stats=>stats.sources.map(s=>({label:s.name,value:s.visits,hint:s.channel+(s.signups?` · ${s.signups} inscription(s)`:'')}));

export function Overview({data,view,openErrors,period,open,tabTone}) {
  const {stats}=data,{revenue,funnel}=stats,lasting=`sur ${stats.days} jour${stats.days>1?'s':''}`;
  const accounts=data.users.filter(u=>!u.internal),trials=accounts.filter(u=>access(u)[1]==='info').length;
  const todo=[[view.failing.length,'paiement(s) en échec à relancer','payments'],[view.openTickets,'demande(s) de support sans réponse','support'],[openErrors,'erreur(s) ouvertes à corriger','problems'],[view.scanAlerts,'scan(s) en échec ou à vérifier sur 7 jours','scans'],[revenue.trialsEnding,'essai(s) qui se terminent dans les 3 jours','users']].filter(([n])=>n>0);
  return <section className={styles.stack}>
    <div className={styles.kpis}><Kpi tone="violet" label="Utilisateurs inscrits" value={nf.format(accounts.length)} hint={`depuis le début, ${accounts.filter(u=>u.email_verified).length} e-mail(s) confirmé(s)`}/>
      <Kpi tone="green" label="Abonnés payants" value={revenue.month+revenue.year} hint={`${revenue.month} mensuel(s), ${revenue.year} annuel(s)${revenue.leaving?`, dont ${revenue.leaving} qui part(ent)`:''}`}/><Kpi tone="amber" label="Revenu par mois" value={euro.format(revenue.monthly)} hint="estimé, avant frais et promotions"/>
      <Kpi tone="teal" label="Essais en cours" value={trials} hint={`${revenue.trialsEnding} se termine(nt) dans les 3 jours`}/></div>
    <div className={styles.threadHead}><h2>Évolution</h2>{period}</div>
    <div className={styles.kpis}><Kpi tone="blue" label={`Visiteurs ${lasting}`} value={nf.format(stats.visitors.now)} hint={trend(stats.visitors)}/><Kpi tone="violet" label={`Inscriptions ${lasting}`} value={nf.format(stats.signups.now)} hint={trend(stats.signups)}/></div>
    <div className={styles.grid2}><section className={styles.card} data-tone="red"><h2>À traiter</h2>{todo.length?<ul className={styles.todo}>{todo.map(([n,label,target])=><li key={label} data-tone={tabTone[target]}><button onClick={()=>open(target)}><strong>{n}</strong><span>{label}</span></button></li>)}</ul>:<p className={styles.empty}>Rien en attente.</p>}</section>
      <section className={styles.card} data-tone="violet"><h2>Parcours des nouveaux comptes</h2><Bars rows={funnel.map((f,i)=>({...f,hint:i?pct(f.value,funnel[0].value)+' des inscrits':lasting}))}/></section></div>
    {stats.days>2&&<div className={styles.grid2}><DayChart title="Visiteurs par jour" rows={stats.daily} field="visitors" tone="blue"/><DayChart title="Inscriptions par jour" rows={stats.daily} field="signups" tone="violet"/></div>}
    <div className={styles.grid2}><section className={styles.card} data-tone="teal"><h2>D’où ils viennent</h2><Bars rows={sourceRows(stats).slice(0,6)} empty="La mesure des sources vient de commencer."/></section>
      <section className={styles.card} data-tone="red"><h2>Dernières erreurs</h2>{view.groups.length?<ul className={styles.list}>{view.groups.slice(0,5).map(g=><li key={g.sig}><strong>{g.name}</strong>{g.status&&<code>{g.status}</code>}<span>{g.detail}</span><small>{g.count}× · {g.users.size} compte(s)</small></li>)}</ul>:<p className={styles.empty}>Rien à signaler.</p>}</section></div>
    <p className={styles.muted}>Un visiteur qui revient un autre jour est recompté : son identifiant change chaque jour. Vos comptes internes sont exclus.</p>
  </section>;
}

const vitalNames={LCP:'Affichage du contenu principal',INP:'Réaction aux clics',CLS:'Stabilité de la page',TTFB:'Réponse du serveur'},tones={bon:'ok','à améliorer':'info',mauvais:'bad'};
const vitalValue=v=>v.name==='CLS'?v.value.toLocaleString('fr-FR',{maximumFractionDigits:2}):v.value>=1000?nf.format(v.value/1000)+' s':Math.round(v.value)+' ms';
const Rating=({v})=>v?<><span className={styles.nowrap}>{vitalValue(v)}</span> <span className={`${styles.badge} ${styles[tones[v.rating]]}`}>{v.rating}</span></>:'—';

export function Seo({data,period,busy,onDisconnect}) {
  const {stats,search}=data,names=Object.keys(vitalNames),pages=[...new Set(stats.vitals.filter(v=>v.page!=='*').sort((a,b)=>b.n-a.n).map(v=>v.page))].slice(0,15);
  const find=(page,device,name)=>stats.vitals.find(v=>v.page===page&&v.device===device&&v.name===name);
  const channels=Object.entries(stats.sources.reduce((all,s)=>({...all,[s.channel]:(all[s.channel]??0)+s.visits}),{})).sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label,value}));
  return <section className={styles.stack}><div className={styles.toolbar}>{period}</div>
    <Google search={search} busy={busy} onDisconnect={onDisconnect}/>
    <p className={styles.muted}>{stats.since?`Sources, pages d’arrivée et vitesse sont mesurées depuis le ${shortDate(stats.since)}, sans cookie.`:'Sources, pages d’arrivée et vitesse : aucune mesure reçue pour l’instant.'}</p>
    <div className={styles.grid2}><section className={styles.card}><h2>Sources</h2><Bars rows={sourceRows(stats)}/></section><section className={styles.card} data-tone="blue"><h2>Pages d’arrivée</h2><Bars rows={stats.landings.map(p=>({label:p.name,value:p.visits}))}/></section></div>
    <div className={styles.grid2}><section className={styles.card} data-tone="violet"><h2>Canaux</h2><Bars rows={channels}/></section><section className={styles.card} data-tone="amber"><h2>Appareils et langues</h2><Bars rows={[...stats.devices.map(d=>({label:d.name==='mobile'?'Mobile':'Ordinateur',value:d.visits})),...stats.languages.map(l=>({label:l.name==='en'?'Pages en anglais':'Pages en français',value:l.visits}))]}/></section></div>
    <section className={styles.card}><h2>Vitesse réelle des pages</h2><p className={styles.muted}>Mesurée chez les visiteurs : 75 % des visites font au moins aussi bien. Ce sont les seuils que Google utilise.</p>
      {stats.vitals.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Où</th>{names.map(n=><th key={n}>{vitalNames[n]} ({n})</th>)}</tr></thead><tbody>
        {['mobile','ordinateur'].map(d=><tr key={d}><td><strong>{d==='mobile'?'Tout le site, mobile':'Tout le site, ordinateur'}</strong></td>{names.map(n=><td key={n}><Rating v={find('*',d,n)}/></td>)}</tr>)}
        {pages.map(p=><tr key={p}><td>{p}</td>{names.map(n=><td key={n}><Rating v={find(p,'*',n)}/></td>)}</tr>)}</tbody></table></div>:<p className={styles.empty}>Pas encore de mesure.</p>}</section>
  </section>;
}
function Google({search:g,busy,onDisconnect}) {
  if(!g.configured)return <section className={styles.card}><h2>Recherches Google</h2><p className={styles.muted}>Pour voir les requêtes et les positions ici, ajoutez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET sur le serveur.</p></section>;
  if(!g.connected)return <section className={styles.card}><h2>Recherches Google</h2><p className={styles.muted}>Connectez Search Console (lecture seule) pour voir les requêtes, les clics et les positions du site.</p><a className="button primary" href="/api/market/search/connect">Connecter Search Console</a></section>;
  const t=g.total,near=(g.queries??[]).filter(q=>q.impressions>=10&&q.position>3&&q.position<=20).sort((a,b)=>b.impressions-a.impressions).slice(0,10);
  const table=(rows,label)=><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{label}</th><th className={styles.num}>Clics</th><th className={styles.num}>Affichages</th><th className={styles.num}>Taux de clic</th><th className={styles.num}>Position</th></tr></thead><tbody>
    {rows.map(r=><tr key={r.name}><td>{r.name.replace(/^https?:\/\/[^/]+/,'')||'/'}</td><td className={styles.num}>{nf.format(r.clicks)}</td><td className={styles.num}>{nf.format(r.impressions)}</td><td className={styles.num}>{nf.format(r.ctr*100)} %</td><td className={styles.num}>{nf.format(r.position)}{r.before!=null&&<small>avant : {nf.format(r.before)}</small>}</td></tr>)}</tbody></table></div>;
  return <section className={styles.card}><div className={styles.threadHead}><h2>Recherches Google (28 jours)</h2><button className="text-button" disabled={busy} onClick={onDisconnect}>Déconnecter</button></div>
    {g.error&&<p className={styles.error} role="alert">Google : {g.error}</p>}
    {t&&<><div className={styles.kpis}><Kpi tone="blue" label="Clics" value={nf.format(t.clicks)} hint={trend({now:t.clicks,before:g.before.clicks})}/><Kpi tone="violet" label="Affichages" value={nf.format(t.impressions)} hint={trend({now:t.impressions,before:g.before.impressions})}/><Kpi tone="green" label="Taux de clic" value={nf.format(t.ctr*100)+' %'} hint={`avant : ${nf.format(g.before.ctr*100)} %`}/><Kpi tone="amber" label="Position moyenne" value={t.position?nf.format(t.position):'—'} hint={g.before.position?`avant : ${nf.format(g.before.position)}`:'pas de comparaison'}/></div>
      {near.length>0&&<><h3>À portée de la première place</h3><p className={styles.muted}>Requêtes déjà affichées entre la 4e et la 20e place : améliorer ces pages rapporte le plus vite.</p>{table(near,'Requête')}</>}
      <details className={styles.disclosure}><summary>Toutes les requêtes ({g.queries.length})</summary>{table(g.queries,'Requête')}</details><details className={styles.disclosure}><summary>Pages vues dans Google ({g.pages.length})</summary>{table(g.pages,'Page')}</details></>}
  </section>;
}

export function AiKeys({keys,origin,reload,say}) {
  const [command,setCommand]=useState(null),[busy,setBusy]=useState(false);
  async function run(task){setBusy(true);try{await task();await reload();}catch(e){say(e.message,true);}finally{setBusy(false);}}
  const create=event=>{event.preventDefault();const form=event.currentTarget,name=new FormData(form).get('name');run(async()=>{const {key}=await api('/api/admin/keys',{method:'POST',body:JSON.stringify({name})});form.reset();
    setCommand(`claude mcp add --scope user --transport http genshin-admin ${origin}/api/mcp --header "Authorization: Bearer ${key}"`);});};
  return <section className={styles.card}><h2>Accès pour une IA (MCP)</h2><p className={styles.muted}>Une clé permet à votre assistant de lire les chiffres, les comptes, les erreurs et l’activité. Il ne peut rien modifier, et ne voit ni les adresses e-mail complètes, ni les adresses IP, ni le contenu des messages. Une clé dure 90 jours et se révoque ici.</p>
    {command&&<div className={styles.keyBox} role="status"><strong>Collez cette commande dans votre terminal. La clé ne sera plus affichée.</strong><code>{command}</code>
      <div className={styles.rowActions}><button className="button primary" onClick={()=>navigator.clipboard.writeText(command).then(()=>say('Commande copiée.'),()=>say('Copie impossible : sélectionnez le texte.',true))}>Copier la commande</button><button className="button secondary" onClick={()=>setCommand(null)}>J’ai terminé</button></div></div>}
    {keys.length>0&&<ul className={styles.list}>{keys.map(k=><li key={k.id}><strong>{k.name}</strong><span>expire le {shortDate(k.expires)}</span><button className="text-button" disabled={busy} onClick={()=>confirm(`Révoquer la clé « ${k.name} » ? L’IA qui l’utilise perdra l’accès.`)&&run(()=>api('/api/admin/keys/'+k.id,{method:'DELETE'}))}>Révoquer</button><small>{k.last_used?'Utilisée le '+new Date(k.last_used).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}):'Jamais utilisée'}</small></li>)}</ul>}
    <form className={styles.keyForm} onSubmit={create}><label>Nom de la clé<input className={styles.search} name="name" required maxLength={40} placeholder="Claude sur mon Mac"/></label><button className="button primary" disabled={busy}>Créer une clé</button></form></section>;
}
