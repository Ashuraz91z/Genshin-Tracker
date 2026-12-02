'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from './useLocale';
import s from './features.module.css';
import { teamSummary } from '../lib/team.mjs';
// 12 cartes : des rangées pleines à 1, 2, 3, 4 ou 6 colonnes.
const tierRank={SS:0,S:1,A:2,B:3},first=12;
const fold=t=>t.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
// genshin-builds propose souvent la même composition sur plusieurs pages de personnage : une seule carte, plusieurs guides.
const group=teams=>Object.values(teams.reduce((acc,t)=>{const id=t.members.map(m=>m.key).sort().join();const g=acc[id]??={...t,id,guides:[]};if(!g.guides.some(x=>x.character===t.character))g.guides.push({character:t.character,url:t.url});if((tierRank[t.tier]??9)<(tierRank[g.tier]??9))g.tier=t.tier;return acc;},{}));
// Équipes recommandées par genshin-builds.com (public/assets/teams-genshin-builds.json, régénéré par scripts/fetch-teams.mjs).
export default function SourcedTeams({data,catalogue,onSave}){
  const t=useT(),site=u=>t.locale==='en'?u.replace('/fr/','/'):u;
  const [onlyComplete,setOnlyComplete]=useState(true),[query,setQuery]=useState(''),[limit,setLimit]=useState(first),[gb,setGb]=useState(null),[saved,setSaved]=useState({}),[error,setError]=useState('');
  useEffect(()=>{fetch('/assets/teams-genshin-builds.json').then(r=>{if(!r.ok)throw Error('Équipes recommandées indisponibles pour le moment.');return r.json();}).then(d=>setGb({...d,teams:group(d.teams)})).catch(e=>setError(e.message));},[]);
  useEffect(()=>setLimit(first),[query,onlyComplete]);
  const owned=new Set(data.characters.map(c=>c.key)),name=k=>catalogue.characters?.[k]?.name??k,q=fold(query.trim());
  const list=(gb?.teams??[]).map(x=>({...x,have:x.members.filter(m=>owned.has(m.key)).length,keys:x.members.map(m=>m.key)}))
    .filter(x=>(!onlyComplete||x.have===x.members.length)&&(!q||x.keys.some(k=>fold(name(k)).includes(q))))
    .sort((a,b)=>b.have-a.have||(tierRank[a.tier]??9)-(tierRank[b.tier]??9)||a.rank-b.rank);
  const shown=list.slice(0,limit),complete=list.filter(x=>x.have===x.members.length).length;
  async function add(x){setError('');try{await onSave({name:t('Équipe {name} (genshin-builds)',{name:name((x.members.find(m=>m.role==='DPS principal')??x.members[0]).key)}),characters:x.keys,duration:20,enemyLevel:100,resistance:10,iterations:100,rotation:'',energy:'normal'});setSaved(p=>({...p,[x.id]:true}));}catch(e){setError(e.message);}}
  return <section className="panel" style={{marginBottom:24}} aria-labelledby="gb-teams">
    <div className="section-heading"><div><span className="eyebrow">{t('ÉQUIPES RECOMMANDÉES')}</span><h2 id="gb-teams">{t('Les compositions de genshin-builds.com')}</h2></div><label className="glass-toggle"><span>{t('Seulement celles que je peux former')}</span><input type="checkbox" checked={onlyComplete} onChange={e=>setOnlyComplete(e.target.checked)}/></label></div>
    <p className="muted" style={{maxWidth:'75ch'}}>{t.rich('Ces équipes viennent de {link}, relevées le {date}. Pour lire le guide complet d’une équipe et soutenir leur travail, ouvrez-la sur leur site. Celles que vous pouvez former apparaissent en premier.',{link:<a style={{color:'var(--gold)',textDecoration:'underline',textUnderlineOffset:3}} href={site('https://genshin-builds.com/fr/teams')} target="_blank" rel="noreferrer">genshin-builds.com<span className="sr-only"> {t('(nouvel onglet)')}</span></a>,date:gb?new Date(gb.fetchedAt).toLocaleDateString(t.tag):'…'})}</p>
    <label className="select-label" style={{marginTop:12,maxWidth:320}}>{t('Chercher un personnage')}<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Ex. Furina')} autoComplete="off"/></label>
    {error&&<p className="field-error" role="alert">{t(error)}</p>}
    {gb&&<p className="muted" aria-live="polite" style={{marginTop:8}}>{t(list.length>1?'{n} équipes':'{n} équipe',{n:list.length})}{q?t(' avec « {query} »',{query:query.trim()}):''} · {complete?t('{n} que vous pouvez former',{n:complete}):t('aucune que vous pouvez former en entier')}.</p>}
    <div className={s.members} style={{marginTop:12}}>{shown.map(x=><article className={s.member} key={x.id}>
      <header>{x.tier&&<span className={`${s.tag} ${x.tier==='SS'?s.low:s.mid}`}>{t('Rang {tier}',{tier:x.tier})}</span>}<span>{t('Équipe {name}',{name:name((x.members.find(m=>m.role==='DPS principal')??x.members[0]).key)})}</span></header>
      <ul style={{listStyle:'none',margin:0,padding:0,display:'grid',gap:8}}>{x.members.map(m=><li key={m.key} style={{display:'flex',alignItems:'center',gap:8}}>
        {catalogue.characters?.[m.key]?.portrait&&<img src={catalogue.characters[m.key].portrait} width="36" height="36" alt="" style={owned.has(m.key)?undefined:{filter:'grayscale(1)',opacity:.5}}/>}
        <span style={{lineHeight:1.35}}><Link href={t.L('/characters/'+encodeURIComponent(m.key))}>{name(m.key)}</Link><br/><small className="muted">{t(m.role)}{!owned.has(m.key)&&' · '+t('non possédé')}</small></span></li>)}</ul>
      <p className="muted" style={{margin:0,fontSize:13}}>{t(teamSummary(x.keys,catalogue))}</p>
      <details className="muted" style={{fontSize:13}}><summary style={{cursor:'pointer',minHeight:24}}>{t('Armes conseillées')}</summary><ul style={{margin:'6px 0 0',paddingLeft:18}}>{x.members.map(m=><li key={m.key}><strong>{name(m.key)}</strong>{t.locale==='fr'?' : ':': '}{m.weapons.map(w=>catalogue.weapons?.[w]?.name??w).join(', ')}</li>)}</ul></details>
      <small className={x.have===x.members.length?s.gain:'muted'}>{x.have===x.members.length?t('Vous avez les 4 personnages'):t('{have}/{total} personnages possédés',{have:x.have,total:x.members.length})}</small>
      {x.guides.length===1?<a className="text-button" href={site(x.url)} target="_blank" rel="noreferrer">{t('Guide sur genshin-builds.com ↗')}<span className="sr-only"> {t('(nouvel onglet)')}</span></a>:<p className="muted" style={{margin:0,fontSize:13}}>{t('Guides sur genshin-builds.com :')} {x.guides.map((g,i)=><span key={g.url}>{i>0&&' · '}<a className="text-button inline" href={site(g.url)} target="_blank" rel="noreferrer">{name(g.character)} ↗<span className="sr-only"> {t('(nouvel onglet)')}</span></a></span>)}</p>}
      <button className="button secondary" disabled={saved[x.id]} onClick={()=>add(x)}>{saved[x.id]?t('Ajoutée à vos équipes ✓'):t('Ajouter à mes équipes')}</button></article>)}</div>
    {list.length>limit&&<button className="button secondary" style={{marginTop:12}} onClick={()=>setLimit(n=>n+12)}>{t('Afficher 12 équipes de plus ({n} restantes)',{n:list.length-limit})}</button>}
    {gb&&!list.length&&<p className="muted" style={{marginTop:12}}>{q?t(onlyComplete?'Aucune équipe que vous pouvez former avec « {query} ».':'Aucune équipe avec « {query} ».',{query:query.trim()}):t('Aucune de ces équipes n’est complète avec vos personnages pour l’instant.')}{onlyComplete&&' '+t('Décochez « Seulement celles que je peux former » pour voir les autres.')}</p>}
  </section>;
}
