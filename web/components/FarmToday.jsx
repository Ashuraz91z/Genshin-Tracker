'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import s from './features.module.css';
import usePlanner from './usePlanner';
import { goalPlan, goals, dayNames, farmEstimate, upgradeGuide } from '../lib/planner.mjs';
import Select from './Select';
import Icon from './Icon';
import { useT } from './useLocale';
import { translate } from '../lib/i18n.mjs';
const kinds=[['talent','Livres d’aptitudes','pour les aptitudes de'],['weapon','Matériaux d’arme','pour l’arme de']];
const store='genshin-tracker-farm-goal';
// Cibler un personnage (sa clé) ou une équipe (teamFocus(id)) dans « Quoi farmer » (lu au prochain affichage).
export const teamFocus=id=>'team:'+id;
export function setFarmFocus(key){try{const v=JSON.parse(localStorage.getItem(store)??'null')??{};localStorage.setItem(store,JSON.stringify({...v,focus:key}));}catch{}}
const count=(n,t)=>t(n>1?'{n} personnages':'{n} personnage',{n});
const stars=(r,t)=>r?<span className={s.rarity} aria-label={t('{n} étoiles',{n:r})}>{'★'.repeat(r)}</span>:null;
// t optionnel : sans lui, texte français (utilisable hors composant).
const frT=(x,v)=>translate('fr',x,v);frT.tag='fr-FR';
export const estimate=(e,t=frT)=>{const f=n=>n.toLocaleString(t.tag);return e.runs?t(e.runs>1?'≈ {n} combats':'≈ {n} combat',{n:f(e.runs)})+' · '+t('{n} résine',{n:f(e.resin)})+' · '+t(e.days>1?'{n} jours de résine':'{n} jour de résine',{n:f(e.days)}):e.kills?t('≈ {n} ennemis à vaincre',{n:f(e.kills)}):null;};
// État du plan (objectif, jour, personnage ciblé) et calcul : partagé par « À faire aujourd’hui » et le plan détaillé.
// prefs/onPrefs : priorités choisies par le joueur (sur le compte) ; sans compte (démo), elles restent dans la page.
export function useFarmPlan(data,catalogue,teams=[],prefs={},onPrefs) {
  const [pins,setPins]=useState(null),pinned=pins??prefs.farmPriority??[];
  const togglePin=key=>{const next=pinned.includes(key)?pinned.filter(k=>k!==key):[...pinned,key];setPins(next);onPrefs?.({farmPriority:next}).catch(()=>{});};
  const planner=usePlanner(),today=new Date().getDay(),[day,setDay]=useState(today),[goal,setGoal]=useState('all'),[picked,setPicked]=useState([]),[focus,setFocus]=useState('');
  useEffect(()=>{try{const v=JSON.parse(localStorage.getItem(store)??'null');if(v){if(goals[v.goal]){setGoal(v.goal);setPicked(v.picked??[]);}setFocus(v.focus??'');}}catch{}},[]);
  const persist=next=>{try{localStorage.setItem(store,JSON.stringify({goal,picked,focus,...next}));}catch{}};
  const save=(g,p)=>{setGoal(g);setPicked(p);persist({goal:g,picked:p});};
  const pickFocus=k=>{setFocus(k);persist({focus:k});};
  if(!planner||!data.characters?.length)return null;
  // Personnage ou équipe ciblés : on ne farme que pour eux, jusqu'à la cible « Tous mes personnages ».
  const focusChar=data.characters.find(c=>c.key===focus),focusTeam=teams.find(x=>teamFocus(x.id)===focus);
  const mode=focusChar||focusTeam?{teams:0,target:goals.all.target}:goals[goal],slots=Math.min(mode.teams,teams.length);
  const chosen=Array.from({length:slots},(_,i)=>teams.find(t=>t.id===picked[i])??teams[i]);
  const keys=focusChar?[focusChar.key]:focusTeam?focusTeam.characters:mode.teams&&slots?[...new Set(chosen.flatMap(t=>t.characters))]:null;
  const plan=goalPlan(data,catalogue,planner,keys,mode.target,day);
  const guide=focusChar&&upgradeGuide(focusChar,data,catalogue,planner,day),owned=data.materials?.Mora??0;
  return {planner,today,day,setDay,goal,save,picked,pickFocus,focusChar,focusTeam,mode,chosen,plan,guide,owned,teams,pinned,togglePin};
}
// Seul (démo de la landing) : calcule son propre plan.
export default function FarmToday({data,catalogue,teams=[]}) {return <FarmPlan data={data} catalogue={catalogue} farm={useFarmPlan(data,catalogue,teams)} detail={false}/>;}
export function FarmPlan({data,catalogue,farm,detail=true}) {
  const t=useT();
  if(!farm)return null;
  const fmt=n=>n.toLocaleString(t.tag),{planner,today,day,setDay,goal,save,picked,pickFocus,focusChar,focusTeam,mode,chosen,plan,guide,owned,teams,pinned,togglePin}=farm,top=plan.today[0];
  const pin=key=>{const on=pinned.includes(key);return <button type="button" className={s.pin} aria-pressed={on} onClick={()=>togglePin(key)} title={on?t('Retirer de « À faire aujourd’hui »'):t('Afficher dans « À faire aujourd’hui » jusqu’à ce que vous le retiriez')}><Icon name={on?'check':'star'}/>{on?t('En priorité'):t('Mettre en priorité')}</button>;};
  const name=k=>catalogue.characters?.[k]?.name??k,dn=t(dayNames[day]),en=t.locale==='en',when=day===today?t('aujourd’hui'):en?dn:dn.toLowerCase(),on=day===today?t('aujourd’hui'):en?'on '+dn:dn.toLowerCase();
  const who=list=><span className={s.who}><em>{t('Pour')}</em>{list.slice(0,6).map(k=><Link key={k} href={t.L('/characters/'+encodeURIComponent(k))} title={name(k)} aria-label={name(k)}>{catalogue.characters?.[k]?.portrait?<img src={catalogue.characters[k].portrait} width="28" height="28" alt=""/>:name(k)}</Link>)}{list.length>6&&<small>+{list.length-6}</small>}</span>;
  // Ennemis du donjon (épreuve la plus haute) : éléments conseillés et élément auquel ils sont insensibles.
  const foes=domain=>{const a=planner.domainFoes?.[domain]?.avoid;return a?.length>0&&<small className={s.avoid}>{t('Évitez une équipe {list} : ces ennemis y sont insensibles',{list:a.map(x=>t(x)).join(en?' or ':' ou ')})}</small>;};
  const where=domain=>{const p=planner.domainPlaces?.[domain];return p&&<span className={s.place}><span><Icon name="pin"/>{p[0]} · {p[1]}</span></span>;};
  const tier=(g,why)=>g.tier&&<span className={s.tier}><b>{t('Épreuve {n}',{n:g.tier[0]})}</b><small>{plan.rank>=g.tier[1]?t('ouverte pour vous'):t('RA {n}+',{n:g.tier[1]})}{why?' · '+why:''}</small>{g.tier[2]&&<small>{t('Pas encore RA {n} ? Faites l’épreuve {m}.',{n:g.tier[1],m:g.tier[2]})}</small>}</span>;
  const lacks=g=>g.short&&t('il manque {n} {name}',{n:fmt(g.short.missing),name:catalogue.materials?.[g.short.key]?.name??g.short.key});
  const days=g=>g.days.map(d=>t(dayNames[d]).slice(0,3)).join(', ')+', '+t('Dimanche').slice(0,3);
  return <section className="panel farm-today" id="farm" aria-label={t('Quoi farmer')}><div className="section-heading"><div>{detail?<><span className="eyebrow">{t('DÉTAIL PAR DONJON')}</span><h2>{t('Plan de farm · {when}',{when})}</h2></>:<><span className="eyebrow">{t('VOTRE PRIORITÉ DU JOUR')}</span><h2>{t('Quoi farmer {when}',{when:on})}</h2></>}</div></div>
    <div className={s.farmTeams}><label>{t('Personnage ciblé')}<Select aria-label={t('Personnage ciblé')} value={focusChar?.key??''} onChange={e=>pickFocus(e.target.value)}><option value="">{t('Tous mes personnages')}</option>{[...data.characters].sort((a,b)=>name(a.key).localeCompare(name(b.key),t.locale)).map(c=><option key={c.key} value={c.key}>{name(c.key)}</option>)}</Select></label>
      {teams.length>0?<label>{t('Équipe ciblée')}<Select aria-label={t('Équipe ciblée')} value={focusTeam?.id??''} onChange={e=>pickFocus(e.target.value&&teamFocus(e.target.value))}><option value="">{t('Aucune')}</option>{teams.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</Select></label>:detail&&<Link className="text-button" style={{alignSelf:'end'}} href={t.L('/teams')}>{t('Créer une équipe pour la cibler')}</Link>}</div>
    {focusChar?<>{guide&&<p className="muted">{t.rich('Pour {name} jusqu’au niveau 90 et aptitudes 10 : {mats}, {mora} moras nécessaires, {owned} possédées{short}.',{name:<strong>{name(focusChar.key)}</strong>,mats:guide.missing.length?t('{n} matériau(x) manquant(s)',{n:guide.missing.length}):t('matériaux complets'),mora:fmt(guide.mora),owned:fmt(owned),short:guide.mora>owned?t(' (il en manque {n})',{n:fmt(guide.mora-owned)}):''})} <Link href={t.L('/characters/'+encodeURIComponent(focusChar.key))}>{t('Détail sur sa fiche')}</Link>. <button className="text-button" onClick={()=>pickFocus('')}>{t('Revenir à tous mes personnages')}</button></p>}</>
    :focusTeam?<p className="muted">{t.rich('Tout ce qui est utile à {names}, jusqu’au niveau 90 et aptitudes 10.',{names:<strong>{focusTeam.characters.map(name).join(', ')}</strong>})} <button className="text-button" onClick={()=>pickFocus('')}>{t('Revenir à tous mes personnages')}</button></p>
    :<><p className={s.farmLabel} id="farm-goal">{t('Objectif')}</p><div className={s.days} role="group" aria-labelledby="farm-goal">{Object.entries(goals).map(([k,g])=><button key={k} aria-pressed={k===goal} onClick={()=>save(k,picked)}>{t(g.label)}</button>)}</div></>}
    {mode.teams>0&&(teams.length?<><p className="muted">{t(mode.label)} : {t(mode.hint)}.</p><div className={s.farmTeams}>{chosen.map((c,i)=><label key={i}>{t('Équipe {n}',{n:i+1})}<Select aria-label={t('Équipe {n}',{n:i+1})} value={c.id} onChange={e=>{const p=chosen.map(c=>c.id);p[i]=e.target.value;save(goal,p);}}>{teams.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</Select></label>)}{teams.length<mode.teams&&<p className="muted">{t.rich('{n} équipe(s) de plus conseillée(s) : {link}.',{n:mode.teams-teams.length,link:<Link href={t.L('/teams')}>{t('créez-les dans Équipes')}</Link>})}</p>}</div></>
      :<p className="muted">{t.rich('Créez d’abord vos équipes dans {link} : le plan se calcule à partir d’elles. En attendant, tous vos personnages sont comptés.',{link:<Link href={t.L('/teams')}>{t('Équipes')}</Link>})}</p>)}
    <p className={s.farmLabel} id="farm-day">{t('Jour')}</p><div className={s.days} role="group" aria-labelledby="farm-day">{[1,2,3,4,5,6,0].map(d=><button key={d} aria-pressed={d===day} onClick={()=>setDay(d)}>{d===today?t('Aujourd’hui'):t(dayNames[d]).slice(0,3)}</button>)}</div>
    {plan.rank>0&&<p className="muted">{t.rich('Rang d’aventure estimé : {rank}, d’après vos élévations{end}',{rank:<strong>{t('{n} ou plus',{n:plan.rank})}</strong>,end:plan.rank>=45?t(' : toutes les épreuves des donjons sont ouvertes.'):'.'})}</p>}
    {top?(day===0&&<p className={s.farmLead}>{t('Le dimanche, tous les donjons sont ouverts.')}</p>)
      :(focusChar||focusTeam)&&plan.later[0]?<p className={s.farmLead}>{t.rich('Rien d’utile à farmer {when} pour {name}. Prochain donjon : {place} ({days}).',{when:on,name:focusTeam?focusTeam.name:name(focusChar.key),place:<strong>{plan.later[0].place}</strong>,days:days(plan.later[0])})}</p>
      :<p className={s.farmLead}>{t('Aucun donjon de livres ou d’armes utile {when}',{when:on})}{plan.other.length||plan.artifacts.length?t(' : profitez-en pour les boss et les artéfacts ci-dessous.'):t('. Tout est déjà au niveau visé.')}</p>}
    {kinds.map(([kind,title,purpose])=>{const items=plan.today.filter(g=>g.kind===kind);return items.length>0&&<div key={kind} className={s.farmGroup} data-tone={kind}><h3>{t(title)} · {t('ouvert {when}',{when:on})}</h3>
      <ul className={s.farmList}>{items.map(g=><li key={g.key}>{g.image&&<img src={g.image} width="44" height="44" alt="" loading="lazy"/>}<div>{pin(g.key)}<strong>{g.place}</strong>{where(g.domain)}{tier(g,lacks(g))}<span>{g.name}</span>{foes(g.domain)}{g.estimate&&<span className={s.farmTime}>{estimate(g.estimate,t)}</span>}{who(g.who)}</div></li>)}</ul></div>;})}
    {plan.artifacts.length>0&&<div className={s.farmGroup} data-tone="artifact"><h3>{t('Artéfacts · tous les jours')}</h3><ul className={s.farmList}>{plan.artifacts.slice(0,focusTeam?undefined:4).map(g=><li key={g.key}><div>{pin(g.key)}<strong>{g.place}</strong>{where(g.key)}{tier(g,t('pour les pièces 5★'))}<span>{g.sets.join(', ')}</span>{foes(g.key)}{who(g.who)}</div></li>)}</ul></div>}
    {plan.other.length>0&&<div className={s.farmGroup} data-tone="world"><h3>{t('Boss et ressources du monde · tous les jours')}</h3><ul className={s.farmList}>{plan.other.slice(0,focusTeam?undefined:8).map(g=>{const e=farmEstimate(planner.drops?.[g.key],g.missing),r=catalogue.materials?.[g.key]?.rarity;const b=planner.drops?.[g.key]?.[0]?.b;return <li key={g.key} data-foe={b===2?'weekly':b?'boss':b===0?'mob':undefined}>{g.image&&<img src={g.image} width="44" height="44" alt="" loading="lazy"/>}<div>{pin(g.key)}<strong>{g.name}</strong>{stars(r,t)}<small>{t('il en manque {n}',{n:fmt(g.missing)})}</small>{e?<span className={s.foes}><em>{t(e.where.split(' : ')[0])}</em>{planner.drops[g.key].map(f=>f.i?<img key={f.n} src={'/assets/enemies/'+f.i+'.webp'} width="40" height="40" alt={f.n} title={f.n} loading="lazy"/>:<b key={f.n}>{f.n}</b>)}</span>:r===0&&<span>{t('Spécialité locale : à ramasser dans le monde')}</span>}{e&&estimate(e,t)&&<span className={s.farmTime}>{estimate(e,t)}</span>}{who(g.who)}</div></li>;})}</ul><p className="muted">{t('Temps estimés au niveau du monde 8 (rang d’aventure 55 et plus), sans compter la synthèse. Plus bas, les boss donnent moins et les matériaux 3★ des ennemis ne tombent que sur les ennemis de niveau 60 et plus.')}</p></div>}
    {plan.later.length>0&&<details className={s.farmGroup} data-tone="later"><summary>{t('Les autres jours ({n})',{n:plan.later.length})}</summary><ul className={s.farmLater}>{plan.later.map(g=><li key={g.key}><span>{days(g)}</span><strong>{g.place}</strong><small>{planner.domainPlaces?.[g.domain]?.[0]&&planner.domainPlaces[g.domain][0]+' · '}{g.name}{g.tier?' · '+t('épreuve {n}',{n:g.tier[0]}):''} · {count(g.who.length,t)}</small></li>)}</ul></details>}
  </section>;
}
