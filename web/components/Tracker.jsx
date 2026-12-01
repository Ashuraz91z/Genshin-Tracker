'use client';
import Select from './Select';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import Inventory from './Inventory';
import Settings from './Settings';
import LegalLinks from './LegalLinks';
import CharacterDetails from './CharacterDetails';
import ArtifactEditor from './ArtifactEditor';
import Teams from './Teams';
import SourcedTeams from './SourcedTeams';
import Checkout from './Checkout';
import { push as track } from './Telemetry';
import AuthScreen from './AuthScreen';
import QuickSearch from './QuickSearch';
import Overview from './Overview';
import GameCollection from './GameCollection';
import Recommendations from './Recommendations';
import { toGood } from '../lib/insights.mjs';
import { elements, elementName, characterEquipment } from '../lib/collection.mjs';
import { validateScan } from '../lib/scan.mjs';
import { Activity, CharacterCard, Empty, Modal, number, when } from './Collection';

const sections={overview:{label:'Vue d’ensemble',title:'Votre carnet d’aventure',description:'Un regard sur votre compte. Un cap pour la suite.',icon:'dashboard',url:'/app'},characters:{label:'Personnages',title:'Vos compagnons de voyage',description:'Niveaux, constellations et aptitudes de vos personnages importés.',icon:'users',url:'/characters'},inventory:{label:'Inventaire',title:'Tout ce que vous avez collecté',description:'Armes, artéfacts et matériaux relevés par Kamera.',icon:'box',url:'/inventory'},teams:{label:'Équipes',title:'Vos équipes, votre stratégie',description:'Composez vos équipes et simulez une rotation avec leurs équipements.',icon:'users',url:'/teams'},advice:{label:'Conseils',title:'Vos meilleures équipes',description:'Recommandations selon votre équipe principale et toute votre box.',icon:'bulb',url:'/advice'},collection:{label:'Collection',title:'Tout le jeu, et ce que vous avez',description:'Personnages, armes et sets du jeu : possédés, manquants, constellations et raffinements.',icon:'star',url:'/collection'},settings:{label:'Paramètres',title:'Paramètres',description:'Compte, abonnement, sécurité et données.',icon:'settings',url:'/parametres',hidden:true},sync:{label:'Synchronisation',title:'Votre compte, toujours à jour',description:'Vos appareils et la provenance de chaque relevé.',icon:'refresh',url:'/sync'}};
const daysLeft=date=>Math.max(0,Math.ceil((Date.parse(date)-Date.now())/864e5));
async function api(path,options={}) {
  const response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json',...options.headers}});
  const result=await response.json();
  if(!response.ok){const error=new Error(result.error??'Une erreur est survenue.');error.status=response.status;throw error;}
  return result;
}
export default function Tracker({view,characterKey}) {
  const router=useRouter();
  const [artifactEdit,setArtifactEdit]=useState(null);
  const [account,setAccount]=useState(null),[catalogue,setCatalogue]=useState({}),[loading,setLoading]=useState(true);
  const [signup,setSignup]=useState(true),[consent,setConsent]=useState({terms:false,newsletter:false}),[busy,setBusy]=useState(false),[authError,setAuthError]=useState('');
  const [search,setSearch]=useState(''),[element,setElement]=useState(''),[characterRarity,setCharacterRarity]=useState('');
  const [characterSort,setCharacterSort]=useState('level'),[modal,setModal]=useState(null),[pairing,setPairing]=useState(null),[pairError,setPairError]=useState('');
  const [pendingImport,setPendingImport]=useState(null),[replaceInventory,setReplaceInventory]=useState(false);
  const [connectionError,setConnectionError]=useState(''),[lastReceipt,setLastReceipt]=useState(null);
  const [notice,setNotice]=useState(null),[origin,setOrigin]=useState('');
  const fileInput=useRef(null),epoch=useRef(0);
  const notify=(text,error=false)=>setNotice({text,error});
  async function refresh(silent=false) {
    const current=epoch.current;
    try{const next=await api('/api/account');if(epoch.current===current){setAccount(next);setConnectionError('');}return next;}
    catch(error){if(error.status===401){if(epoch.current===current)setAccount(null);}else{if(epoch.current===current)setConnectionError(error.message);if(!silent)notify(error.message,true);}}
  }
  useEffect(()=>{
    let alive=true;setOrigin(window.location.origin);
    Promise.all([api('/api/catalogue'),api('/api/account').catch(error=>{if(error.status===401)return null;throw error;})])
      .then(([references,user])=>{if(alive){setCatalogue(references);if(user)setAccount(user);else setAccount(null);}})
      .catch(error=>{if(alive)notify('Impossible de charger le carnet. '+error.message,true);})
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;epoch.current++;};
  },[]);
  useEffect(()=>{if(new URLSearchParams(location.search).has('connexion'))setSignup(false);},[]);// "Se connecter" links open the login tab
  useEffect(()=>{if(!account)return;const timer=setInterval(()=>{if(!document.hidden)refresh(true);},5000);return()=>clearInterval(timer);},[account?.user.name]);
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search),session=params.get('session'),email=params.get('email');
    if(email){window.history.replaceState(null,'',window.location.pathname);notify(email==='ok'?'Adresse e-mail confirmée. Merci !':'Ce lien de confirmation a expiré. Renvoyez-en un depuis Mon compte.',email!=='ok');return;}
    if(params.get('abonnement')!=='ok'||!session)return;
    window.history.replaceState(null,'',window.location.pathname);
    api('/api/billing/confirm',{method:'POST',body:JSON.stringify({session})}).then(()=>refresh()).then(()=>notify('Merci ! Votre abonnement est enregistré.')).catch(error=>notify(error.message,true));
  },[]);
  async function billingRedirect(path,body={}) {setBusy(true);try{window.location.assign((await api(path,{method:'POST',body:JSON.stringify(body)})).url);}catch(error){notify(error.message,true);setBusy(false);}}
  async function forgot(event) {
    event.preventDefault();setBusy(true);
    try{await api('/api/password/forgot',{method:'POST',body:JSON.stringify({email:new FormData(event.currentTarget).get('email')})});setModal(null);notify('Si un compte utilise cette adresse, un lien de réinitialisation vient d’être envoyé.');}
    catch(error){notify(error.message,true);}finally{setBusy(false);}
  }
  const checkout=plan=>api('/api/billing/checkout',{method:'POST',body:JSON.stringify({plan})}),manageBilling=()=>billingRedirect('/api/billing/portal');
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(null),6500);return()=>clearTimeout(timer);},[notice]);
  async function authenticate(event) {
    event.preventDefault();setBusy(true);setAuthError('');const form=new FormData(event.currentTarget);
    try{await api(signup?'/api/register':'/api/login',{method:'POST',body:JSON.stringify({name:form.get('username'),password:form.get('password'),...(signup?{email:form.get('email'),newsletter:consent.newsletter,terms:consent.terms}:{})})});epoch.current++;const fresh=await refresh();if(signup&&fresh?.billing?.enabled){setModal('welcome');track('page','/fenetre-abonnement-inscription');}else notify('Bienvenue dans votre carnet d’aventure.');}
    catch(error){setAuthError(error.message);}finally{setBusy(false);}
  }
  async function pair(force=false) {
    if(!account){document.getElementById('username')?.focus();return;}
    if(account.devices?.length&&force!==true){setModal('linked');return;}
    setModal('pair');setPairing(null);setPairError('');
    try{setPairing(await api('/api/pair',{method:'POST',body:'{}'}));}catch(error){setPairError(error.message);}
  }
  async function logout() {try{await api('/api/logout',{method:'POST',body:'{}'});epoch.current++;setAccount(null);setModal(null);setLastReceipt(null);setPendingImport(null);}catch(error){notify(error.message,true);}}
  async function revoke(id) {try{await api('/api/devices/'+encodeURIComponent(id),{method:'DELETE'});await refresh();notify('Appareil dissocié. Ses prochains envois seront refusés.');}catch(error){notify(error.message,true);}}
  async function importFile(event) {
    const file=event.target.files[0];if(!file)return;setBusy(true);
    try{if(file.size>16*1024*1024)throw new Error('Fichier trop volumineux (16 Mo maximum).');const good=JSON.parse(await file.text());validateScan({scanId:'manual-file-check',capturedAt:new Date().toISOString(),good},{recoverArtifacts:true});
      if(['weapons','artifacts'].some(key=>good[key]!==undefined&&account.data[key]?.length)){setPendingImport(good);setReplaceInventory(false);setModal('import');return;}
      await submitImport(good,false);
    }catch(error){notify(error instanceof SyntaxError?'Le fichier JSON est illisible.':error.message,true);}finally{setBusy(false);event.target.value='';}
  }
  async function submitImport(good,replace) {
    setBusy(true);
    try {
      const result=await api('/api/import',{method:'POST',body:JSON.stringify({good,replaceInventory:replace})});setLastReceipt(result);await refresh();setPendingImport(null);setModal(null);
      notify(Object.values(result.applied??{}).includes('preserved_previous')?'Fichier reçu. Ancien équipement conservé : ouvrez le journal pour le détail.':'Fichier reçu. Consultez le bilan et le journal des données.');
    }catch(error){notify(error.message,true);}finally{setBusy(false);}
  }
  async function customize(action,input) {
    const current=epoch.current;const routes={artifact:'/api/manual-artifacts',removeArtifact:'/api/manual-artifacts/'+encodeURIComponent(input.id??''),team:'/api/teams',prefs:'/api/prefs',removeTeam:'/api/teams/'+encodeURIComponent(input.id??'')};const result=await api(routes[action],{method:action.startsWith('remove')?'DELETE':'POST',...(action.startsWith('remove')?{}:{body:JSON.stringify(input)})});if(epoch.current===current){epoch.current++;setAccount(result);}return result;
  }
  function exportGood() {const url=URL.createObjectURL(new Blob([JSON.stringify(toGood(data),null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download=`genshin-tracker-${new Date().toISOString().slice(0,10)}.json`;link.click();URL.revokeObjectURL(url);notify('Fichier d’inventaire téléchargé.');}
  const section=sections[view],data=account?.data,devices=account?.devices??[],scans=account?.scans??[];
  const characterCards=characters=>characters.map(c=><CharacterCard key={c.key} character={c} reference={catalogue.characters?.[c.key]} equipment={characterEquipment(data,catalogue,c.key)} onClick={()=>router.push('/characters/'+encodeURIComponent(c.key))}/>);
  const activity=(all=false)=>scans.length?scans.slice(0,all?30:3).map(s=><Activity key={s.scan_id} scan={s} details={all} catalogue={catalogue}/>):<div className="activity-empty"><Icon name="clock"/>Vos prochains scans écriront la suite de ce carnet.</div>;
  const characters=data?.characters.filter(c=>{const r=catalogue.characters?.[c.key]??{};return (r.name??c.key).toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))&&(!element||elementName(r.element)===element)&&(!characterRarity||String(r.rarity)===characterRarity);}).sort((a,b)=>characterSort==='name'?(catalogue.characters?.[a.key]?.name??a.key).localeCompare(catalogue.characters?.[b.key]?.name??b.key,'fr'):characterSort==='rarity'?(catalogue.characters?.[b.key]?.rarity??0)-(catalogue.characters?.[a.key]?.rarity??0)||b.level-a.level:b.level-a.level)??[];
  const latestScan=scans[0],scanNeedsAttention=latestScan&&(latestScan.report.errorCount>0||latestScan.report.partialCharacters.length>0||Object.values(latestScan.applied).some(value=>['empty_scan','preserved_previous'].includes(value)));
  const selectedCharacter=characterKey?data?.characters.find(c=>c.key===characterKey):null,reference=catalogue.characters?.[selectedCharacter?.key]??{};
  return <>
    <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={importFile}/>{!loading&&!account?<AuthScreen signup={signup} setSignup={value=>{setSignup(value);setAuthError('');}} consent={consent} setConsent={setConsent} busy={busy} error={authError} onSubmit={authenticate} onForgot={()=>setModal('forgot')}/>:<>
    <a className="skip" href="#main">Aller au contenu</a><div className="app-shell"><aside className="sidebar">
      <Link className="brand" href="/"><img src="/assets/mark.svg" width="38" height="38" alt=""/><span>GENSHIN<span className="brand-small">TRACKER</span></span></Link>
      <div className="sidebar-label">VOTRE CARNET D’AVENTURE</div><nav aria-label="Navigation principale">{Object.entries(sections).filter(([,s])=>!s.hidden).map(([key,s])=><Link key={key} href={s.url} className={`nav-item ${view===key?'active':''}`} aria-current={view===key?'page':undefined}><Icon name={s.icon}/>{s.label}{key==='characters'&&<span className="nav-count">{data?number(data.characters.length):'—'}</span>}{key==='sync'&&<span className="nav-dot"/>}</Link>)}</nav>
      <div className="sidebar-card"><span className="small-star" aria-hidden="true">✧</span><p>Votre compte, en clair.</p><span>Reliez Kamera pour retrouver votre progression ici.</span><button className="text-button" onClick={pair}>Associer mon PC <span aria-hidden="true">↗</span></button></div>
      <div className="sidebar-bottom"><span className="status-dot"/><span>Compagnon communautaire</span><small>Non affilié à HoYoverse</small></div></aside>
      <div className="workspace"><header className="topbar"><div className="breadcrumb">Carnet d’aventure <span>/</span><strong>{section.label}</strong></div><div className="top-actions"><QuickSearch sections={sections} characters={data?.characters} catalogue={catalogue}/><Link className="settings-button" href="/parametres" aria-current={view==='settings'?'page':undefined}><Icon name="settings"/><span>Paramètres</span></Link><span className="live-label"><i/>Synchronisation auto</span><Link className="profile-button" aria-label="Ouvrir mon compte" href={account?'/parametres#profil':'/app'}><span>{(account?.user.name??'V')[0].toUpperCase()}</span><span id="profile-name">{account?.user.name??'Mon compte'}</span><Icon name="chevron"/></Link></div></header>
      <main id="main" tabIndex="-1">{loading?<div className="route-loading" role="status">Ouverture de votre carnet…</div>:!account?null:view==='settings'?<Settings account={account} api={api} notify={notify} setAccount={setAccount} onLogout={logout} onDeleted={()=>{epoch.current++;setAccount(null);router.push('/');}} onReset={()=>refresh(true)} onChooseBilling={()=>setModal('billing')} onManageBilling={manageBilling} onPair={pair} onRevoke={revoke} onExportGood={exportGood} activity={()=>activity(true)}/>:account.locked?<section className="panel paywall"><span className="eyebrow">VOTRE ESSAI GRATUIT EST TERMINÉ</span><h1>Votre carnet vous attend</h1><p>Vos personnages, équipements et équipes sont conservés tels quels. Reprenez là où vous vous êtes arrêté, pour moins d’un euro par mois.</p><Checkout billing={account.billing} request={checkout}/>{account.billing?.manageable&&<button className="text-button" onClick={manageBilling}>Gérer mon abonnement existant</button>}<button className="text-button" onClick={logout}>Se déconnecter</button></section>:<>
        <div className="page-heading"><div><div className="eyebrow">LE VOYAGE CONTINUE</div><h1>{characterKey?"Équipement du personnage":section.title}</h1>{view==='overview'&&data?.profile?.nickname?<p className="profile-line"><b>{data.profile.nickname}</b>{data.profile.adventureRank&&<><i>·</i><span>Rang d’aventure <strong>{data.profile.adventureRank}</strong></span></>}{data.profile.worldLevel!==undefined&&<><i>·</i><span>Niveau du monde <strong>{data.profile.worldLevel}</strong></span></>}{data.profile.at&&<><i>·</i><span>relevé {when(data.profile.at)}</span></>}</p>:<p>{section.description}</p>}</div><div className="heading-actions"><button className="button primary" onClick={pair}><Icon name="link"/>Relier Kamera</button>
          {/* Actions secondaires regroupées ; un clic sur l'une d'elles referme le menu. */}
          <details className="more-menu" onClick={e=>{if(e.target.closest('button'))e.currentTarget.open=false;}}><summary className="button secondary">Plus<Icon name="chevron"/></summary><div className="more-menu-list"><button className="button secondary" onClick={()=>refresh()}><Icon name="refresh"/>Actualiser les données</button><button className="button secondary" disabled={busy} onClick={()=>fileInput.current.click()}><Icon name="upload"/>Importer mon inventaire</button><button className="button secondary" disabled={!data?.updatedAt} onClick={exportGood} title="Télécharger votre inventaire dans un fichier .json au format GOOD, réutilisable ici ou dans Genshin Optimizer"><Icon name="download"/>Télécharger mes données</button></div></details></div></div>
        {scanNeedsAttention&&view!=='sync'&&<div className="guest-banner" role="status"><strong>Le dernier relevé demande une vérification</strong><p>{[latestScan.counts.characters===0&&'Aucun personnage valide reçu.',latestScan.report.errorCount>0&&`${latestScan.report.errorCount} erreur${latestScan.report.errorCount>1?'s':''} de lecture.`,latestScan.report.partialCharacters.length>0&&`${latestScan.report.partialCharacters.length} personnage${latestScan.report.partialCharacters.length>1?'s':''} incomplet${latestScan.report.partialCharacters.length>1?'s':''}.`].filter(Boolean).join(' ')} Vos données précédentes ont été conservées là où le relevé était incomplet.</p><Link className="text-button" href="/sync">Voir les détails et les étapes</Link></div>}
        {connectionError&&<div className="guest-banner" role="alert"><strong>Actualisation interrompue</strong><p>{connectionError} Les dernières données affichées peuvent être anciennes.</p><button className="text-button" onClick={()=>refresh()}>Réessayer</button></div>}
        {lastReceipt&&<div className="guest-banner" role="status"><strong>Dernier import reçu</strong><p>{Object.entries(lastReceipt.counts??{}).map(([key,count])=>`${{characters:'Personnages',weapons:'Armes',artifacts:'Artéfacts',materials:'Matériaux',quests:'Quêtes'}[key]??key} : ${count}`).join(' · ')}</p><p>Le journal explique les catégories mises à jour ou conservées.</p><Link className="text-button" href="/sync">Voir le résultat détaillé</Link></div>}
        {!account.user.email&&<div className="guest-banner trial-banner" role="status"><p><strong>Ajoutez votre adresse e-mail</strong> · Elle permet de récupérer votre mot de passe et de recevoir vos factures.</p><Link className="text-button" href="/parametres#profil">Ajouter mon e-mail</Link></div>}
        {account.billing?.trial&&daysLeft(account.billing.trialEnds)<=5&&<div className="guest-banner trial-banner" role="status"><p><strong>Essai gratuit · {daysLeft(account.billing.trialEnds)} jour{daysLeft(account.billing.trialEnds)>1?'s':''} restant{daysLeft(account.billing.trialEnds)>1?'s':''}</strong> · Aucune carte demandée. Ensuite, dès 14,99 € par an.</p><button className="text-button" onClick={()=>setModal('billing')}>Choisir une formule</button></div>}
        
        {view==='overview'&&<Overview data={data} catalogue={catalogue} account={account} customize={customize} pair={pair} devices={devices} activity={activity} characterCards={characterCards}/>}
        {view==='characters'&&!characterKey&&<section><div className="collection-toolbar"><label className="search-field"><Icon name="search"/><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un personnage…" aria-label="Rechercher un personnage"/></label><label className="select-label">Élément<Select value={element} onChange={e=>setElement(e.target.value)}><option value="">Tous les éléments</option>{elements.map(e=><option key={e}>{e}</option>)}</Select></label><label className="select-label">Rareté<Select value={characterRarity} onChange={e=>setCharacterRarity(e.target.value)}><option value="">Toutes</option><option value="5">5 étoiles</option><option value="4">4 étoiles</option></Select></label><label className="select-label">Trier par<Select value={characterSort} onChange={e=>setCharacterSort(e.target.value)}><option value="level">Niveau</option><option value="rarity">Rareté</option><option value="name">Nom A → Z</option></Select></label><span className="muted">{characters.length} personnage{characters.length!==1?'s':''}</span><button className="button secondary toolbar-add" onClick={()=>setArtifactEdit({characterKey:null,slotKey:'flower',initial:null})}>+ Ajouter un artéfact</button></div><div className="characters-grid">{characters.length?characterCards(characters):<Empty title={data.characters.length?'Aucun personnage trouvé':'Votre équipe vous attend'} description={data.characters.length?'Essayez un autre nom ou un autre élément.':'Lancez un scan des personnages dans Kamera pour retrouver votre équipe ici.'} onPair={data.characters.length?undefined:pair}/>}</div></section>}
        {view==='characters'&&characterKey&&(selectedCharacter?<CharacterDetails character={selectedCharacter} reference={reference} data={data} catalogue={catalogue} onEdit={(slotKey,initial)=>setArtifactEdit({characterKey,slotKey,initial,initialSource:account.customizations?.artifacts.find(a=>a.id===initial?.manualId)?.source})}/>:<Empty title="Personnage absent du relevé" description="Retournez à la collection pour choisir un personnage importé."/>)}
        {view==='teams'&&!(account.customizations?.teams??[]).length&&<Recommendations data={data} catalogue={catalogue} teams={[]} onSave={team=>customize('team',team)}/>}
        {view==='teams'&&<SourcedTeams data={data} catalogue={catalogue} onSave={team=>customize('team',team)}/>}
        {view==='teams'&&<Teams data={data} catalogue={catalogue} teams={account.customizations?.teams??[]} onSave={team=>customize('team',team)} onRemove={id=>customize('removeTeam',{id})}/>}
        {view==='advice'&&<Recommendations data={data} catalogue={catalogue} teams={account.customizations?.teams??[]} onSave={team=>customize('team',team)}/>}
        {view==='collection'&&<GameCollection data={data} catalogue={catalogue}/>}
        {view==='inventory'&&<Inventory data={data} catalogue={catalogue} onPair={pair}/>}
        
        {view==='sync'&&<section><div className="sync-layout"><section className="panel"><div className="section-heading"><div><span className="eyebrow">VOS APPAREILS</span><h2>Un scan, et tout se retrouve ici.</h2></div><button className="button primary" onClick={pair}>Associer un PC</button></div><p className="muted">L’application envoie ses relevés sur votre compte après chaque export. Les inventaires précédents sont conservés lorsqu’un scan est partiel.</p>{devices.length?devices.map(device=><div className="device-row" key={device.id}><Icon name="monitor"/><div><strong>{device.name}</strong><p>Dernier envoi : {when(device.last_seen)}</p></div><button onClick={()=>revoke(device.id)}>Dissocier</button></div>):<Empty title="Votre PC n’est pas encore associé" description="Utilisez un code temporaire pour connecter l’application à ce compte."/>}</section>
          <section className="panel steps-panel"><span className="eyebrow">COMMENT ÇA MARCHE</span><h2>Du jeu à votre carnet</h2><ol>{[['Associez Kamera','Créez un code ici et saisissez-le dans l’onglet Connexion de l’application.'],['Lancez votre scan','Le relevé reste enregistré sur votre PC et est envoyé automatiquement.'],['Retrouvez vos données','Votre carnet se met à jour. Les erreurs restent visibles dans le journal.']].map(([title,text],i)=><li key={title}><span>0{i+1}</span><div><strong>{title}</strong><p>{text}</p></div></li>)}</ol><a href="/api/download" className="button secondary full"><Icon name="download"/>Télécharger l’application</a></section></div><section className="panel activity-panel"><div className="section-heading"><div><span className="eyebrow">PROVENANCE DES DONNÉES</span><h2>Journal des scans</h2></div></div>{activity(true)}</section></section>}

      </>}
        <footer><span>Genshin Tracker <span className="footer-star" aria-hidden="true">✧</span> Votre aventure, à votre rythme.<br/><a href="https://github.com/Ashuraz91z/Genshin-Tracker" target="_blank" rel="noreferrer">GitHub du projet ↗</a> · Code du site sous <a href="/licenses/agpl-3.0.txt" target="_blank" rel="noreferrer">AGPL-3.0</a>.<br/>Essai gratuit de 14 jours, puis dès 14,99 € par an.<br/>Kamera FR, adapté d’<a href="https://github.com/Andrewthe13th/Inventory_Kamera" target="_blank" rel="noreferrer">Inventory Kamera · open source</a> · <a href="/licenses/inventory-kamera.txt" target="_blank" rel="noreferrer">Licence MIT</a></span><span>Données du jeu · <a href="https://github.com/theBowja/genshin-db" target="_blank" rel="noreferrer">genshin-db</a> (theBowja, MIT)<br/>Simulation · <a href="https://github.com/genshinsim/gcsim" target="_blank" rel="noreferrer">gcsim</a> (contributeurs de gcsim, AGPL-3.0)<br/>Illustrations © HoYoverse</span><LegalLinks/></footer></main></div></div></>}
    {artifactEdit&&<ArtifactEditor {...artifactEdit} data={data} catalogue={catalogue} onSave={input=>customize('artifact',input)} onRemove={id=>customize('removeArtifact',{id})} onClose={()=>setArtifactEdit(null)}/> }
    
    {modal==='import'&&pendingImport&&<Modal label="Choisir comment importer" onClose={()=>{setModal(null);setPendingImport(null);}}><h2>Importer votre relevé</h2><p>Les personnages et matériaux seront mis à jour. Pour les armes et artéfacts, ce fichier seul ne confirme pas un scan complet.</p><label className="import-choice"><input type="checkbox" checked={replaceInventory} onChange={event=>setReplaceInventory(event.target.checked)} disabled={busy}/>Remplacer les armes et artéfacts présents dans le fichier. Les objets absents seront retirés de ces catégories.</label><p>Sans cette option, les équipements déjà enregistrés sont conservés. Les catégories absentes du fichier restent inchangées.</p><button className="button primary" disabled={busy} onClick={()=>submitImport(pendingImport,replaceInventory)}>{busy?'Import en cours…':'Confirmer l’import'}</button></Modal>}
    {modal==='linked'&&<Modal label="Compte déjà relié" onClose={()=>setModal(null)}><h2>Votre compte est déjà relié</h2><p>Les appareils suivants restent associés. Vous n’avez pas besoin de recréer un code à chaque scan ni après une connexion au site.</p>{devices.map(device=><p key={device.id}><strong>{device.name}</strong> · Dernier envoi : {when(device.last_seen)}</p>)}<button className="button secondary" onClick={()=>pair(true)}>Associer un autre PC</button></Modal>}
    {modal==='pair'&&<Modal label="Relier Kamera" onClose={()=>setModal(null)}><span className="modal-symbol"><Icon name="link"/></span><div className="eyebrow">VOTRE PC, VOTRE CARNET</div><h2>Relier Kamera</h2><p>Dans l’application Windows, ouvrez <strong>Connexion</strong>. Vous pouvez vous connecter directement avec votre compte du tracker, ou utiliser ce code une seule fois.</p><label htmlFor="site-address">Adresse du site</label><input id="site-address" value={origin} readOnly/><label htmlFor="pair-code">Code d’association à usage unique</label><div className="copy-row"><input id="pair-code" value={pairing?.code??(pairError?'':'Création du code…')} readOnly spellCheck={false}/><button className="button secondary" disabled={!pairing} aria-label="Copier le code" onClick={async()=>{try{await navigator.clipboard.writeText(pairing.code);notify('Code copié. Collez-le dans Kamera.');}catch{document.getElementById('pair-code').select();notify('Sélectionnez le code puis copiez-le.');}}}><Icon name="copy"/></button></div><p className="muted">{pairing?'Valable jusqu’à '+new Date(pairing.expiresAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+'. Usage unique. Gardez ce code privé.':'Valable 10 minutes.'}</p><p className="field-error" role="alert">{pairError}</p><a className="download-link" href="/api/download"><Icon name="download"/>Vous n’avez pas encore Kamera ?</a></Modal>}
    {modal==='forgot'&&<Modal label="Mot de passe oublié" onClose={()=>setModal(null)}><span className="eyebrow">RETROUVER L’ACCÈS</span><h2>Mot de passe oublié</h2><p>Indiquez l’adresse e-mail de votre compte. Vous recevrez un lien valable 1 heure pour choisir un nouveau mot de passe.</p><form onSubmit={forgot}><label htmlFor="forgot-email">Adresse e-mail</label><input id="forgot-email" name="email" type="email" autoComplete="email" maxLength="254" required/><button className="button primary full" disabled={busy}>{busy?'Envoi…':'Recevoir le lien'}</button></form><p className="muted">Compte créé sans e-mail ? Écrivez à <a href="mailto:contact@genshin-tracker.com">contact@genshin-tracker.com</a> depuis l’adresse de votre choix, avec votre pseudo.</p></Modal>}
    {modal==='welcome'&&<Modal label="Choisissez votre abonnement" className="checkout-modal" onClose={()=>setModal(null)}><span className="eyebrow">BIENVENUE, VOYAGEUR</span><h2>Choisissez votre abonnement</h2><p>Payez seulement à la fin de vos 14 jours d’essai : choisir maintenant ne raccourcit pas votre essai, et vous pouvez résilier à tout moment.</p><Checkout billing={account?.billing} request={checkout}/><button type="button" className="button secondary full welcome-skip" onClick={()=>setModal(null)}>Plus tard, commencer l’essai gratuit</button></Modal>}
    {modal==='billing'&&<Modal label="Choisir une formule" className="checkout-modal" onClose={()=>setModal(null)}><span className="eyebrow">CONTINUER L’AVENTURE</span><h2>Gardez votre carnet à jour</h2><p>{account?.billing?.trial&&daysLeft(account.billing.trialEnds)>2?'Choisissez maintenant, payez à la fin de votre essai : vos jours gratuits restants sont conservés.':'Toutes les fonctions, dans les deux formules. Seule la durée change.'}</p><Checkout billing={account?.billing} request={checkout}/></Modal>}

    {notice&&<div className={`toast ${notice.error?'error':''}`} role="status" aria-live="polite">{notice.text}</div>}
  </>;
}
