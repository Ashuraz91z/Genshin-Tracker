'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from './useLocale';
import s from './features.module.css';
import { recommendTeams, adviseTeam, buildScore } from '../lib/recommend.mjs';
const storageKey='gt-main-team';
function Portraits({keys,catalogue}) {const t=useT();return <div className={s.who}>{keys.map(k=><Link key={k} href={t.L('/characters/'+encodeURIComponent(k))} title={catalogue.characters?.[k]?.name??k}>{catalogue.characters?.[k]?.portrait?<img src={catalogue.characters[k].portrait} width="48" height="48" alt={catalogue.characters[k].name??k}/>:k}</Link>)}</div>;}
export default function Recommendations({data,catalogue,teams,onSave}) {
  const t=useT();
  const [main,setMain]=useState('auto'),[onlyComplete,setOnlyComplete]=useState(true),[saved,setSaved]=useState({}),[error,setError]=useState('');
  useEffect(()=>{try{const v=localStorage.getItem(storageKey);if(v)setMain(v);}catch{}},[]);
  const choose=v=>{setMain(v);try{localStorage.setItem(storageKey,v);}catch{}};
  const name=k=>catalogue.characters?.[k]?.name??k;
  const auto=[...data.characters].sort((a,b)=>buildScore(b.key,data,catalogue)-buildScore(a.key,data,catalogue)).slice(0,4).map(c=>c.key);
  const team=teams.find(x=>x.id===main),keys=team?.characters??auto,advice=adviseTeam(keys,data,catalogue);
  const recos=recommendTeams(data,catalogue,12).filter(x=>!onlyComplete||x.coverage===1);
  async function add(x){setError('');try{await onSave({name:x.name,characters:x.picked,duration:20,enemyLevel:100,resistance:10,iterations:100,rotation:'',energy:'normal'});setSaved(p=>({...p,[x.id]:true}));}catch(e){setError(e.message);}}
  return <section style={{marginBottom:24}}>
    <section className="panel"><div className="section-heading"><div><span className="eyebrow">{t('VOTRE ÉQUIPE PRINCIPALE')}</span><h2>{team?.name??t('Vos 4 personnages les plus investis')}</h2></div>
      <label className="select-label">{t('Équipe principale')}<select value={team?main:'auto'} onChange={e=>choose(e.target.value)}><option value="auto">{t('Automatique (plus investis)')}</option>{teams.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
      <Portraits keys={keys} catalogue={catalogue}/>
      {advice.archetype&&<p style={{marginTop:12}}>{t.rich('Ressemble à {name} : {text}',{name:<strong>{t(advice.archetype.name)}</strong>,text:t(advice.archetype.text)})}</p>}
      <div className={s.verdict}><div className={s.good}><h4>{t('Ce qui va bien')}</h4>{advice.analysis.good.length?<ul>{advice.analysis.good.map(x=><li key={x}>{t(x)}</li>)}</ul>:<p className="muted">{t('Rien de marquant.')}</p>}</div><div className={s.bad}><h4>{t('À corriger')}</h4>{advice.analysis.bad.length?<ul>{advice.analysis.bad.map(x=><li key={x}>{t(x)}</li>)}</ul>:<p className="muted">{t('Aucun point faible détecté.')}</p>}</div></div>
      {advice.swaps.length>0&&<><h4>{t('Changements suggérés')}</h4><p className="muted" style={{margin:'4px 0 0',fontSize:13}}>{t('Personnages que vous possédez et qui correspondent à l’archétype de l’équipe.')}</p><ul className="tips-list">{advice.swaps.map(w=><li key={w.add}><Link href={t.L('/characters/'+encodeURIComponent(w.add))}>{catalogue.characters?.[w.add]?.portrait&&<img src={catalogue.characters[w.add].portrait} width="36" height="36" alt=""/>}<span><strong>{w.remove?t('Remplacer {remove} par {add}',{remove:name(w.remove),add:name(w.add)}):t('Ajouter {add}',{add:name(w.add)})}</strong><small>{t(w.text)}</small></span></Link></li>)}</ul></>}
      <h4 style={{marginTop:16}}>{t('Quoi investir en premier')}</h4><p className="muted" style={{margin:'4px 0 0',fontSize:13}}>{t('Du moins investi au plus investi (score sur 100). Le premier est celui qui gagnera le plus à être amélioré.')}</p><ol className={s.steps}>{advice.invest.map((m,i)=><li key={m.key}><span className={`${s.tag} ${i===0?s.high:m.score>75?s.low:s.mid}`}>{i===0?t('D’abord'):t('{n}e',{n:i+1})}</span><strong>{name(m.key)} <small className="muted">· {m.score}/100</small></strong><p><Link className="text-button inline" href={t.L('/characters/'+encodeURIComponent(m.key))}>{t('Voir son guide ↗')}</Link></p></li>)}</ol>
      <p className="simulation-note">{t.rich('Pour comparer les dégâts actuels et atteignables, ouvrez cette équipe dans {link}.',{link:<Link className="text-button inline" href={t.L('/teams')}>{t('Équipes')}</Link>})}</p></section>
    <section className="panel" style={{marginTop:24}}><div className="section-heading"><div><span className="eyebrow">{t('AVEC VOTRE BOX')}</span><h2>{t('Les meilleures équipes à construire')}</h2></div><label className="glass-toggle"><span>{t('Équipes complètes uniquement')}</span><input type="checkbox" checked={onlyComplete} onChange={e=>setOnlyComplete(e.target.checked)}/></label></div>
      <p className="muted">{t('Classement : couverture de l’archétype avec vos personnages, préférence des choix et niveau d’investissement actuel. Liste d’archétypes interne, inspirée des équipes communautaires courantes.')}</p>
      <details className="muted" style={{fontSize:13,marginTop:8}}><summary style={{cursor:'pointer'}}>{t('Comment sont calculés le score et l’investissement ?')}</summary>
        <p style={{marginTop:8}}>{t.rich('{b} : niveau du personnage (30 %, sur 90), aptitudes (25 %, les trois niveaux sur 10), artéfacts équipés (20 %, sur 5), valeur CRIT des artéfacts (15 %, plafonnée à 180) et niveau de l’arme (10 %, sur 90).',{b:<strong>{t('Investissement d’un personnage (sur 100)')}</strong>})}</p>
        <p style={{marginTop:6}}>{t.rich('{b} : moyenne de l’investissement de ses membres.',{b:<strong>{t('Investissement d’une équipe')}</strong>})}</p>
        <p style={{marginTop:6}}>{t.rich('{b} : couverture de l’archétype (personnages possédés sur 4, pondérée à 55), préférence des choix (le meilleur personnage possédé pour chaque emplacement, pondéré à 15) et investissement (pondéré à 30 %), multipliés par un coefficient propre à l’archétype. Sans personnage central de l’archétype, le score ne tient compte que de la couverture. Plafonné à 100.',{b:<strong>{t('Score d’une équipe (sur 100)')}</strong>})}</p>
      </details>
      {error&&<p className="field-error" role="alert">{t(error)}</p>}
      <div className={s.members} style={{marginTop:12}}>{recos.map((x,i)=><article className={s.member} key={x.id}><header><span className={`${s.tag} ${x.coverage===1?s.low:s.mid}`}>#{i+1} · {t(x.tag)}</span>{t(x.name)}</header><Portraits keys={x.picked} catalogue={catalogue}/><p className="muted" style={{margin:0,fontSize:13}}>{t(x.text)}</p>
        <div className={s.bar}><i style={{width:Math.min(100,x.score)+'%'}}/></div><small className="muted">{t('Score {score}/100 · investissement moyen {build}/100',{score:x.score,build:x.build})}</small>
        {x.missing.length>0&&<small className="field-error">{t('Il manque :')} {x.missing.map(m=>m.slice(0,3).map(name).join(' '+t('ou')+' ')).join(' · ')}</small>}
        <button className="button secondary" disabled={saved[x.id]} onClick={()=>add(x)}>{saved[x.id]?t('Ajoutée à vos équipes ✓'):t('Ajouter à mes équipes')}</button></article>)}</div>
      {!recos.length&&<p className="muted">{t('Aucune équipe d’archétype ne correspond encore à votre box. Décochez « complètes uniquement » ou importez vos personnages.')}</p>}</section>
  </section>;
}
