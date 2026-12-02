'use client';
import { useEffect, useRef, useState } from 'react';
import { number } from './Collection';
import Select from './Select';
import Icon from './Icon';
import { useT } from './useLocale';
import { baseRates, featuredFor, forecast, nextBanners, wishesToGuarantee } from '../lib/primos.mjs';
const key='gt-primos',per={day:'par jour',month:'par mois',version:'par version'};
const iso=d=>d.toISOString().slice(0,10),long=(d,tag)=>d.toLocaleDateString(tag,{day:'numeric',month:'long'});
// Réglages de la prévision sur le compte (prefs) ; primogemmes et pierres viennent du dernier scan.
export default function Primos({scanned,prefs={},onPrefs}) {
  const t=useT();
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
  const f=forecast({...state,target}),date=target.toLocaleDateString(t.tag,{day:'numeric',month:'long',year:'numeric'}),need=wishesToGuarantee(state.pity,state.guaranteed);
  return <section className="primos-col" aria-label={t('Prévision de primogemmes')}>
    <div className="primos-heading"><h2>{t('Vos vœux à venir')}</h2><Icon name="star"/></div>
    <div className="panel primos">
    <div className="primos-summary"><strong>{t('≈ {n} vœux',{n:number(f.wishes,t.tag)})}</strong>
      <div className="primos-box"><span className="primos-when"><Icon name="calendar"/>{t(f.days>1?'D’ici le {date} · dans {n} jours':'D’ici le {date} · dans {n} jour',{date:long(target,t.tag),n:f.days})}</span>
        <dl><div><dt>{t('Primogemmes actuelles')}</dt><dd>{number(state.primos,t.tag)}</dd></div>
          {f.rows.filter(r=>r.on&&r.primos).map(r=><div key={r.id}><dt>{r.id==='commissions'?t('Commissions ({n} / jour)',{n:r.amount}):t(r.name.replace(/ \(.*\)$/,''))}</dt><dd>+ {number(r.primos,t.tag)}</dd></div>)}
          <div className="primos-total"><dt>{t('Total')}</dt><dd>{number(f.totalPrimos,t.tag)}{f.totalFates?t(' + {n} pierres',{n:number(f.totalFates,t.tag)}):''}</dd></div></dl></div>
      <p className={`primos-note ${f.wishes>=need?'primos-ok':''}`}><Icon name={f.wishes>=need?'check':'info'}/><span>{f.wishes>=need?t.rich('5★ de la bannière garanti : il vous faut au pire {n} vœux.',{n:<strong>{need}</strong>}):t.rich('Pas encore garanti : il faut au pire {need} vœux, il en manque {n}.',{need,n:<strong>{need-f.wishes}</strong>})}</span></p></div>
    <details className="primos-settings"><summary>{t('Détail des revenus')}<Icon name="arrow"/></summary>
    <div className="primos-rates"><div><strong>{t('Taux de base')}</strong><span>{t('Identiques pour tous les joueurs (bannière personnage)')}</span></div>
      <ul><li>{t('5★ : {base} % par vœu ; la probabilité monte à partir du {from}e vœu, 100 % au {hard}e.',{base:baseRates.fiveStar.base,from:baseRates.fiveStar.softPityFrom,hard:baseRates.fiveStar.hardPity})}</li><li>{t('4★ : {base} % par vœu, au moins un tous les {n} vœux.',{base:baseRates.fourStar.base,n:baseRates.fourStar.guaranteedEvery})}</li><li>{t(baseRates.fiftyFifty)}</li></ul>
      {up?<p className="primos-ok">{t('Ups : {list} ({version}, vérifié le {checked}).',{list:up.featured.join(t.locale==='en'?' and ':' et '),version:t(up.version),checked:t(up.checked)})}</p>:<p className="muted">{t('Ups : non renseignés pour cette date, à vérifier en jeu.')}</p>}</div>
    <div className="primos-inputs">
      <label>{t('Primogemmes actuelles')}<input type="number" min="0" inputMode="numeric" value={state.primos} onChange={e=>set('primos',Math.max(0,Number(e.target.value)))}/></label>
      <label>{t('Pierres de la fatalité (roses)')}<input type="number" min="0" inputMode="numeric" value={state.fates} onChange={e=>set('fates',Math.max(0,Number(e.target.value)))}/></label>
      <label>{t('Pity actuelle (vœux depuis le dernier 5★)')}<input type="number" min="0" max="89" inputMode="numeric" value={state.pity} onChange={e=>set('pity',Math.min(89,Math.max(0,Number(e.target.value))))}/></label>
      <label>{t('Jusqu’à')}<Select aria-label={t('Jusqu’à')} value={auto?state.target:'custom'} onChange={e=>set('target',e.target.value==='custom'?iso(target):e.target.value)}>{banners.map((b,i)=><option key={i} value={'b'+i}>{i===0?t('Prochaine bannière'):t(b.label)} · {long(b.date,t.tag)}</option>)}<option value="custom">{t('Autre date')}</option></Select></label>
      {!auto&&<label>{t('Date')}<input type="date" min={iso(new Date())} value={state.target} onChange={e=>e.target.value&&set('target',e.target.value)}/></label>}
      <label className="check primos-guaranteed"><input type="checkbox" checked={state.guaranteed} onChange={e=>set('guaranteed',e.target.checked)}/><span>{t('Prochain 5★ garanti (50/50 perdu la dernière fois)')}</span></label>
    </div>
    <ul className="primos-sources">{f.rows.map(r=><li key={r.id} className={r.on?'':'off'}>
      <label className="check"><input type="checkbox" checked={r.on} onChange={e=>source(r.id,'on',e.target.checked)}/><span>{t(r.name)}</span></label>
      <label className="primos-amount"><input type="number" min="0" aria-label={t('Primogemmes {per} : {name}',{per:t(per[r.per]),name:t(r.name)})} value={r.amount} onChange={e=>source(r.id,'amount',Math.max(0,Number(e.target.value)))}/><small>{t(per[r.per])}{r.fates?t(' + {n} vœux',{n:r.fates}):''}</small></label>
      <strong>{r.on?'+'+number(r.primos,t.tag)+(r.fates?t(' · +{n} vœux',{n:r.fates*r.count}):''):'—'}</strong>
    </li>)}</ul>
    <p className="simulation-note">{t('Montants estimés pour un joueur qui termine tout ; ils changent selon les versions, ajustez-les si besoin. Les événements de version varient trop pour être devinés : indiquez leur total quand la version est annoncée. Enregistré sur votre compte.')}</p>
    </details></div>
  </section>;
}
