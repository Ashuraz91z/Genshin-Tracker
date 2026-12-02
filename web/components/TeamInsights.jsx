'use client';
import Select from './Select';
import { useEffect, useRef, useState } from 'react';
import s from './features.module.css';
import usePlanner from './usePlanner';
import { useT } from './useLocale';
import { number } from './Collection';
import { buildSimulation } from '../lib/simulation.mjs';
import { analyzeTeam, scenarioData, weaponChoices, defaultWeapon } from '../lib/team.mjs';
// Les 3 niveaux de dégâts : même équipe et même rotation, seul l'équipement change (retour de Lucas : rendre ça explicite).
// [mode, nom, question, ce qui est pris en compte]
const tiers=[['current','Aujourd’hui','Ce que fait votre équipe telle qu’elle est.',['Niveaux, aptitudes et constellations scannés','Armes et artéfacts actuellement équipés']],
  ['inventory','Avec ce que vous avez','Ce qu’elle ferait en montant ce que vous possédez déjà, sans nouveau vœu.',['Personnages niveau 90, aptitudes niveau 10','Meilleure arme de votre inventaire, montée au 90','Meilleurs artéfacts de votre inventaire, renforcés (ou farmés si vous n’en avez pas)','Constellations actuelles']],
  ['ideal','Au maximum du jeu','Son plafond si vous aviez tout : utile pour savoir quoi viser.',['Meilleure arme du jeu pour chacun','Constellations et raffinements réglables ci-dessous','Artéfacts bien farmés, ou les vôtres s’ils sont meilleurs']]];
function run(config,iterations,onProgress,t){
  return new Promise((resolve,reject)=>{const w=new Worker('/simulator/worker.js'),timer=setTimeout(()=>{w.terminate();reject(Error(t('Simulation interrompue après 60 secondes.')));},60000);
    w.onerror=e=>{clearTimeout(timer);w.terminate();reject(Error(t('Le moteur n’a pas pu démarrer : {reason}',{reason:e.message??t('navigateur incompatible')})));};
    w.onmessage=({data:m})=>{if(m.error){clearTimeout(timer);w.terminate();reject(Error(m.error));}else if(m.done){clearTimeout(timer);w.terminate();resolve(m.stats);}else if(m.progress)onProgress(m.progress);};
    w.postMessage({config,iterations});run.stop=()=>{clearTimeout(timer);w.terminate();reject(Error(t('Simulation arrêtée.')));};});
}
export default function TeamInsights({draft,data,catalogue,metadata}) {
  const t=useT();
  const planner=usePlanner(),[opts,setOpts]=useState({constellation:'0',refinement:'1',artifacts:'upgrade'}),[results,setResults]=useState({}),[status,setStatus]=useState(''),[error,setError]=useState('');
  const alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;run.stop?.();};},[]);
  const keys=draft.characters.filter(Boolean),analysis=analyzeTeam(keys,data,catalogue);
  const member=(key,field,value)=>setOpts(o=>({...o,[key]:{...o[key],[field]:value}}));
  const perChar=mode=>Object.fromEntries(keys.map(k=>[k,{...opts[k],constellation:opts[k]?.constellation??opts.constellation,refinement:opts[k]?.refinement??opts.refinement,artifacts:opts.artifacts,weapon:mode==='ideal'?opts[k]?.idealWeapon:opts[k]?.weapon}]));
  const configs=metadata&&planner&&keys.length?Object.fromEntries(tiers.map(([mode])=>{const d=mode==='current'?data:scenarioData(mode,keys,data,catalogue,metadata,planner,perChar(mode));return [mode,buildSimulation({...draft,characters:keys},d,catalogue,metadata)];})):{};
  async function simulateAll(){
    setError('');const next={};
    for(const [mode,label] of tiers){const c=configs[mode];if(!c||c.issues.length){next[mode]={issues:c?.issues??[]};continue;}
      try{setStatus(t(label)+'…');const stats=await run(c.config,Number(draft.iterations),p=>alive.current&&setStatus(`${t(label)} · ${p}/${draft.iterations}`),t);next[mode]={stats,config:c.config};if(alive.current)setResults({...next});}
      catch(e){if(alive.current)setError(e.message);break;}}
    if(alive.current){setResults({...next});setStatus('');}
  }
  const dps=mode=>results[mode]?.stats&&results[mode].config===configs[mode]?.config?results[mode].stats.dps.mean:null;
  const best=Math.max(...tiers.map(([m])=>dps(m)??0),1);
  return <section className="panel team-result" aria-label={t('Analyse de l’équipe')}>
    <div className="section-heading"><div><span className="eyebrow">{t('ANALYSE ET POTENTIEL')}</span><h2>{draft.name||t('Votre équipe')}</h2></div><div className="team-sim-actions"><button className="button primary" disabled={!!status||!keys.length||!metadata||!planner} onClick={simulateAll}>{status?t('Simulation · {status}',{status}):t('Calculer les 3 niveaux de dégâts')}</button>{status&&<button className="button secondary" onClick={()=>run.stop?.()}>{t('Arrêter')}</button>}</div></div>
    {keys.length>0&&<div className={s.verdict}><div className={s.good}><h4>{t('Ce qui va bien')}</h4>{analysis.good.length?<ul>{analysis.good.map(x=><li key={x}>{t(x)}</li>)}</ul>:<p className="muted">{t('Rien de marquant pour l’instant.')}</p>}</div><div className={s.bad}><h4>{t('À corriger')}</h4>{analysis.bad.length?<ul>{analysis.bad.map(x=><li key={x}>{t(x)}</li>)}</ul>:<p className="muted">{t('Aucun point faible détecté.')}</p>}</div></div>}
    {keys.length>0&&<div className={s.levelsIntro}><h3>{t('Combien de dégâts peut faire cette équipe ?')}</h3><p>{t('On simule le même combat trois fois, avec la même rotation : seul l’équipement change. L’écart entre deux niveaux montre ce que vous gagnez en progressant.')}</p></div>}
    <ol className={s.levels}>{tiers.map(([mode,label,question,facts],i)=>{const v=dps(mode),cur=dps('current'),r=results[mode],issues=r?.issues??configs[mode]?.issues??[];return <li className={s.level} key={mode}>
      <div className={s.levelHead}><span className={s.levelNum} aria-hidden="true">{i+1}</span><div><h4>{t(label)}</h4><p>{t(question)}</p></div></div>
      <div className={s.levelValue}>{v!==null?<><strong>{number(Math.round(v),t.tag)}</strong><small>{t('dégâts par seconde, en moyenne')}</small><small>{t('{damage} dégâts sur un combat de {s} s',{damage:number(Math.round(r.stats.total_damage.mean),t.tag),s:draft.duration})}</small></>:issues.length?<><strong className={s.levelEmpty}>{t('Calcul impossible pour l’instant')}</strong><small className="field-error">{issues.slice(0,3).map(x=>t(x)).join(' ')}</small></>:<><strong className={s.levelEmpty}>{t('Pas encore calculé')}</strong><small>{t('Lancez le calcul pour voir les dégâts par seconde.')}</small></>}
        {v!==null&&cur&&mode!=='current'&&<span className={v<cur?s.bad:s.gain}>{t('{sign}{n} % par rapport à aujourd’hui',{sign:v<cur?'−':'+',n:number(Math.abs(Math.round(100*(v-cur)/cur)),t.tag)})}</span>}
        <div className={s.bar}><i style={{width:(v??0)/best*100+'%'}}/></div></div>
      <div className={s.levelFacts}><span>{t('Pris en compte')}</span><ul>{facts.map(f=><li key={f}>{t(f)}</li>)}</ul></div></li>;})}</ol>
    {error&&<p className="field-error" role="alert">{t(error)}</p>}
    {keys.length>0&&metadata&&planner&&<details open><summary>{t('Régler les niveaux 2 et 3 (armes, constellations, artéfacts)')}</summary>
      <div className={s.options}><label>{t('Artéfacts (niveau 2)')}<Select value={opts.artifacts} onChange={e=>setOpts(o=>({...o,artifacts:e.target.value}))}><option value="upgrade">{t('Meilleures pièces de mon inventaire, renforcées')}</option><option value="farmed">{t('Farmer des pièces neuves (≈ 40 CV)')}</option></Select></label>
        <label>{t('Constellations (niveau 3)')}<Select value={opts.constellation} onChange={e=>setOpts(o=>({...o,constellation:e.target.value}))}>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>{t('Toutes C{n}',{n})}</option>)}</Select></label>
        <label>{t('Raffinement (niveau 3)')}<Select value={opts.refinement} onChange={e=>setOpts(o=>({...o,refinement:e.target.value}))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{t('Toutes R{n}',{n})}</option>)}</Select></label></div>
      <div className={s.members}>{keys.map(k=>{const ref=catalogue.characters?.[k]??{},own=weaponChoices(k,data,catalogue,metadata,'inventory'),game=weaponChoices(k,data,catalogue,metadata,'ideal').sort((a,b)=>b.rarity-a.rarity||a.name.localeCompare(b.name,t.locale)),def=defaultWeapon(k,data,catalogue,metadata,planner,'ideal'),sets=Object.keys(metadata.artifacts).filter(x=>catalogue.artifacts?.[x]).sort((a,b)=>catalogue.artifacts[a].name.localeCompare(catalogue.artifacts[b].name,t.locale));
        return <div className={s.member} key={k}><header>{ref.portrait&&<img src={ref.portrait} width="32" height="32" alt=""/>}{ref.name??k}<small className="muted">C{data.characters.find(c=>c.key===k)?.constellation}</small></header>
          <label>{t('Arme possédée (niveau 2)')}<Select value={opts[k]?.weapon??''} onChange={e=>member(k,'weapon',e.target.value)}><option value="">{t('Automatique (meilleure)')}</option>{own.map(w=><option key={w.index} value={w.index}>{w.name} R{w.refinement}{w.location&&w.location!==k?' · '+t('équipée ailleurs'):''}</option>)}</Select></label>
          <label>{t('Arme (niveau 3)')}<Select value={opts[k]?.idealWeapon??''} onChange={e=>member(k,'idealWeapon',e.target.value)}><option value="">{t('Automatique · {name}',{name:def?.name??'—'})}</option>{game.map(w=><option key={w.key} value={w.key}>{'★'.repeat(w.rarity)} {w.name}</option>)}</Select></label>
          <label>{t('Constellation (niveau 3)')}<Select value={opts[k]?.constellation??''} onChange={e=>member(k,'constellation',e.target.value||undefined)}><option value="">{t('Comme le réglage global')}</option>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>C{n}</option>)}</Select></label>
          <label>{t('Raffinement (niveau 3)')}<Select value={opts[k]?.refinement??''} onChange={e=>member(k,'refinement',e.target.value||undefined)}><option value="">{t('Comme le réglage global')}</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>R{n}</option>)}</Select></label>
          <label>{t('Set farmé (niveaux 2 et 3)')}<Select value={opts[k]?.set??''} onChange={e=>member(k,'set',e.target.value)}><option value="">{t('Set actuel majoritaire')}</option>{sets.map(x=><option key={x} value={x}>{catalogue.artifacts[x].name}</option>)}</Select></label></div>;})}</div></details>}
    {analysis.info.map(x=><p className="simulation-note" key={x}>{t(x)}</p>)}
    <p className="simulation-note">{t.rich('Estimations du moteur libre {link} {version} (contributeurs de gcsim, AGPL-3.0), calculées dans votre navigateur, avec la rotation et les hypothèses de l’éditeur ci-dessous. La rotation de base n’est pas optimisée : comparez surtout les trois niveaux entre eux. L’EXP des personnages et des armes n’est pas comptée dans les coûts.',{link:<a href="https://github.com/genshinsim/gcsim" target="_blank" rel="noreferrer">gcsim</a>,version:metadata?.version??''})}</p>
  </section>;
}
