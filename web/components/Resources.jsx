'use client';
import { number } from './Collection';
import Icon from './Icon';
import { currencyAdvice, moraFloor, monthKey } from '../lib/advice.mjs';
import { moraNeeds, goals, farmEstimate } from '../lib/planner.mjs';
import usePlanner from './usePlanner';
import { useT } from './useLocale';
import { estimate } from './FarmToday';
import s from './Resources.module.css';

// Read by Kamera on the Paimon menu, the wish screen and the character screen.
// Couleur d'accent par monnaie (celle de l'objet en jeu).
const items=[['Primogem','Primogemmes','#7cc4ff'],['IntertwinedFate','Pierres de la fatalité','#c9a4ff'],['AcquaintFate','Pierres de la destinée','#ff9fc6'],
  ['MasterlessStarglitter','Astéries libres','#ffd36e'],['MasterlessStardust','Astrions libres','#ff9d6e'],['Mora','Moras','#e7bf7c']];

// prefs : réglages gardés sur le compte (pity saisie dans la prévision de primogemmes, mois des échanges à la boutique).
function useTips(data,prefs) {
  const t=useT(),planner=usePlanner();
  const local={wish:prefs.pity!==undefined?{pity:prefs.pity,guaranteed:!!prefs.guaranteed}:undefined,shopDone:prefs.shopDone??undefined};
  const tips=currencyAdvice(data,local),moraTip=tips.find(x=>x.title==='Réserve de moras basse');
  // Moras pour tous les personnages, vers la cible « Tous mes personnages » : fusionné avec l'alerte de réserve s'il y en a une.
  if(planner&&data.characters?.length){const m=moraNeeds(data,planner,goals.all.target),compact=n=>new Intl.NumberFormat(t.tag,{notation:'compact',maximumFractionDigits:1}).format(n);
    const line=m.missing?t('Il manque {missing} moras pour monter tous vos personnages ({needed} au total, hors EXP).',{missing:compact(m.missing),needed:compact(m.needed)}):t('Assez de moras pour monter tous vos personnages ({needed}, hors EXP).',{needed:compact(m.needed)});
    if(moraTip){moraTip.more=line;if(m.missing&&m.owned<m.needed/4)moraTip.tone='bad';}
    else tips.push({tone:m.missing?(m.owned<m.needed/4?'bad':'warn'):'ok',icon:'Mora',title:m.missing?'Moras insuffisants pour vos personnages':'Moras suffisants pour vos personnages',text:line});}
  return {tips,moraTip};
}

// Bande des six monnaies (maquette Stitch du 01/12/2026).
export function Currencies({data,prefs={}}) {
  const t=useT(),{moraTip}=useTips(data,prefs),floor=moraFloor(data.profile?.adventureRank),m=data.materials??{};
  if(!items.some(([key])=>m[key]!==undefined))return null;
  return <ul className={s.grid} aria-label={t('Monnaies du compte')}>{items.map(([key,label,color])=>{const value=m[key];
    return <li key={key} className={s.item} style={{'--c':color}} data-tone={key==='Mora'?moraTip?.tone:undefined}>
      <div className={s.top}><span className={s.label}>{t(label)}</span><span className={s.icon}><img src={`/assets/materials/${key}.png`} alt="" width="36" height="36"/></span></div>
      <div className={s.value}><strong data-empty={value===undefined||undefined}>{value===undefined?'—':number(value,t.tag)}</strong>
        {key==='Primogem'&&value>=160&&<small>{t(value<320?'≈ {n} vœu':'≈ {n} vœux',{n:number(Math.floor(value/160),t.tag)})}</small>}
        {key==='Mora'&&value!==undefined&&<small>{Math.min(100,Math.round(value/floor*100))} %</small>}</div>
      {key==='Mora'&&value!==undefined&&<><i className={s.gauge} aria-hidden="true"><b style={{width:Math.max(2,Math.min(100,value/floor*100))+'%'}}/></i><span className={s.goal}><span>{t('Conseillé')}</span><span>{number(floor,t.tag)}</span></span></>}
    </li>;})}</ul>;
}

// « À faire aujourd'hui » : une seule liste, monnaies et donjons, triée par niveau d'importance.
// Les moras bloquent tout le reste quand la réserve est très basse (Urgent) ; sinon les donjons passent à égalité.
// Seulement l'urgent et ce que le joueur a mis en priorité dans le plan de farm ; le reste y reste (retours de Lucas, 02/12/2026).
const levels={urgent:'Urgent',important:'Priorité'},counts={urgent:['{n} urgent','{n} urgents'],important:['{n} priorité','{n} priorités']},rank={urgent:0,important:1},fromTone={bad:'urgent',warn:'important'};
// Met les chiffres en gras pour qu'on les repère sans tout lire.
const emph=text=>String(text).split(/(\d(?:[\d\s\u202f.,]*\d)?(?:\s?[M%](?![\p{L}]))?)/u).map((p,i)=>i%2?<b key={i}>{p}</b>:p);
function farmTasks(farm,catalogue) {
  if(!farm||farm.day!==farm.today)return [];
  const {plan,planner,pinned}=farm,mat=k=>catalogue?.materials?.[k]?.name??k,on=g=>pinned.includes(g.key),foes=d=>planner.domainFoes?.[d]?.avoid??[];
  return [
    ...plan.today.filter(on).map(g=>({key:g.key,img:g.image,title:g.place,sub:g.name,missing:g.short&&[g.short.missing,mat(g.short.key)],avoid:foes(g.domain),estimate:g.estimate,who:g.who})),
    ...plan.artifacts.filter(on).map(g=>({key:g.key,icon:'flower',title:g.place,sub:g.sets.join(', '),avoid:foes(g.key),who:g.who})),
    ...plan.other.filter(on).map(g=>({key:g.key,img:g.image,title:mat(g.key),sub:'Boss et ressources du monde',missing:[g.missing,''],estimate:farmEstimate(planner.drops?.[g.key],g.missing),who:g.who}))
  ].map(t=>({...t,level:'important',chosen:true}));
}
export function Today({data,prefs={},onPrefs,farm,catalogue}) {
  const t=useT();
  // Les vœux sont déjà dans « Vos vœux à venir » : pas de doublon ici.
  const tips=useTips(data,prefs).tips.filter(x=>x.icon!=='IntertwinedFate'),markShop=()=>onPrefs?.({shopDone:monthKey()}).catch(()=>{});
  // L'échange du mois reste affiché jusqu'à « C'est fait pour ce mois ».
  const level=x=>x.action==='shop'?'important':fromTone[x.tone];
  const tasks=[...tips.filter(level).map(x=>({...x,key:x.title,level:level(x),img:`/assets/materials/${x.icon}.png`})),...farmTasks(farm,catalogue)].sort((a,b)=>rank[a.level]-rank[b.level]);
  if(!tasks.length&&!farm&&!items.some(([key])=>data.materials?.[key]!==undefined))return null;
  const per=Object.keys(levels).map(l=>[l,tasks.filter(x=>x.level===l).length]).filter(([,n])=>n);
  const face=k=>{const c=catalogue?.characters?.[k];return c?.portrait?<img key={k} src={c.portrait} width="24" height="24" alt={c.name} title={c.name}/>:null;};
  return <section className={s.today} aria-label={t('À faire aujourd’hui')}>
    <div className={s.heading}><div><h2>{t('À faire aujourd’hui')}</h2>{per.map(([l,n])=><span key={l} className={s.count} data-level={l}>{t(counts[l][n>1?1:0],{n})}</span>)}</div><span className={s.reset}>{t('Nouvelle journée à 4 h, heure du serveur')}</span></div>
    {tasks.length>0&&<ul className={s.tips}>{tasks.map(k=><li key={k.key} className={s.tip} data-level={k.level}>
      <span className={s.tipIcon}>{k.img?<img src={k.img} alt="" width="24" height="24"/>:<Icon name={k.icon}/>}</span>
      <div className={s.body}><div className={s.head}><strong>{t(k.title)}</strong><span className={s.badge} title={k.chosen?t('Vous l’avez mis en priorité dans le plan de farm'):k.level==='urgent'?t('Bloque la progression de vos personnages'):undefined}>{k.chosen?t('Votre priorité'):t(levels[k.level])}</span>{k.badge&&<span className={s.note}>{t(k.badge)}</span>}</div>
        {k.sub&&<span className={s.sub}>{t(k.sub)}</span>}
        {k.text&&<p>{emph(t(k.text))}</p>}
        {(k.missing||k.avoid?.length>0||k.estimate)&&<div className={s.facts}>
          {k.missing&&<span>{t.rich('Il manque {n} {name}',{n:<b>{k.missing[0].toLocaleString(t.tag)}</b>,name:k.missing[1]})}</span>}
          {k.avoid?.length>0&&<span className={s.avoid}>{t('Évitez {list} : ennemis insensibles',{list:k.avoid.map(a=>t(a)).join(t.locale==='en'?' and ':' et ')})}</span>}
          {k.estimate&&estimate(k.estimate,t)&&<span className={s.estimate}>{estimate(k.estimate,t)}</span>}</div>}
        {k.who?.length>0&&<span className={s.who}><em>{t('Pour')}</em>{k.who.slice(0,8).map(face)}{k.who.length>8&&<small>+{k.who.length-8}</small>}</span>}
        {k.meter!==undefined&&<div className={s.meter}><i aria-hidden="true"><b style={{width:Math.max(2,Math.min(100,k.meter*100))+'%'}}/></i>{k.meterLabel&&<small>{t(k.meterLabel)}</small>}</div>}
        {k.action==='shop'&&<button type="button" className={s.done} onClick={markShop}>{t('C’est fait pour ce mois')}</button>}</div></li>)}</ul>}
    {farm&&!farmTasks(farm,catalogue).length&&<p className={s.calm}><Icon name="star"/><span>{t.rich('Choisissez vos donjons, boss ou artéfacts avec {b} dans le plan de farm : ils s’afficheront ici chaque jour où ils sont ouverts.',{b:<b>{t('Mettre en priorité')}</b>})}</span></p>}
    {!farm&&!tasks.length&&<p className={s.calm}><Icon name="check"/>{t('Rien d’urgent aujourd’hui.')}</p>}
    {farm&&<a className={s.more} href="#farm">{t('Plan de farm détaillé')}<Icon name="arrow"/></a>}
  </section>;
}
