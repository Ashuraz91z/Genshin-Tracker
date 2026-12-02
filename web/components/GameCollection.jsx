'use client';
import Select from './Select';
import { useState } from 'react';
import Link from 'next/link';
import s from './features.module.css';
import { number } from './Collection';
import { elements, elementName } from '../lib/collection.mjs';
import { useT } from './useLocale';
const tabs=[['characters','Personnages'],['weapons','Armes'],['artifacts','Sets d’artéfacts']];
// Le Voyageur est toujours débloqué (personnage principal) : une seule fiche « Voyageur », Lumine masquée.
const hidden=key=>/^(Traveler|Manekin|Lumine$)/.test(key);
export default function GameCollection({data,catalogue}) {
  const t=useT();
  const [tab,setTab]=useState('characters'),[f,setF]=useState({owned:'',rarity:'',element:'',weapon:'',minC:'0',maxC:'6',minR:'1',search:''});
  const set=(k,v)=>setF(p=>({...p,[k]:v}));
  const owned={characters:new Map(data.characters.map(c=>[c.key,c])),weapons:new Map(),artifacts:new Map()};
  owned.characters.set('Aether',data.characters.find(c=>c.key.startsWith('Traveler'))??{key:'Aether',constellation:0,unscanned:true});
  for(const k of owned.characters.keys())if(hidden(k))owned.characters.delete(k);
  const catalogueOf=k=>k==='characters'&&catalogue.characters?.Aether?{...catalogue.characters,Aether:{...catalogue.characters.Aether,name:t('Voyageur')}}:catalogue[k];
  for(const w of data.weapons){const best=owned.weapons.get(w.key);if(!best||w.refinement>best.refinement)owned.weapons.set(w.key,{...w,copies:(best?.copies??0)+1});else best.copies++;}
  for(const a of data.artifacts){const e=owned.artifacts.get(a.setKey)??{pieces:0,maxed:0};e.pieces++;if(a.rarity===5&&a.level===20)e.maxed++;owned.artifacts.set(a.setKey,e);}
  const q=f.search.trim().toLocaleLowerCase(t.locale),weaponTypes=[...new Set(Object.values(catalogue.weapons??{}).map(w=>w.weapon).filter(Boolean))].sort();
  const all=Object.entries(catalogueOf(tab)??{}).filter(([k])=>tab!=='characters'||!hidden(k));
  const rows=all.filter(([key,r])=>{const mine=owned[tab].get(key);
    if(f.owned==='yes'&&!mine||f.owned==='no'&&mine)return false;
    if(q&&!r.name.toLocaleLowerCase(t.locale).includes(q))return false;
    if(f.rarity&&String(r.rarity)!==f.rarity)return false;
    if(tab==='characters'){if(f.element&&elementName(r.element)!==f.element||f.weapon&&r.weapon!==f.weapon)return false;if(mine&&(mine.constellation<Number(f.minC)||mine.constellation>Number(f.maxC)))return false;if(!mine&&f.minC!=='0')return false;}
    if(tab==='weapons'){if(f.weapon&&r.weapon!==f.weapon)return false;if(mine&&mine.refinement<Number(f.minR))return false;if(!mine&&f.minR!=='1')return false;}
    return true;}).sort((a,b)=>(b[1].rarity??0)-(a[1].rarity??0)||a[1].name.localeCompare(b[1].name,t.locale));
  const count=(tb,pred=()=>true)=>Object.entries(catalogueOf(tb)??{}).filter(([k])=>(tb!=='characters'||!hidden(k))&&pred(k)).length;
  const fiveStars=count('weapons',k=>catalogue.weapons[k].rarity===5);
  const summary=[[`${owned.characters.size} / ${count('characters')}`,t('personnages possédés')],[data.characters.filter(c=>c.constellation===6).length,t('personnages C6')],[`${[...owned.weapons.keys()].filter(k=>catalogue.weapons?.[k]?.rarity===5).length} / ${fiveStars}`,t('armes 5★ différentes')],[`${owned.artifacts.size} / ${count('artifacts')}`,t('sets d’artéfacts représentés')]];
  const pct=Math.round(100*owned[tab].size/Math.max(1,all.length));
  return <section>
    <div className={s.summary}>{summary.map(([v,l])=><div key={l}><strong>{v}</strong><span>{l}</span></div>)}</div>
    <div className="inventory-categories" aria-label={t('Catégorie')}>{tabs.map(([k,l])=><button key={k} className={tab===k?'selected':''} aria-pressed={tab===k} onClick={()=>setTab(k)}>{t(l)}<span>{owned[k].size}/{count(k)}</span></button>)}</div>
    <div className="panel"><div className={s.filters}>
      <label className="search-field"><input type="search" value={f.search} onChange={e=>set('search',e.target.value)} placeholder={t('Rechercher…')} aria-label={t('Rechercher dans le jeu')}/></label>
      <label>{t('Possession')}<Select value={f.owned} onChange={e=>set('owned',e.target.value)}><option value="">{t('Tout le jeu')}</option><option value="yes">{t('Possédés')}</option><option value="no">{t('Manquants')}</option></Select></label>
      <label>{t('Rareté')}<Select value={f.rarity} onChange={e=>set('rarity',e.target.value)}><option value="">{t('Toutes')}</option>{[5,4,3].map(n=><option key={n} value={n}>{n}★</option>)}</Select></label>
      {tab==='characters'&&<><label>{t('Élément')}<Select value={f.element} onChange={e=>set('element',e.target.value)}><option value="">{t('Tous')}</option>{elements.map(e=><option key={e} value={e}>{t(e)}</option>)}</Select></label>
        <label>{t('Constellation min.')}<Select value={f.minC} onChange={e=>set('minC',e.target.value)}>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>C{n}</option>)}</Select></label>
        <label>{t('Constellation max.')}<Select value={f.maxC} onChange={e=>set('maxC',e.target.value)}>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>C{n}</option>)}</Select></label></>}
      {tab!=='artifacts'&&<label>{t('Type d’arme')}<Select value={f.weapon} onChange={e=>set('weapon',e.target.value)}><option value="">{t('Tous')}</option>{weaponTypes.map(w=><option key={w} value={w}>{t(w)}</option>)}</Select></label>}
      {tab==='weapons'&&<label>{t('Raffinement min.')}<Select value={f.minR} onChange={e=>set('minR',e.target.value)}>{[1,2,3,4,5].map(n=><option key={n} value={n}>R{n}</option>)}</Select></label>}
      <button className="text-button" onClick={()=>setF({owned:'',rarity:'',element:'',weapon:'',minC:'0',maxC:'6',minR:'1',search:''})}>{t('Réinitialiser')}</button></div>
      <p className="muted">{t('{n} résultat(s) · {pct} % de cette catégorie possédée.',{n:number(rows.length,t.tag),pct})} {f.minC!=='0'||f.minR!=='1'?t('Un filtre de constellation ou de raffinement masque les éléments manquants.'):''}</p>
      <div className={s.bar}><i style={{width:pct+'%'}}/></div></div>
    <div className={s.cards} style={{marginTop:16}}>{rows.map(([key,r])=>{const mine=owned[tab].get(key),img=r.portrait??r.image??Object.values(r.pieces??{})[0]?.image;const body=<>{img&&<img src={img} width="72" height="72" alt="" loading="lazy" className={mine?'':s.missing}/>}<strong>{r.name}</strong><small>{'★'.repeat(r.rarity??0)}</small><small>{!mine?t('Non possédé'):tab==='characters'?`C${mine.constellation} · ${t('Niv. {n}',{n:mine.level})}`:tab==='weapons'?`R${mine.refinement}${mine.copies>1?` · ×${mine.copies}`:''}`:t('{pieces} pièce(s) · {maxed} 5★ +20',{pieces:mine.pieces,maxed:mine.maxed})}</small></>;
      return tab==='characters'&&mine&&!mine.unscanned?<Link key={key} className={`${s.card} elemental-card`} data-element={tab==='characters'?elementName(r.element):undefined} href={t.L('/characters/'+encodeURIComponent(mine.key))}>{body}</Link>:<div key={key} className={`${s.card} elemental-card`} data-element={tab==='characters'?elementName(r.element):undefined}>{body}</div>;})}</div>
  </section>;
}
