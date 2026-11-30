'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import styles from './support.module.css';
import { api, TwoFactor } from './staff';

const names={x:'X',youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',discord:'Discord',reddit:'Reddit',autre:'Autre'};
const sum=(rows,key)=>rows.reduce((total,row)=>total+(row[key]??0),0);

export default function Market() {
  const [data,setData]=useState(null),[error,setError]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null);
  const load=()=>api('/api/market').then(d=>{setData(d);setError(null);}).catch(e=>setError(e));
  useEffect(()=>{load();const params=new URLSearchParams(location.search);
    for(const name of ['youtube','instagram','x']){const result=params.get(name);if(result){say(result==='ok'?names[name]+' connecté.':names[name]+' : '+result,result!=='ok');history.replaceState(null,'','/market');}}},[]);
  function say(text,isError=false){setNotice({text,error:isError});setTimeout(()=>setNotice(null),6000);}

  const view=useMemo(()=>{
    if(!data)return null;
    const days=new Map();for(const d of data.daily){const day=days.get(d.day)??{day:d.day,clicks:0,visitors:0};day.clicks+=d.clicks;day.visitors+=d.visitors;days.set(d.day,day);}
    const daily=[...days.values()],perNetwork=data.networks.map(id=>{const links=data.links.filter(l=>l.network===id),rows=data.daily.filter(d=>d.network===id);
      return {id,links:links.length,clicks:sum(rows,'clicks'),visitors:sum(rows,'visitors'),signups:sum(links,'signups'),subscribers:sum(links,'subscribers')};}).filter(n=>n.links);
    return {daily,perNetwork,max:Math.max(1,...daily.map(d=>d.visitors))};
  },[data]);

  async function create(event) {
    event.preventDefault();const form=event.currentTarget,input=Object.fromEntries(new FormData(form));setBusy(true);
    try{const next=await api('/api/market/links',{method:'POST',body:JSON.stringify(input)});setData(d=>({...d,...next}));form.reset();say('Lien créé : '+data.origin+'/go/'+input.slug.trim().toLowerCase());}
    catch(e){say(e.message,true);}finally{setBusy(false);}
  }
  async function disconnect(name) {
    if(!confirm('Déconnecter '+names[name]+' ? Les stats ne seront plus relevées.'))return;
    setBusy(true);try{await api('/api/market/'+name+'/disconnect',{method:'POST'});await load();say(names[name]+' déconnecté.');}catch(e){say(e.message,true);}finally{setBusy(false);}
  }
  const refresh=name=>{setBusy(true);api('/api/market?refresh='+name).then(d=>{setData(d);say(d[name].error?names[name]+' : '+d[name].error:'Stats '+names[name]+' actualisées.',!!d[name].error);}).catch(e=>say(e.message,true)).finally(()=>setBusy(false));};
  const copy=url=>navigator.clipboard.writeText(url).then(()=>say('Lien copié.'),()=>say('Copie impossible : sélectionnez le lien à la main.',true));

  if(error?.twoFactor)return <TwoFactor base="/api/market" mode={error.twoFactor} onDone={load}/>;
  if(error)return <div className={styles.adminShell}><div className={styles.gate}><h1>{error.status===401?'Connectez-vous':'Accès réservé'}</h1>
    <p>{error.status===401?'Connectez-vous avec un compte de l’équipe, puis revenez sur cette page.':error.status===403?'Ce compte n’a pas accès au marketing. Son adresse e-mail (confirmée) doit figurer dans MARKETING_EMAILS ou ADMIN_EMAILS sur le serveur.':error.message}</p>
    <Link className="button primary" href="/app">Ouvrir le carnet</Link></div></div>;
  if(!data)return <div className={styles.adminShell}><p role="status">Chargement…</p></div>;

  return <div className={styles.adminShell}>
    <header className={styles.adminHeader}><div><span className="eyebrow">GENSHIN TRACKER</span><h1>Marketing</h1></div>
      <div className={styles.headerActions}><button className="button secondary" disabled={busy} onClick={()=>load().then(()=>say('Données actualisées.'))}>Actualiser</button><Link className="text-button" href="/app">Retour au carnet ↗</Link></div></header>

    <section className={styles.stack}>
      <div className={styles.kpis}>{[['Clics 30 j',sum(data.daily,'clicks'),'robots et aperçus exclus'],['Visiteurs 30 j',sum(data.daily,'visitors'),'comptés une fois par jour'],
        ['Comptes créés',sum(data.links,'signups'),'arrivés par un lien suivi'],['Abonnés',sum(data.links,'subscribers'),'abonnement payant en cours']]
        .map(([label,value,hint])=><div key={label} className={styles.kpi}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>)}</div>

      <Youtube yt={data.youtube} busy={busy} onRefresh={()=>refresh('youtube')} onDisconnect={()=>disconnect('youtube')}/>
      <Instagram ig={data.instagram} busy={busy} onRefresh={()=>refresh('instagram')} onDisconnect={()=>disconnect('instagram')}/>
      <XStats x={data.x} busy={busy} onRefresh={()=>refresh('x')} onDisconnect={()=>disconnect('x')}/>

      <section className={styles.card}><h2>Visiteurs par jour (30 j)</h2>
        {view.daily.length?<div className={styles.chart} role="img" aria-label="Visiteurs venus des liens suivis, par jour">{view.daily.map(d=><div key={d.day} className={styles.bar} title={`${d.day} : ${d.visitors} visiteur(s), ${d.clicks} clic(s)`}><span style={{height:`${d.visitors/view.max*100}%`}}/></div>)}</div>
          :<p className={styles.empty}>Aucun clic pour l’instant. Créez un lien ci-dessous et mettez-le dans une bio ou un post.</p>}</section>

      {view.perNetwork.length>0&&<section className={styles.card}><h2>Par réseau</h2><div className={styles.tableWrap}><table className={styles.table}>
        <thead><tr><th>Réseau</th><th>Liens</th><th>Clics 30 j</th><th>Visiteurs 30 j</th><th>Comptes créés</th><th>Abonnés</th></tr></thead>
        <tbody>{view.perNetwork.map(n=><tr key={n.id}><td><strong>{names[n.id]}</strong></td><td>{n.links}</td><td>{n.clicks}</td><td>{n.visitors}</td><td>{n.signups}</td><td>{n.subscribers}</td></tr>)}</tbody></table></div></section>}

      <section className={styles.card}><h2>Liens suivis</h2>
        {data.links.length?<div className={styles.tableWrap}><table className={styles.table}>
          <thead><tr><th>Lien</th><th>Réseau</th><th>Clics</th><th>Visiteurs</th><th>Comptes</th><th>Abonnés</th><th><span className="sr-only">Copier</span></th></tr></thead>
          <tbody>{data.links.map(l=>{const url=data.origin+'/go/'+l.slug;return <tr key={l.slug}>
            <td><strong>{l.label||l.slug}</strong><small><code>{url}</code></small><small>Vers {l.target}</small></td><td>{names[l.network]??l.network}</td>
            <td>{l.clicks}</td><td>{l.visitors}</td><td>{l.signups}</td><td>{l.subscribers}</td>
            <td><button className="button secondary" onClick={()=>copy(url)}>Copier</button></td></tr>;})}</tbody></table></div>
          :<p className={styles.empty}>Aucun lien pour l’instant.</p>}</section>

      <section className={styles.card}><h2>Nouveau lien</h2>
        <p className={styles.muted}>Un lien par endroit (bio YouTube, post X du jour…) pour savoir ce qui ramène du monde. Un lien publié ne se supprime pas : il continuerait de marcher dans les anciens posts.</p>
        <form className={`${styles.form} ${styles.fields}`} onSubmit={create}>
          <label>Nom du lien (dans l’adresse)<input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,39}" placeholder="yt-bio" autoComplete="off"/><small>Lettres minuscules, chiffres et tirets. Donnera {data.origin}/go/…</small></label>
          <label>Réseau<select name="network" required defaultValue="">
            <option value="" disabled>Choisir…</option>{data.networks.map(id=><option key={id} value={id}>{names[id]??id}</option>)}</select></label>
          <label>Description (facultatif)<input name="label" maxLength={80} placeholder="Bio de la chaîne YouTube"/></label>
          <label>Page de destination<input name="target" defaultValue="/" required/><small>Une page du site : / pour l’accueil, /app pour le carnet.</small></label>
          <button className="button primary" disabled={busy}>{busy?'Création…':'Créer le lien'}</button>
        </form></section>
    </section>
    {notice&&<div className={`toast ${notice.error?'error':''}`} role="status" aria-live="polite">{notice.text}</div>}
  </div>;
}

const number=n=>Number(n??0).toLocaleString('fr-FR');
function Youtube({yt,busy,onRefresh,onDisconnect}) {
  if(!yt?.configured)return <section className={styles.card}><h2>YouTube</h2><p className={styles.muted}>Pas encore configuré : il faut un identifiant OAuth Google sur le serveur (GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET).</p></section>;
  if(!yt.connected)return <section className={styles.card}><h2>YouTube</h2><p className={styles.muted}>Connectez la chaîne pour voir les vues, la durée de visionnage et les abonnés. L’accès demandé est en lecture seule : le site ne peut rien publier ni modifier.</p>
    <a className="button primary" href="/api/market/youtube/connect">Connecter la chaîne YouTube</a></section>;
  const daily=yt.daily??[],max=Math.max(1,...daily.map(d=>d.views)),total=key=>daily.reduce((a,d)=>a+(d[key]??0),0);
  return <section className={styles.card}><h2>YouTube · {yt.channel}</h2>
    {yt.error&&<p className={styles.warning} role="status">Dernière mise à jour impossible : {yt.error}{yt.updated?' Chiffres du '+new Date(yt.updated).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})+'.':''}</p>}
    {yt.totals&&<div className={styles.kpis}>{[['Abonnés',number(yt.totals.subscribers),`${total('subscribersGained')-total('subscribersLost')>=0?'+':''}${total('subscribersGained')-total('subscribersLost')} sur 30 j`],
      ['Vues 30 j',number(total('views')),`${number(yt.totals.views)} au total`],['Heures vues 30 j',number(Math.round(total('estimatedMinutesWatched')/60)),`${yt.totals.videos} vidéos`],
      ...(yt.reach?[['Impressions 30 j',number(yt.reach.impressions),`${Number(yt.reach.ctr??0).toFixed(1)} % de clics`]]:[])]
      .map(([label,value,hint])=><div key={label} className={styles.kpi}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>)}</div>}
    {daily.length>0&&<><h3>Vues par jour</h3><div className={styles.chart} role="img" aria-label="Vues YouTube par jour sur 30 jours">{daily.map(d=><div key={d.day} className={styles.bar} title={`${d.day} : ${d.views} vue(s), +${d.subscribersGained} abonné(s)`}><span style={{height:`${d.views/max*100}%`}}/></div>)}</div>
      <p className={styles.legend}>YouTube publie ses chiffres avec 2 à 3 jours de retard.</p></>}
    {yt.top?.length>0&&<><h3>Vidéos les plus vues (30 j)</h3><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Vidéo</th><th>Vues</th><th>Heures vues</th></tr></thead>
      <tbody>{yt.top.map(v=><tr key={v.id}><td><a href={'https://www.youtube.com/watch?v='+encodeURIComponent(v.id)} target="_blank" rel="noreferrer">{v.title} ↗</a></td><td>{number(v.views)}</td><td>{number(Math.round(v.minutes/60))}</td></tr>)}</tbody></table></div></>}
    <div className={styles.headerActions}><button className="button secondary" disabled={busy} onClick={onRefresh}>Actualiser YouTube</button><button className="text-button" disabled={busy} onClick={onDisconnect}>Déconnecter la chaîne</button></div>
  </section>;
}

function Instagram({ig,busy,onRefresh,onDisconnect}) {
  if(!ig?.configured)return <section className={styles.card}><h2>Instagram</h2><p className={styles.muted}>Pas encore configuré : il faut une app Meta sur le serveur (INSTAGRAM_APP_ID et INSTAGRAM_APP_SECRET).</p></section>;
  if(!ig.connected)return <section className={styles.card}><h2>Instagram</h2><p className={styles.muted}>Connectez le compte Instagram (professionnel ou créateur) pour voir les vues, la portée et les abonnés. L’accès demandé est en lecture seule.</p>
    <a className="button primary" href="/api/market/instagram/connect">Connecter Instagram</a></section>;
  const daily=ig.daily??[],max=Math.max(1,...daily.map(d=>d.reach)),t=ig.totals??{},value=v=>v==null?'—':number(v);
  return <section className={styles.card}><h2>Instagram · @{ig.username}</h2>
    {ig.error&&<p className={styles.warning} role="status">Dernière mise à jour impossible : {ig.error}{ig.updated?' Chiffres du '+new Date(ig.updated).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})+'.':''}</p>}
    {ig.updated&&<div className={styles.kpis}>{[['Abonnés',number(ig.followers),`${ig.posts} publications`],['Vues 30 j',value(t.views),`portée : ${value(t.reach)} comptes`],
      ['Visites du profil 30 j',value(t.profile_views),`clics sur le lien : ${value(t.website_clicks)}`],['Interactions 30 j',value(t.total_interactions),`${value(t.accounts_engaged)} comptes engagés`]]
      .map(([label,v,hint])=><div key={label} className={styles.kpi}><span>{label}</span><strong>{v}</strong><small>{hint}</small></div>)}</div>}
    {Object.values(t).some(v=>v==null)&&<p className={styles.legend}>« — » : Instagram ne fournit pas ce chiffre pour l’instant (souvent sous 100 abonnés).</p>}
    {daily.length>0&&<><h3>Portée par jour</h3><div className={styles.chart} role="img" aria-label="Portée Instagram par jour sur 30 jours">{daily.map(d=><div key={d.day} className={styles.bar} title={`${d.day} : ${d.reach} compte(s) touché(s)`}><span style={{height:`${d.reach/max*100}%`}}/></div>)}</div></>}
    {ig.recent?.length>0&&<><h3>Dernières publications</h3><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Publication</th><th>Vues</th><th>Portée</th><th>J’aime</th><th>Commentaires</th></tr></thead>
      <tbody>{ig.recent.map(m=><tr key={m.id}><td><a href={m.url} target="_blank" rel="noreferrer">{m.caption||'(sans légende)'} ↗</a><small>{new Date(m.at).toLocaleDateString('fr-FR')}</small></td><td>{value(m.views)}</td><td>{value(m.reach)}</td><td>{number(m.likes)}</td><td>{number(m.comments)}</td></tr>)}</tbody></table></div></>}
    <div className={styles.headerActions}><button className="button secondary" disabled={busy} onClick={onRefresh}>Actualiser Instagram</button><button className="text-button" disabled={busy} onClick={onDisconnect}>Déconnecter</button></div>
  </section>;
}

function XStats({x,busy,onRefresh,onDisconnect}) {
  if(!x?.configured)return <section className={styles.card}><h2>X</h2><p className={styles.muted}>Pas encore configuré : il faut une app X sur le serveur (X_CLIENT_ID et X_CLIENT_SECRET).</p></section>;
  if(!x.connected)return <section className={styles.card}><h2>X</h2><p className={styles.muted}>Connectez le compte X pour voir les abonnés et les impressions de vos derniers posts. L’accès demandé est en lecture seule. L’API d’X est payante à l’usage : les chiffres sont relus deux fois par jour au plus.</p>
    <a className="button primary" href="/api/market/x/connect">Connecter X</a></section>;
  const recent=x.recent??[],sum=key=>recent.reduce((a,p)=>a+(p[key]??0),0),value=v=>v==null?'—':number(v),history=x.history??[],max=Math.max(1,...history.map(h=>h.followers));
  const first=history[0]?.followers,diff=first==null?null:x.followers-first;
  return <section className={styles.card}><h2>X · @{x.username}</h2>
    {x.error&&<p className={styles.warning} role="status">Dernière mise à jour impossible : {x.error}{x.updated?' Chiffres du '+new Date(x.updated).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})+'.':''}</p>}
    {x.updated&&<div className={styles.kpis}>{[['Abonnés',number(x.followers),diff==null||history.length<2?`${number(x.posts)} posts`:`${diff>=0?'+':''}${diff} depuis le ${new Date(history[0].day).toLocaleDateString('fr-FR')}`],
      ['Impressions',number(sum('impressions')),`sur les ${recent.length} derniers posts`],['Clics sur le lien',value(recent.some(p=>p.linkClicks!=null)?sum('linkClicks'):null),'posts de moins de 30 j'],
      ['Interactions',number(sum('likes')+sum('reposts')+sum('replies')),'j’aime, reposts et réponses']]
      .map(([label,v,hint])=><div key={label} className={styles.kpi}><span>{label}</span><strong>{v}</strong><small>{hint}</small></div>)}</div>}
    {history.length>1&&<><h3>Abonnés jour par jour</h3><div className={styles.chart} role="img" aria-label="Abonnés X relevés chaque jour">{history.map(h=><div key={h.day} className={styles.bar} title={`${h.day} : ${h.followers} abonné(s)`}><span style={{height:`${h.followers/max*100}%`}}/></div>)}</div>
      <p className={styles.legend}>Relevé une fois par jour depuis la connexion du compte.</p></>}
    {recent.length>0&&<><h3>Derniers posts</h3><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Post</th><th>Impressions</th><th>Clics lien</th><th>J’aime</th><th>Reposts</th><th>Réponses</th></tr></thead>
      <tbody>{recent.map(p=><tr key={p.id}><td><a href={'https://x.com/i/status/'+encodeURIComponent(p.id)} target="_blank" rel="noreferrer">{p.text} ↗</a><small>{new Date(p.at).toLocaleDateString('fr-FR')}</small></td><td>{value(p.impressions)}</td><td>{value(p.linkClicks)}</td><td>{number(p.likes)}</td><td>{number(p.reposts)}</td><td>{number(p.replies)}</td></tr>)}</tbody></table></div></>}
    <div className={styles.headerActions}><button className="button secondary" disabled={busy} onClick={onRefresh}>Actualiser X</button><button className="text-button" disabled={busy} onClick={onDisconnect}>Déconnecter</button></div>
  </section>;
}
