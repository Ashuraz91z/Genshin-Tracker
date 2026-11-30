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
  useEffect(()=>{load();},[]);
  const say=(text,isError=false)=>{setNotice({text,error:isError});setTimeout(()=>setNotice(null),4000);};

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
