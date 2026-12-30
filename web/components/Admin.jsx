'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import styles from './support.module.css';
import { api, TwoFactor } from './staff';
import { suspect, toCsv } from './activity.mjs';
import Icon from './Icon';

import { access, failingPayment as bad, groupErrors, periods } from './activity.mjs';
import { AiKeys, Overview, Seo } from './AdminStats';

const day=864e5;
const when=value=>value?new Date(value).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}):'—';
const ago=value=>{if(!value)return 'jamais';const m=Math.round((Date.now()-new Date(value))/6e4);return m<60?`il y a ${Math.max(m,1)} min`:m<1440?`il y a ${Math.round(m/60)} h`:`il y a ${Math.round(m/1440)} j`;};
const kindLabel={page:'Page',click:'Bouton',api:'Action serveur',error:'Navigateur (non vérifié)',admin:'Admin'};
const statusLabel={open:'À traiter',answered:'Répondu',closed:'Fermé'};
const kindTone={page:'blue',click:'violet',api:'teal',error:'red',admin:'amber'};
const scanLabel={bad:'Échec',info:'À vérifier',ok:'Réussi'},categoryLabel={characters:'Personnages',weapons:'Armes',artifacts:'Artéfacts',materials:'Matériaux'};
const mailLabel={sent:'Envoyé',failed:'Échec',off:'Non envoyé'};
const fileSize=n=>n>=1e9?(n/1e9).toFixed(1).replace('.',',')+' Go':Math.max(1,Math.round(n/1e6))+' Mo';
const tabs=[['overview','Vue d’ensemble','dashboard','blue'],['seo','Trafic et SEO','eye','teal'],['users','Utilisateurs','users','violet'],['scans','Scans','refresh','green'],['mails','E-mails','mail','pink'],['payments','Paiements','lock','amber'],['problems','Problèmes','info','red'],['activity','Activité','monitor','blue'],['support','Support','bulb','pink'],['settings','Accès et journal','clock','teal']];
const tabTone=Object.fromEntries(tabs.map(([id,,,tone])=>[id,tone]));
const moved={usage:'seo',audit:'settings'}; // old bookmarks

export default function Admin() {
  const [data,setData]=useState(null),[error,setError]=useState(null),[tab,setTab]=useState('overview'),[query,setQuery]=useState(''),[filter,setFilter]=useState('all');
  const [ticketId,setTicketId]=useState(null),[ticket,setTicket]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null),[usageKind,setUsageKind]=useState('click'),[activityKind,setActivityKind]=useState('all'),[actor,setActor]=useState(''),[live,setLive]=useState(false),[internalOn,setInternalOn]=useState(false),[days,setDays]=useState(30),[sort,setSort]=useState('new'),[scanLevel,setScanLevel]=useState('all');
  const load=(period=days)=>api('/api/admin?days='+period).then(d=>{setData(d);setError(null);}).catch(e=>setError(e));
  useEffect(()=>{
    load();try{setInternalOn(localStorage.getItem('gt_internal')==='1');}catch{}const params=new URLSearchParams(location.search),id=params.get('ticket'),hash=location.hash.slice(1);
    if(id){setTab('support');setTicketId(id);}else if(moved[hash]||tabs.some(([t])=>t===hash))setTab(moved[hash]??hash);
    const google=params.get('search');if(google){setTab('seo');say(google==='ok'?'Search Console connecté.':'Search Console : '+google,google!=='ok');history.replaceState(null,'','/admin#seo');}
  },[]);
  useEffect(()=>{if(ticketId)api('/api/admin/tickets/'+encodeURIComponent(ticketId)).then(setTicket).catch(e=>say(e.message,true));else setTicket(null);},[ticketId]);
  // ponytail: live view reloads the whole overview; a dedicated /api/admin/activity?since= endpoint if it gets heavy.
  useEffect(()=>{if(!live||tab!=='activity')return;const t=setInterval(()=>load(),5000);return()=>clearInterval(t);},[live,tab,days]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(null),5000);return()=>clearTimeout(t);},[notice]);
  const say=(text,isError=false)=>setNotice({text,error:isError});
  async function fixError(g,fixed) {
    setBusy(true);
    try{await api('/api/admin/errors',{method:'POST',body:JSON.stringify({sig:g.sig,fixed})});await load();say(fixed?'Marquée comme corrigée. Si elle revient, elle sera signalée.':'Erreur rouverte.');}
    catch(e){say(e.message,true);}finally{setBusy(false);}
  }
  async function dropCaptures(c) {
    if(!confirm(`Supprimer définitivement les captures de « ${c.user??'compte supprimé'} » ?`))return;
    setBusy(true);
    try{await api('/api/admin/captures/'+c.id,{method:'DELETE'});await load();say('Captures supprimées.');}
    catch(e){say(e.message,true);}finally{setBusy(false);}
  }
  const toggleInternal=()=>{const next=!internalOn;try{if(next)localStorage.setItem('gt_internal','1');else localStorage.removeItem('gt_internal');}catch{}setInternalOn(next);say(next?'Ce navigateur n’est plus compté.':'Ce navigateur est de nouveau compté.');};
  const open=next=>{setTab(next);history.replaceState(null,'',location.pathname+'#'+next);};
  async function act(user,action,extra={}) {
    if(action==='delete'&&!confirm(`Supprimer définitivement le compte « ${user.name} » et toutes ses données ? Un abonnement Stripe éventuel n’est pas résilié automatiquement.`))return;
    if(action==='disable'&&!confirm(`Suspendre « ${user.name} » ? Ses sessions et son PC seront déconnectés.`))return;
    setBusy(true);
    try{await api('/api/admin/users/'+encodeURIComponent(user.id),{method:'POST',body:JSON.stringify({action,...extra})});await load();say('C’est fait.');}
    catch(e){say(e.message,true);}finally{setBusy(false);}
  }
  async function updateTicket(payload,form) {
    setBusy(true);
    try{setTicket(await api('/api/admin/tickets/'+encodeURIComponent(ticketId),{method:'POST',body:JSON.stringify(payload)}));form?.reset();await load();say(payload.body?'Réponse envoyée'+(data.mail?' par e-mail.':' (SMTP non configuré : visible seulement sur le site).'):'Statut mis à jour.');}
    catch(e){say(e.message,true);}finally{setBusy(false);}
  }

  const view=useMemo(()=>{
    if(!data)return null;
    const users=data.users,byId=Object.fromEntries(users.map(u=>[u.id,u]));
    // Newest first: the first Kamera scan met for an account is its latest.
    const lastScan={};for(const s of data.scans)if(s.device!=='Import manuel')lastScan[s.user_id]??=s;
    return {byId,lastScan,scanAlerts:data.scans.filter(s=>s.level!=='ok'&&Date.now()-new Date(s.received)<7*day).length,
      failing:users.filter(u=>bad.includes(u.sub_status)),expired:users.filter(u=>access(u)[0]==='Sans accès'&&!u.sub_status),
      groups:groupErrors(data.errors,data.fixes),openTickets:data.tickets.filter(t=>t.status==='open').length};
  },[data]);

  if(error?.twoFactor)return <TwoFactor base="/api/admin" mode={error.twoFactor} onDone={()=>load()}/>;
  if(error)return <div className={styles.adminShell}><div className={styles.gate}><h1>{error.status===401?'Connectez-vous':'Accès réservé'}</h1>
    <p>{error.status===401?'Connectez-vous avec le compte administrateur, puis revenez sur cette page.':error.status===403?'Ce compte n’est pas administrateur. Ajoutez son adresse e-mail (confirmée) à la variable ADMIN_EMAILS du serveur.':error.message}</p>
    <Link className="button primary" href="/app">Ouvrir le carnet</Link></div></div>;
  if(!data)return <div className={styles.adminShell}><p role="status">Chargement du panel…</p></div>;

  const q=query.trim().toLocaleLowerCase('fr'),match=(...values)=>!q||values.some(v=>String(v??'').toLocaleLowerCase('fr').includes(q));
  const users=data.users.filter(u=>match(u.name,u.email)&&(filter==='all'||(filter==='problems'?u.problems>0||bad.includes(u.sub_status):filter==='unverified'?u.email&&!u.email_verified:filter==='scan'?['bad','info'].includes(view.lastScan[u.id]?.level):filter==='inactive'?!u.scans&&!u.imports&&!u.devices:access(u)[1]===filter)))
    .sort({new:(a,b)=>b.created.localeCompare(a.created),seen:(a,b)=>(b.last_seen??0)-(a.last_seen??0),problems:(a,b)=>b.problems-a.problems,scans:(a,b)=>b.scans+b.imports-a.scans-a.imports}[sort]);
  const openErrors=view.groups.filter(g=>g.state!=='fixed').length,pickDays=value=>{setDays(value);load(value);};
  const period=<div className={styles.segmented} role="radiogroup" aria-label="Période">{periods.map(n=><button key={n} role="radio" aria-checked={days===n} onClick={()=>pickDays(n)}>{n} jour{n>1&&'s'}</button>)}</div>;
  const search=<input type="search" className={styles.search} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Filtrer par pseudo ou e-mail…" aria-label="Filtrer par pseudo ou e-mail"/>;
  const Status=({u})=>{const [label,tone]=access(u);return <><span className={`${styles.badge} ${styles[tone]}`}>{label}</span>{!u.scans&&!u.imports&&!u.devices&&<span className={`${styles.badge} ${styles.muted}`} title={u.nudged_at?'Relancé par e-mail le '+new Date(u.nudged_at).toLocaleDateString('fr-FR'):'Aucun PC relié, ni scan ni import'}>{u.nudged_at?'Inactif · relancé':'Inactif'}</span>}{u.shared_uid&&<span className={`${styles.badge} ${styles.bad}`} title={'UID déjà relié à un autre compte : '+u.shared_uid}>UID partagé</span>}</>;};

  return <div className={`app-shell ${styles.tones}`}><aside className={`sidebar ${styles.adminSide}`}>
    <Link className="brand" href="/app"><img src="/assets/mark.svg" width="38" height="38" alt=""/><span>GENSHIN<span className="brand-small">TRACKER</span></span></Link>
    <div className="sidebar-label">ADMINISTRATION</div>
    <nav aria-label="Rubriques">{tabs.map(([id,label,icon,tone])=><button key={id} data-tone={tone} className={`nav-item ${styles.navButton} ${tab===id?'active':''}`} aria-current={tab===id?'page':undefined} onClick={()=>open(id)}><Icon name={icon}/>{label}
      {id==='payments'&&view.failing.length>0&&<span className={styles.count}>{view.failing.length}</span>}{id==='support'&&view.openTickets>0&&<span className={styles.count}>{view.openTickets}</span>}{id==='scans'&&view.scanAlerts>0&&<span className={styles.count}>{view.scanAlerts}</span>}{id==='problems'&&openErrors>0&&<span className={styles.count}>{openErrors}</span>}</button>)}</nav>
    <div className={styles.sideLinks}><Link className="text-button" href="/market">Marketing ↗</Link><Link className="text-button" href="/app">Retour au carnet ↗</Link></div></aside>
  <div className="workspace"><header className="topbar"><div className="breadcrumb">Administration <span>/</span><strong>{tabs.find(([id])=>id===tab)[1]}</strong></div>
    <div className="top-actions"><button className="button secondary" disabled={busy} onClick={()=>load().then(()=>say('Données actualisées.'))}><Icon name="refresh"/>Actualiser</button></div></header>
  <main className={styles.adminMain} data-tone={tabTone[tab]}>
    {(!data.stripe||data.stripeError||!data.mail)&&<p className={styles.warning} role="status">{!data.stripe&&'Stripe non configuré : les paiements ne sont pas suivis. '}{data.stripeError&&'Stripe : '+data.stripeError+' '}{!data.mail&&'SMTP non configuré : les réponses au support ne partent pas par e-mail.'}</p>}

    {tab==='overview'&&<Overview data={data} view={view} openErrors={openErrors} period={period} open={open} tabTone={tabTone}/>}
    {tab==='seo'&&<><Seo data={data} period={period} busy={busy} onDisconnect={async()=>{if(!confirm('Déconnecter Search Console ?'))return;setBusy(true);try{await api('/api/market/search/disconnect',{method:'POST',body:'{}'});await load();}catch(e){say(e.message,true);}finally{setBusy(false);}}}/>
      <section className={styles.card}><div className={styles.threadHead}><h2>Ce qui est utilisé sur le site (30 j)</h2><div className={styles.segmented} role="radiogroup" aria-label="Type">{['click','page','api'].map(k=><button key={k} role="radio" aria-checked={usageKind===k} onClick={()=>setUsageKind(k)}>{{click:'Boutons',page:'Pages',api:'Fonctions'}[k]}</button>)}</div></div>
        {(()=>{const rows=data.usage.filter(u=>u.kind===usageKind),max=Math.max(1,...rows.map(r=>r.count));return rows.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Nom</th><th>Utilisations</th><th>Utilisateurs</th><th>Dernière</th></tr></thead><tbody>
          {rows.map(r=><tr key={r.name}><td>{r.name}</td><td><span className={styles.meter}><span style={{width:`${r.count/max*100}%`}}/></span>{r.count}</td><td>{r.users}</td><td>{ago(r.last)}</td></tr>)}</tbody></table></div>:<p className={styles.empty}>Pas encore de données.</p>;})()}</section></>}

    {tab==='users'&&<section className={styles.stack}><div className={styles.toolbar}>{search}
      <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filtrer les comptes"><option value="all">Tous ({data.users.length})</option><option value="ok">Abonnés</option><option value="info">En essai</option><option value="muted">Sans accès</option><option value="bad">Suspendus ou en échec</option><option value="problems">Avec problèmes</option><option value="scan">Dernier scan à vérifier</option><option value="unverified">E-mail non confirmé</option><option value="inactive">Inscrits inactifs</option></select>
      <select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Trier les comptes"><option value="new">Plus récents</option><option value="seen">Dernière activité</option><option value="scans">Plus de scans</option><option value="problems">Plus de problèmes</option></select></div>
      <div className={styles.tableWrap}><table className={`${styles.table} ${styles.cards}`}><thead><tr><th>Compte</th><th>Accès</th><th>Kamera</th><th>Activité</th><th>Problèmes 7 j</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
        {users.map(u=><tr key={u.id}><td><strong>{u.name}</strong><small>{u.email??'sans e-mail'}</small>{u.email&&<span className={`${styles.badge} ${u.email_verified?styles.ok:styles.bad}`}>{u.email_verified?'E-mail confirmé':'E-mail non confirmé'}</span>}{u.internal&&<span className={`${styles.badge} ${styles.muted}`}>Interne</span>}<small>Inscrit le {when(u.created)}{(u.ref||u.source)&&<> · via {u.ref?'/go/'+u.ref:u.source}</>}</small></td>
          <td data-label="Accès"><Status u={u}/>{u.sub_until&&<small>Échéance {when(u.sub_until)}</small>}</td>
          <td data-label="Kamera">{u.devices} PC · {u.scans} scan(s) Kamera<small>Dernier : {ago(u.last_scan)}</small>{view.lastScan[u.id]&&<button className={`${styles.badge} ${styles[view.lastScan[u.id].level]}`} title={view.lastScan[u.id].issues.join(' · ')||undefined} onClick={()=>{setQuery(u.name);setScanLevel('all');open('scans');}}>{scanLabel[view.lastScan[u.id].level]} — voir</button>}{u.imports>0&&<small>{u.imports} import(s) manuel(s) · dernier : {ago(u.last_import)}</small>}</td><td data-label="Activité">{ago(u.last_seen)}</td>
          <td data-label="Problèmes 7 j">{u.problems>0?<button className={`${styles.badge} ${styles.bad}`} onClick={()=>{setQuery(u.name);open('problems');}}>{u.problems} — voir</button>:<span className={styles.muted}>0</span>}</td>
          <td><details className={styles.menu} name="user-menu"><summary>Gérer</summary><div>
            <form className={styles.grant} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act(u,'extend',{months:Number(f.get('n'))});}}>
              <label>Offrir un accès gratuit (en mois)<input name="n" type="number" min="1" max="120" defaultValue="1" required/></label>
              <button disabled={busy}>Offrir</button></form>
            {u.stripe_customer&&<><button disabled={busy} onClick={()=>act(u,'billing')}>Revérifier sur Stripe</button><a href={'https://dashboard.stripe.com/customers/'+encodeURIComponent(u.stripe_customer)} target="_blank" rel="noreferrer">Ouvrir dans Stripe ↗</a></>}
            {u.email&&!u.email_verified&&<button disabled={busy} onClick={()=>act(u,'verify')}>Marquer l’e-mail comme confirmé</button>}
            <button onClick={()=>{setActor('u:'+u.id);setQuery('');open('activity');}}>Voir son activité</button><button disabled={busy} onClick={()=>act(u,'logout')}>Fermer ses sessions</button>
            {u.disabled?<button disabled={busy} onClick={()=>act(u,'enable')}>Réactiver le compte</button>:<button disabled={busy} className={styles.danger} onClick={()=>act(u,'disable')}>Suspendre le compte</button>}
            <button disabled={busy} className={styles.danger} onClick={()=>act(u,'delete')}>Supprimer le compte</button></div></details></td></tr>)}
      </tbody></table>{!users.length&&<p className={styles.empty}>Aucun compte ne correspond.</p>}</div></section>}

    {tab==='payments'&&<section className={styles.stack}>
      <section className={styles.card}><h2>Paiements en échec</h2><p className={styles.muted}>Abonnements Stripe impayés ou incomplets, revérifiés à chaque ouverture du panel.</p>
        {view.failing.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Compte</th><th>Statut Stripe</th><th>Formule</th><th>Échéance</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {view.failing.map(u=><tr key={u.id}><td><strong>{u.name}</strong><small>{u.email}</small></td><td><span className={`${styles.badge} ${styles.bad}`}>{{past_due:'En retard',unpaid:'Impayé',incomplete:'Incomplet'}[u.sub_status]}</span></td><td>{u.sub_plan==='year'?'Annuelle':'Mensuelle'}</td><td>{when(u.sub_until)}</td>
            <td className={styles.rowActions}><button className="text-button" disabled={busy} onClick={()=>act(u,'billing')}>Revérifier</button>{u.stripe_customer&&<a className="text-button" href={'https://dashboard.stripe.com/customers/'+encodeURIComponent(u.stripe_customer)} target="_blank" rel="noreferrer">Stripe ↗</a>}{u.email&&<a className="text-button" href={'mailto:'+u.email}>Écrire</a>}</td></tr>)}</tbody></table></div>
          :<p className={styles.empty}>Aucun paiement en échec.</p>}</section>
      <section className={styles.card}><h2>Essais terminés sans abonnement</h2>{view.expired.length?<ul className={styles.list}>{view.expired.map(u=><li key={u.id}><strong>{u.name}</strong><span>{u.email}</span><small>Essai fini le {when(u.trial_ends)} · vu {ago(u.last_seen)}</small></li>)}</ul>:<p className={styles.empty}>Aucun.</p>}</section>
    </section>}

    {tab==='problems'&&<section className={styles.stack}><div className={styles.toolbar}>{search}</div>
      <section className={styles.card}><h2>Erreurs des 30 derniers jours</h2><p className={styles.muted}>Actions refusées ou en échec côté serveur (dont imports et synchronisations), et erreurs JavaScript dans les navigateurs. Les mauvais mots de passe ne sont pas comptés. Vos propres tests sont exclus.</p>
        {(()=>{const groups=view.groups.filter(g=>match(...g.users,g.name,g.detail));return groups.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Où</th><th>Erreur</th><th>Fois</th><th>Qui</th><th>Première</th><th>Dernière</th><th>Statut</th></tr></thead><tbody>
          {groups.map((g,i)=><tr key={i}><td><span className={styles.badge} data-tone={kindTone[g.kind]}>{kindLabel[g.kind]}</span><small>{g.name}</small></td><td>{g.status&&<code>{g.status}</code>} {g.detail??'—'}</td><td>{g.count}</td><td className={styles.nowrap}>{[...g.users].join(', ')||'visiteur'}</td><td className={styles.nowrap}>{when(g.first)}</td><td className={styles.nowrap}>{ago(g.last)}</td>
            <td><span className={`${styles.badge} ${g.state==='fixed'?styles.ok:styles.bad}`}>{{open:'Ouverte',fixed:'Corrigée',back:'Réapparue'}[g.state]}</span><br/><button className="text-button" disabled={busy} onClick={()=>fixError(g,g.state!=='fixed')}>{g.state==='fixed'?'Rouvrir':'Marquer corrigée'}</button></td></tr>)}</tbody></table></div>:<p className={styles.empty}>Rien à signaler.</p>;})()}</section>
    </section>}

    {tab==='scans'&&(()=>{
      const found=data.scans.filter(s=>match(s.user)),rows=found.filter(s=>scanLevel==='all'||s.level===scanLevel);
      return <section className={styles.stack}><div className={styles.toolbar}>{search}
        <div className={styles.segmented} role="radiogroup" aria-label="Résultat du scan">{['all','bad','info','ok'].map(k=><button key={k} role="radio" aria-checked={scanLevel===k} onClick={()=>setScanLevel(k)}>{k==='all'?'Tous':scanLabel[k]} ({k==='all'?found.length:found.filter(s=>s.level===k).length})</button>)}</div></div>
      {data.captures.length>0&&<section className={styles.card}><h2>Captures envoyées par les joueurs</h2><p className={styles.muted}>Images du jeu envoyées avec l’accord du joueur après un scan difficile, et gros fichiers joints à une demande d’aide. Téléchargez-les : elles sont effacées du site {data.captureDays} jours après l’envoi.</p>
        <div className={styles.tableWrap}><table className={`${styles.table} ${styles.cards}`}><thead><tr><th>Compte</th><th>Envoi</th><th>Taille</th><th>Scan</th><th>Actions</th></tr></thead><tbody>
          {data.captures.filter(c=>match(c.user)).map(c=><tr key={c.id}><td data-label="Compte">{c.user??'compte supprimé'}</td><td data-label="Envoi"><div>{ago(c.created)}<small>{when(c.created)}</small></div></td>
            <td data-label="Taille"><div>{fileSize(c.size)}{!c.completed&&<small>Envoi en cours</small>}</div></td>
            <td data-label="Scan"><div>{c.errors!=null&&<div>{c.errors} erreur(s)</div>}<small>{[c.kamera&&'Kamera '+c.kamera,c.resolution,c.language].filter(Boolean).join(' · ')}</small></div></td>
            <td data-label="Actions"><div>{c.completed&&<a className="text-button" href={'/api/admin/captures/'+c.id} download>Télécharger</a>} <button className="text-button" disabled={busy} onClick={()=>dropCaptures(c)}>Supprimer</button></div></td></tr>)}</tbody></table></div></section>}
      <section className={styles.card}><h2>Scans des joueurs</h2><p className={styles.muted}>Les 300 derniers relevés reçus. Échec : le scan a planté ou une catégorie demandée est revenue vide. À vérifier : reçu, mais avec des erreurs de lecture ou un arrêt en cours de route. Un scan qui n’a jamais atteint le site n’apparaît pas ici ; un envoi refusé est dans Problèmes.</p>
        {rows.length?<div className={styles.tableWrap}><table className={`${styles.table} ${styles.cards}`}><thead><tr><th>Résultat</th><th>Reçu</th><th>Compte</th><th>Contenu lu</th><th>Problèmes</th></tr></thead><tbody>
          {rows.map((s,i)=><tr key={i}><td data-label="Résultat"><span className={`${styles.badge} ${styles[s.level]}`}>{scanLabel[s.level]}</span></td><td data-label="Reçu"><div>{ago(s.received)}<small>{when(s.received)}</small></div></td>
            <td data-label="Compte"><div>{s.user?<button className="text-button" onClick={()=>setQuery(s.user)}>{s.user}</button>:'compte supprimé'}<small>{s.device==='Import manuel'?s.device:'Kamera'}</small></div></td>
            <td data-label="Contenu lu"><div>{Object.entries(s.counts).map(([k,v])=><div key={k} className={v?undefined:styles.muted}>{categoryLabel[k]??k} : {v}{s.expected[k]!=null&&s.expected[k]!==v&&` sur ${s.expected[k]} en jeu`}</div>)}</div></td>
            <td data-label="Problèmes"><div>{s.issues.length?s.issues.map(issue=><div key={issue}>{issue}</div>):<span className={styles.muted}>Aucun</span>}{s.setup&&<small>{s.setup}</small>}{s.lastStep&&<small>Dernière étape : {s.lastStep}</small>}
              {s.errors.length>0&&<details className={styles.disclosure}><summary>Voir les erreurs</summary><ul className={styles.list}>{s.errors.map(e=><li key={e.text}><strong>{e.count}×</strong><span>{e.text}</span></li>)}</ul></details>}</div></td></tr>)}</tbody></table></div>:<p className={styles.empty}>Aucun scan ne correspond.</p>}</section></section>;})()}

    {tab==='mails'&&(()=>{
      const rows=data.mails.filter(m=>match(m.user,m.recipient,m.subject));
      return <section className={styles.stack}><div className={styles.toolbar}>{search}</div>
      <section className={styles.card}><h2>E-mails envoyés par le site</h2><p className={styles.muted}>Les 200 derniers, gardés 90 jours. Envoyé : accepté par le serveur de messagerie, ce qui ne garantit ni l’arrivée en boîte de réception ni la lecture. Les liens de confirmation et de mot de passe sont masqués. Les e-mails sans design, ou envoyés avant le 30/12/2026 au soir, s’affichent en texte.</p>
        {rows.length?<div className={styles.tableWrap}><table className={`${styles.table} ${styles.cards}`}><thead><tr><th>Statut</th><th>Quand</th><th>À qui</th><th>E-mail</th></tr></thead><tbody>
          {rows.map((m,i)=><tr key={i}><td data-label="Statut"><span className={`${styles.badge} ${m.status==='sent'?styles.ok:styles.bad}`}>{mailLabel[m.status]}</span></td><td data-label="Quand"><div>{ago(m.at)}<small>{when(m.at)}</small></div></td>
            <td data-label="À qui"><div>{m.user??'sans compte'}<small>{m.recipient}</small></div></td>
            <td data-label="E-mail"><div><strong>{m.subject}</strong>{m.status!=='sent'&&<small className={styles.error}>{m.error??'SMTP non configuré'}</small>}
              <details className={styles.disclosure}><summary>Lire le message</summary>{m.designed?<iframe className={styles.mailFrame} src={'/api/admin/mails/'+m.id} title={'E-mail : '+m.subject} sandbox="" loading="lazy"/>:<div className={styles.message}><p>{m.body}</p></div>}</details></div></td></tr>)}</tbody></table></div>:<p className={styles.empty}>{data.mails.length?'Aucun e-mail ne correspond.':'Aucun e-mail enregistré pour l’instant.'}</p>}</section></section>;})()}

    {tab==='activity'&&(()=>{
      const who=e=>e.user_id?(e.user??'compte supprimé'):e.visitor?'visiteur '+e.visitor.slice(0,6):'visiteur',key=e=>e.user_id?'u:'+e.user_id:e.visitor?'v:'+e.visitor:'',all=data.activity.map(e=>({...e,why:suspect(e)}));
      const rows=all.filter(e=>(activityKind==='all'||(activityKind==='suspect'?e.why:e.kind===activityKind))&&(!actor||key(e)===actor)&&match(who(e),e.name,e.detail));
      const odd=new Map();for(const e of all)if(e.why&&key(e)){const g=odd.get(key(e))??{key:key(e),who:who(e),count:0,why:new Set(),ips:new Set(),last:e.at};g.count++;g.why.add(e.why);if(e.ip)g.ips.add(e.ip);odd.set(g.key,g);}
      const csv=()=>{const url=URL.createObjectURL(new Blob([toCsv([['Date','Compte','E-mail','Visiteur','IP','Type','Quoi','Statut','Détail','Suspect'],...rows.map(e=>[new Date(e.at).toISOString(),e.user_id?(e.user??'compte supprimé'):'',view.byId[e.user_id]?.email??'',e.visitor??'',e.ip??'',kindLabel[e.kind]??e.kind,e.name,e.status??'',e.detail??'',e.why??''])])],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
        a.href=url;a.download=`activite-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(url);};
      return <section className={styles.stack}>
      <section className={styles.card}><h2>Mouvements suspects</h2><p className={styles.muted}>Accès refusés, connexions ratées, tentatives sur l’admin, routes qui n’existent pas, chemins piégés (.env, wp-admin…). L’adresse IP complète n’est gardée que pour ces événements (sécurité, effacée après 90 jours). Cliquez pour voir tout ce que la personne a fait.</p>
        {odd.size?<ul className={styles.list}>{[...odd.values()].sort((a,b)=>b.count-a.count).slice(0,10).map(g=><li key={g.key}><button className="text-button" onClick={()=>{setActor(g.key);setActivityKind('all');setQuery('');}}><strong>{g.who}</strong></button><span>{[...g.why].join(', ')}</span><small>{g.count}× · dernière {ago(g.last)}{g.ips.size>0&&<> · IP {[...g.ips].slice(0,3).join(', ')}</>}</small></li>)}</ul>:<p className={styles.empty}>Rien de suspect.</p>}</section>
      <div className={styles.toolbar}>{search}
        <select value={actor} onChange={e=>setActor(e.target.value)} aria-label="Filtrer par compte"><option value="">Tous les comptes et visiteurs</option>{data.users.map(u=><option key={u.id} value={'u:'+u.id}>{u.name}</option>)}{actor.startsWith('v:')&&<option value={actor}>visiteur {actor.slice(2,8)}</option>}</select>
        <div className={styles.segmented} role="radiogroup" aria-label="Type">{['all','suspect','page','click','api','error','admin'].map(k=><button key={k} role="radio" aria-checked={activityKind===k} onClick={()=>setActivityKind(k)}>{k==='all'?'Tout':k==='suspect'?'Suspect':kindLabel[k]}</button>)}</div>
        <label className={styles.muted}><input type="checkbox" checked={live} onChange={e=>setLive(e.target.checked)}/> En direct</label>
        <button className="button secondary" onClick={csv} disabled={!rows.length}>Exporter en CSV ({rows.length})</button></div>
      <section className={styles.card}><h2>Tout ce qui se passe</h2><p className={styles.muted}>Les 2 000 derniers événements, du plus récent au plus ancien : pages vues, boutons, actions serveur, erreurs, actions de l’administration. Gardés 90 jours. {live&&'Mis à jour toutes les 5 secondes.'}</p>
        {rows.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Quand</th><th>Qui</th><th>Type</th><th>Quoi</th><th>Détail</th></tr></thead><tbody>
          {rows.map((e,i)=><tr key={i}><td>{when(e.at)}<small>{ago(e.at)}</small></td><td><button className="text-button" onClick={()=>setActor(key(e))} disabled={!key(e)}>{who(e)}</button>{e.ip&&<small>IP {e.ip}</small>}</td>
            <td><span className={styles.badge} data-tone={e.why||e.status>=400?'red':kindTone[e.kind]}>{kindLabel[e.kind]??e.kind}</span>{e.why&&<small className={styles.error}>{e.why}</small>}</td><td><code>{e.name}</code>{e.status&&<small>HTTP {e.status}</small>}</td><td>{e.detail??'—'}</td></tr>)}</tbody></table></div>:<p className={styles.empty}>Aucun événement ne correspond.</p>}</section></section>;})()}
    {tab==='settings'&&<section className={styles.stack}><AiKeys keys={data.keys} origin={data.origin} reload={()=>load()} say={say}/>
      <section className={styles.card}><h2>Vos propres visites</h2><p className={styles.muted}>{internalOn?'Ce navigateur est exclu des chiffres.':'Ce navigateur est compté dans les visites. Retirez-le si c’est votre appareil de travail.'}</p>
        <button className="button secondary" onClick={toggleInternal}>{internalOn?'Recompter ce navigateur':'Ne plus compter ce navigateur'}</button></section>
      <section className={styles.card}><h2>Actions de l’administration</h2><p className={styles.muted}>Ce journal ne garde que les actions faites dans ce panel (réponses, suspensions, erreurs marquées corrigées). Il ne suit ni la navigation ni les e-mails des utilisateurs.</p>{data.audit?.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Quand</th><th>Admin</th><th>Action</th><th>Cible</th></tr></thead><tbody>
      {data.audit.map((a,i)=><tr key={i}><td>{when(a.at)}</td><td>{a.user??'compte supprimé'}</td><td><code>{a.name}</code></td><td>{a.detail}</td></tr>)}</tbody></table></div>:<p className={styles.empty}>Aucune action enregistrée.</p>}</section></section>}
    {tab==='support'&&<section className={styles.supportLayout}>
      <aside className={styles.card}><h2>Demandes</h2><ul className={styles.ticketList}>{data.tickets.map(t=><li key={t.id}><button aria-current={t.id===ticketId} onClick={()=>setTicketId(t.id)}><strong>{t.subject}</strong><small>{t.name} · {ago(t.updated)}</small><span className={`${styles.badge} ${styles[t.status]}`}>{statusLabel[t.status]}</span></button></li>)}</ul>{!data.tickets.length&&<p className={styles.empty}>Aucune demande.</p>}</aside>
      <section className={styles.card}>{ticket?<>
        <div className={styles.threadHead}><div><h2>{ticket.subject}</h2><p className={styles.muted}>{ticket.name} · <a href={'mailto:'+ticket.email}>{ticket.email}</a>{ticket.user_id&&(view.byId[ticket.user_id]?<> · <Status u={view.byId[ticket.user_id]}/></>:' · compte supprimé')}{!ticket.user_id&&' · sans compte'}</p></div>
          {ticket.status==='closed'?<button className="button secondary" disabled={busy} onClick={()=>updateTicket({status:'open'})}>Rouvrir</button>:<button className="button secondary" disabled={busy} onClick={()=>updateTicket({status:'closed'})}>Fermer la demande</button>}</div>
        {ticket.messages.map((m,i)=><div key={i} className={`${styles.message} ${m.author==='admin'?styles.fromAdmin:''}`}><small>{m.author==='admin'?'Vous':ticket.name} · {when(m.at)}</small><p>{m.body}</p></div>)}
        {data.captures.filter(c=>c.ticket_id===ticket.id).map(c=><p key={c.id}><a className="text-button" href={'/api/admin/captures/'+c.id} download>Télécharger le ZIP joint ({fileSize(c.size)})</a> <small className={styles.muted}>Envoyé par le joueur, effacé après {data.captureDays} jours.</small></p>)}
        {ticket.file&&<p><a className="text-button" href={'/api/admin/ticket-files/'+ticket.id} download>Télécharger le ZIP joint ({Math.ceil(ticket.file/1024)} Ko)</a> <small className={styles.muted}>Envoyé par le joueur, effacé après 30 jours.</small></p>}
        <form className={styles.form} onSubmit={e=>{e.preventDefault();updateTicket({body:new FormData(e.currentTarget).get('body')},e.currentTarget);}}><label htmlFor="admin-reply">Votre réponse</label><textarea id="admin-reply" name="body" rows="5" maxLength="5000" required/><button className="button primary" disabled={busy}>Envoyer la réponse</button></form>
      </>:<p className={styles.empty}>Choisissez une demande.</p>}</section>
    </section>}
    {notice&&<div className={`toast ${notice.error?'error':''}`} role="status" aria-live="polite">{notice.text}</div>}
  </main></div></div>;
}
