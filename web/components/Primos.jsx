'use client';
import { useEffect, useRef, useState } from 'react';
import { number } from './Collection';
import Select from './Select';
import Icon from './Icon';
import { baseRates, featuredFor, forecast, nextBanners, wishesToGuarantee } from '../lib/primos.mjs';
const key='gt-primos',per={day:'par jour',month:'par mois',version:'par version'};
const iso=d=>d.toISOString().slice(0,10),long=d=>d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
// Réglages de la prévision sur le compte (prefs) ; primogemmes et pierres viennent du dernier scan.
export default function Primos({scanned,prefs={},onPrefs}) {
  const [state,setState]=useState({primos:0,fates:0,pity:0,guaranteed:false,target:'b0',settings:{}});
  useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(key));if(saved)setState(s=>({...s,...saved}));}catch{}},[]);
  // A new Kamera scan refreshes the current primogems and fates once; manual edits stay until the next scan.
  useEffect(()=>{if(!scanned?.at)return;setState(s=>{if(s.scanAt===scanned.at)return s;
    const next={...s,primos:scanned.primos??s.primos,fates:scanned.fates??s.fates,scanAt:scanned.at};try{localStorage.setItem(key,JSON.stringify(next));}catch{}return next;});},[scanned?.at,scanned?.primos,scanned?.fates]);
  // Pity, garantie, date visée et sources : sur le compte (prefs), qui l'emporte sur ce navigateur.
  // Des réglages déjà saisis dans ce navigateur sont envoyés une fois sur le compte s'il n'en a pas encore.
  const timer=useRef(),synced=s=>({pity:s.pity,guaranteed:s.guaranteed,target:s.target,sources:s.settings});
  useEffect(()=>{if(timer.current)return;
    if(prefs.pity!==undefined||prefs.target!==undefined||prefs.sources!==undefined)setState(s=>({...s,pity:prefs.pity??s.pity,guaranteed:prefs.guaranteed??s.guaranteed,target:prefs.target??s.target,settings:prefs.sources??s.settings}));
    else{try{const saved=JSON.parse(localStorage.getItem(key));if(saved)onPrefs?.(synced({pity:0,guaranteed:false,target:'b0',settings:{},...saved})).catch(()=>{});}catch{}}},[JSON.stringify([prefs.pity,prefs.guaranteed,prefs.target,prefs.sources])]);
  const save=next=>{setState(next);try{localStorage.setItem(key,JSON.stringify(next));}catch{}
    if(JSON.stringify(synced(next))!==JSON.stringify(synced(state))){clearTimeout(timer.current);timer.current=setTimeout(()=>{timer.current=null;onPrefs?.(synced(next)).catch(()=>{});},600);}};
  const set=(field,value)=>save({...state,[field]:value}),source=(id,field,value)=>save({...state,settings:{...state.settings,[id]:{...state.settings[id],[field]:value}}});
  const banners=nextBanners(),auto=/^b\d$/.test(state.target),target=auto?(banners[state.target[1]]??banners[0]).date:new Date(state.target+'T00:00');
  const up=featuredFor(target);
  const f=forecast({...state,target}),date=target.toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}),need=wishesToGuarantee(state.pity,state.guaranteed);
  return <section className="primos-col" aria-label="Prévision de primogemmes">
    <div className="primos-heading"><h2>Vos vœux à venir</h2><Icon name="star"/></div>
    <div className="panel primos">
    <div className="primos-summary"><strong>≈ {number(f.wishes)} vœux</strong>
      <div className="primos-box"><span className="primos-when"><Icon name="calendar"/>D’ici le {long(target)} · dans {f.days} jour{f.days>1?'s':''}</span>
        <dl><div><dt>Primogemmes actuelles</dt><dd>{number(state.primos)}</dd></div>
          {f.rows.filter(r=>r.on&&r.primos).map(r=><div key={r.id}><dt>{r.id==='commissions'?`Commissions (${r.amount} / jour)`:r.name.replace(/ \(.*\)$/,'')}</dt><dd>+ {number(r.primos)}</dd></div>)}
          <div className="primos-total"><dt>Total</dt><dd>{number(f.totalPrimos)}{f.totalFates?` + ${number(f.totalFates)} pierres`:''}</dd></div></dl></div>
      <p className={`primos-note ${f.wishes>=need?'primos-ok':''}`}><Icon name={f.wishes>=need?'check':'info'}/><span>{f.wishes>=need?<>5★ de la bannière garanti : il vous faut au pire <strong>{need}</strong> vœux.</>:<>Pas encore garanti : il faut au pire {need} vœux, il en manque <strong>{need-f.wishes}</strong>.</>}</span></p></div>
    <details className="primos-settings"><summary>Détail des revenus<Icon name="arrow"/></summary>
    <div className="primos-rates"><div><strong>Taux de base</strong><span>Identiques pour tous les joueurs (bannière personnage)</span></div>
      <ul><li>5★ : {baseRates.fiveStar.base} % par vœu ; la probabilité monte à partir du {baseRates.fiveStar.softPityFrom}e vœu, 100 % au {baseRates.fiveStar.hardPity}e.</li><li>4★ : {baseRates.fourStar.base} % par vœu, au moins un tous les {baseRates.fourStar.guaranteedEvery} vœux.</li><li>{baseRates.fiftyFifty}</li></ul>
      {up?<p className="primos-ok">Ups : {up.featured.join(' et ')} ({up.version}, vérifié le {up.checked}).</p>:<p className="muted">Ups : non renseignés pour cette date, à vérifier en jeu.</p>}</div>
    <div className="primos-inputs">
      <label>Primogemmes actuelles<input type="number" min="0" inputMode="numeric" value={state.primos} onChange={e=>set('primos',Math.max(0,Number(e.target.value)))}/></label>
      <label>Pierres de la fatalité (roses)<input type="number" min="0" inputMode="numeric" value={state.fates} onChange={e=>set('fates',Math.max(0,Number(e.target.value)))}/></label>
      <label>Pity actuelle (vœux depuis le dernier 5★)<input type="number" min="0" max="89" inputMode="numeric" value={state.pity} onChange={e=>set('pity',Math.min(89,Math.max(0,Number(e.target.value))))}/></label>
      <label>Jusqu’à<Select aria-label="Jusqu’à" value={auto?state.target:'custom'} onChange={e=>set('target',e.target.value==='custom'?iso(target):e.target.value)}>{banners.map((b,i)=><option key={i} value={'b'+i}>{i===0?'Prochaine bannière':b.label} · {long(b.date)}</option>)}<option value="custom">Autre date</option></Select></label>
      {!auto&&<label>Date<input type="date" min={iso(new Date())} value={state.target} onChange={e=>e.target.value&&set('target',e.target.value)}/></label>}
      <label className="check primos-guaranteed"><input type="checkbox" checked={state.guaranteed} onChange={e=>set('guaranteed',e.target.checked)}/><span>Prochain 5★ garanti (50/50 perdu la dernière fois)</span></label>
    </div>
    <ul className="primos-sources">{f.rows.map(r=><li key={r.id} className={r.on?'':'off'}>
      <label className="check"><input type="checkbox" checked={r.on} onChange={e=>source(r.id,'on',e.target.checked)}/><span>{r.name}</span></label>
      <label className="primos-amount"><input type="number" min="0" aria-label={`Primogemmes ${per[r.per]} : ${r.name}`} value={r.amount} onChange={e=>source(r.id,'amount',Math.max(0,Number(e.target.value)))}/><small>{per[r.per]}{r.fates?` + ${r.fates} vœux`:''}</small></label>
      <strong>{r.on?`+${number(r.primos)}${r.fates?` · +${r.fates*r.count} vœux`:''}`:'—'}</strong>
    </li>)}</ul>
    <p className="simulation-note">Montants estimés pour un joueur qui termine tout ; ils changent selon les versions, ajustez-les si besoin. Les événements de version varient trop pour être devinés : indiquez leur total quand la version est annoncée. Enregistré sur votre compte.</p>
    </details></div>
  </section>;
}
