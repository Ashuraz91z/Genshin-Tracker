'use client';
import { number } from './Collection';
import Icon from './Icon';
import { currencyAdvice, moraFloor, monthKey } from '../lib/advice.mjs';
import { moraNeeds, goals, farmEstimate } from '../lib/planner.mjs';
import usePlanner from './usePlanner';
import { estimate } from './FarmToday';
import s from './Resources.module.css';

// Read by Kamera on the Paimon menu, the wish screen and the character screen.
// Couleur d'accent par monnaie (celle de l'objet en jeu).
const items=[['Primogem','Primogemmes','#7cc4ff'],['IntertwinedFate','Pierres de la fatalité','#c9a4ff'],['AcquaintFate','Pierres de la destinée','#ff9fc6'],
  ['MasterlessStarglitter','Astéries libres','#ffd36e'],['MasterlessStardust','Astrions libres','#ff9d6e'],['Mora','Moras','#e7bf7c']];
const fmt=n=>n.toLocaleString('fr-FR');

// prefs : réglages gardés sur le compte (pity saisie dans la prévision de primogemmes, mois des échanges à la boutique).
function useTips(data,prefs) {
  const planner=usePlanner();
  const local={wish:prefs.pity!==undefined?{pity:prefs.pity,guaranteed:!!prefs.guaranteed}:undefined,shopDone:prefs.shopDone??undefined};
  const tips=currencyAdvice(data,local),moraTip=tips.find(t=>t.title==='Réserve de moras basse');
  // Moras pour tous les personnages, vers la cible « Tous mes personnages » : fusionné avec l'alerte de réserve s'il y en a une.
  if(planner&&data.characters?.length){const m=moraNeeds(data,planner,goals.all.target),compact=n=>new Intl.NumberFormat('fr-FR',{notation:'compact',maximumFractionDigits:1}).format(n);
    const line=m.missing?`Il manque ${compact(m.missing)} moras pour monter tous vos personnages (${compact(m.needed)} au total, hors EXP).`:`Assez de moras pour monter tous vos personnages (${compact(m.needed)}, hors EXP).`;
    if(moraTip){moraTip.more=line;if(m.missing&&m.owned<m.needed/4)moraTip.tone='bad';}
    else tips.push({tone:m.missing?(m.owned<m.needed/4?'bad':'warn'):'ok',icon:'Mora',title:m.missing?'Moras insuffisants pour vos personnages':'Moras suffisants pour vos personnages',text:line});}
  return {tips,moraTip};
}

// Bande des six monnaies (maquette Stitch du 01/12/2026).
export function Currencies({data,prefs={}}) {
  const {moraTip}=useTips(data,prefs),floor=moraFloor(data.profile?.adventureRank),m=data.materials??{};
  if(!items.some(([key])=>m[key]!==undefined))return null;
  return <ul className={s.grid} aria-label="Monnaies du compte">{items.map(([key,label,color])=>{const value=m[key];
    return <li key={key} className={s.item} style={{'--c':color}} data-tone={key==='Mora'?moraTip?.tone:undefined}>
      <div className={s.top}><span className={s.label}>{label}</span><span className={s.icon}><img src={`/assets/materials/${key}.png`} alt="" width="36" height="36"/></span></div>
      <div className={s.value}><strong data-empty={value===undefined||undefined}>{value===undefined?'—':number(value)}</strong>
        {key==='Primogem'&&value>=160&&<small>≈ {number(Math.floor(value/160))} vœux</small>}
        {key==='Mora'&&value!==undefined&&<small>{Math.min(100,Math.round(value/floor*100))} %</small>}</div>
      {key==='Mora'&&value!==undefined&&<><i className={s.gauge} aria-hidden="true"><b style={{width:Math.max(2,Math.min(100,value/floor*100))+'%'}}/></i><span className={s.goal}><span>Conseillé</span><span>{number(floor)}</span></span></>}
    </li>;})}</ul>;
}

// « À faire aujourd'hui » : une seule liste, monnaies et donjons, triée par niveau d'importance.
// Les moras bloquent tout le reste quand la réserve est très basse (Urgent) ; sinon les donjons passent à égalité.
const levels={urgent:'Urgent',important:'Important',advice:'Conseillé'},rank={urgent:0,important:1,advice:2},fromTone={bad:'urgent',warn:'important',info:'advice'};
const avoid=(planner,domain)=>{const a=planner.domainFoes?.[domain]?.avoid;return a?.length?` Évitez une équipe ${a.join(' ou ')} : ennemis insensibles.`:'';};
const people=n=>n+(n>1?' personnages':' personnage');
function farmTasks(farm,catalogue) {
  if(!farm||farm.day!==farm.today)return [];
  const {plan,planner}=farm,out=[],mat=k=>catalogue?.materials?.[k]?.name??k;
  // Un donjon d'aptitudes et un d'armes, pour garder l'équilibre entre les deux.
  ['talent','weapon'].map(k=>plan.today.find(g=>g.kind===k)).filter(Boolean).forEach((g,i)=>out.push({level:i?'advice':'important',img:g.image,title:`${g.place} · ${g.name}`,
    text:`${g.kind==='talent'?'Livres d’aptitudes':'Matériaux d’arme'} pour ${people(g.who.length)}${g.short?` · il manque ${fmt(g.short.missing)} ${mat(g.short.key)}`:''}.${avoid(planner,g.domain)}`,estimate:g.estimate}));
  const a=plan.artifacts[0];if(a)out.push({level:'advice',icon:'flower',title:`Artéfacts · ${a.place}`,text:`${a.sets.join(', ')} : pièces faibles ou manquantes chez ${people(a.who.length)}.${avoid(planner,a.key)}`});
  const b=plan.other.find(g=>planner.drops?.[g.key]?.[0]?.b);if(b)out.push({level:'advice',img:b.image,title:`Boss · ${mat(b.key)}`,text:`Il en manque ${fmt(b.missing)} pour ${people(b.who.length)}.`,estimate:farmEstimate(planner.drops[b.key],b.missing)});
  return out;
}
export function Today({data,prefs={},onPrefs,farm,catalogue}) {
  // Les vœux sont déjà dans « Vos vœux à venir » : pas de doublon ici.
  const tips=useTips(data,prefs).tips.filter(t=>t.icon!=='IntertwinedFate'),markShop=()=>onPrefs?.({shopDone:monthKey()}).catch(()=>{});
  const tasks=[...tips.filter(t=>t.tone!=='ok').map(t=>({...t,level:fromTone[t.tone]??'advice',img:`/assets/materials/${t.icon}.png`})),...farmTasks(farm,catalogue)].sort((a,b)=>rank[a.level]-rank[b.level]);
  if(!tasks.length&&!items.some(([key])=>data.materials?.[key]!==undefined))return null;
  const per=Object.keys(levels).map(l=>[l,tasks.filter(t=>t.level===l).length]).filter(([,n])=>n);
  return <section className={s.today} aria-label="À faire aujourd’hui">
    <div className={s.heading}><div><h2>À faire aujourd’hui</h2>{per.map(([l,n])=><span key={l} className={s.count} data-level={l}>{n} {levels[l].toLocaleLowerCase('fr')}{n>1?'s':''}</span>)}</div><span className={s.reset}>Nouvelle journée à 4 h, heure du serveur</span></div>
    {tasks.length?<ul className={s.tips}>{tasks.map(t=><li key={t.title} className={s.tip} data-level={t.level}>
      <span className={s.tipIcon}>{t.img?<img src={t.img} alt="" width="24" height="24"/>:<Icon name={t.icon}/>}</span>
      <div className={s.body}><div className={s.head}><strong>{t.title}</strong><span className={s.badge}>{levels[t.level]}</span>{t.badge&&<span className={s.note}>{t.badge}</span>}</div>
        <p>{t.text}</p>{t.more&&<p>{t.more}</p>}
        {t.estimate&&estimate(t.estimate)&&<small className={s.estimate}>{estimate(t.estimate)}</small>}
        {t.meter!==undefined&&<div className={s.meter}><i aria-hidden="true"><b style={{width:Math.max(2,Math.min(100,t.meter*100))+'%'}}/></i>{t.meterLabel&&<small>{t.meterLabel}</small>}</div>}
        {t.action==='shop'&&<button type="button" className={s.done} onClick={markShop}>C’est fait pour ce mois</button>}</div></li>)}</ul>
      :<p className={s.calm}><Icon name="check"/>Rien d’urgent aujourd’hui.</p>}
    {farm&&<a className={s.more} href="#farm">Plan de farm détaillé<Icon name="arrow"/></a>}
  </section>;
}
