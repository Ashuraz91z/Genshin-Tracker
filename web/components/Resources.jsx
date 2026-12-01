'use client';
import { number, when } from './Collection';
import { useEffect, useState } from 'react';
import { currencyAdvice, moraFloor, monthKey } from '../lib/advice.mjs';
import { moraNeeds, goals } from '../lib/planner.mjs';
import usePlanner from './usePlanner';
import s from './Resources.module.css';

// Read by Kamera on the Paimon menu, the wish screen and the character screen.
// Couleur d'accent par monnaie (celle de l'objet en jeu).
const items=[['Primogem','Primogemmes','#7cc4ff'],['IntertwinedFate','Pierres de la fatalité','#c9a4ff'],['AcquaintFate','Pierres de la destinée','#ff9fc6'],
  ['MasterlessStarglitter','Astéries libres','#ffd36e'],['MasterlessStardust','Astrions libres','#ff9d6e'],['Mora','Moras','#e7bf7c']];

const shopKey='gt-shop-done';
// Pity saisie dans la prévision de primogemmes (même navigateur) et mois des échanges à la boutique.
function useLocal() {
  const [local,setLocal]=useState({});
  useEffect(()=>{const read=()=>{try{const p=JSON.parse(localStorage.getItem('gt-primos')??'null');
    setLocal({wish:p&&p.pity!==undefined?{pity:p.pity,guaranteed:!!p.guaranteed}:undefined,shopDone:localStorage.getItem(shopKey)??undefined});}catch{}};
    read();window.addEventListener('gt-primos',read);window.addEventListener('storage',read);return()=>{window.removeEventListener('gt-primos',read);window.removeEventListener('storage',read);};},[]);
  const markShop=()=>{try{localStorage.setItem(shopKey,monthKey());}catch{}setLocal(l=>({...l,shopDone:monthKey()}));};
  return [local,markShop];
}

export default function Resources({data}) {
  const planner=usePlanner(),[local,markShop]=useLocal();
  const profile=data.profile??{},owned=items.filter(([key])=>data.materials?.[key]!==undefined);
  if(!profile.nickname&&!profile.uid&&!owned.length)return null;
  const tips=currencyAdvice(data,local),moraTip=tips.find(t=>t.title==='Réserve de moras basse');
  // Moras pour tous les personnages, vers la cible « Tous mes personnages » : fusionné avec l'alerte de réserve s'il y en a une.
  if(planner&&data.characters?.length){const m=moraNeeds(data,planner,goals.all.target),compact=n=>new Intl.NumberFormat('fr-FR',{notation:'compact',maximumFractionDigits:1}).format(n);
    const line=m.missing?`Il manque ${compact(m.missing)} moras pour monter tous vos personnages (${compact(m.needed)} au total, hors EXP).`:`Assez de moras pour monter tous vos personnages (${compact(m.needed)}, hors EXP).`;
    if(moraTip){moraTip.more=line;if(m.missing&&m.owned<m.needed/4)moraTip.tone='bad';}
    else tips.push({tone:m.missing?(m.owned<m.needed/4?'bad':'warn'):'ok',icon:'Mora',title:m.missing?'Moras insuffisants pour vos personnages':'Moras suffisants pour vos personnages',text:line});}
  const badge={bad:'Urgent',warn:'À surveiller',info:'Conseil',ok:'OK'};
  return <section className="panel" aria-label="Profil et monnaies du compte">
    <div className="section-heading"><div><span className="eyebrow">VOTRE COMPTE EN JEU</span><h2>{profile.nickname??'Profil'}</h2>
      {(profile.uid||profile.at||profile.adventureRank)&&<p>{[profile.adventureRank&&`Rang d’aventure ${profile.adventureRank}`,profile.worldLevel!==undefined&&`Niveau du monde ${profile.worldLevel}`,profile.uid&&`UID ${profile.uid}`,profile.at&&`relevé ${when(profile.at)}`].filter(Boolean).join(' · ')}</p>}</div></div>
    <ul className={s.grid}>{items.map(([key,label,color])=><li key={key} className={s.item} style={{'--c':color}} data-tone={key==='Mora'?moraTip?.tone:undefined} title={label}>
      <img src={`/assets/materials/${key}.png`} alt={label} width="40" height="40"/><strong>{data.materials?.[key]===undefined?'—':number(data.materials[key])}</strong>
      {key==='Mora'&&moraTip&&<i className={s.gauge} aria-hidden="true"><b style={{width:Math.max(2,Math.min(100,data.materials.Mora/moraFloor(profile.adventureRank)*100))+'%'}}/></i>}</li>)}</ul>
    {tips.length>0&&<ul className={s.tips} aria-label="Conseils">{tips.map(t=><li key={t.title} className={s.tip} data-tone={t.tone}>
      <img src={`/assets/materials/${t.icon}.png`} alt="" width="32" height="32"/>
      <div className={s.body}><div className={s.head}><strong>{t.title}</strong><span className={s.badge}>{t.badge??badge[t.tone]}</span></div>
        <p>{t.text}</p>{t.more&&<p>{t.more}</p>}
        {t.meter!==undefined&&<div className={s.meter}><i aria-hidden="true"><b style={{width:Math.max(2,Math.min(100,t.meter*100))+'%'}}/></i>{t.meterLabel&&<small>{t.meterLabel}</small>}</div>}
        {t.action==='shop'&&<button type="button" className={s.done} onClick={markShop}>C’est fait pour ce mois</button>}</div></li>)}</ul>}
  </section>;
}
