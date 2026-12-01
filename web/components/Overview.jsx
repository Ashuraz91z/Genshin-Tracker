// Vue d'ensemble du carnet, d'après la maquette Stitch du 01/12/2026 (projet « Genshin Tracker — Carnet »).
import Link from 'next/link';
import Icon from './Icon';
import { FarmPlan, useFarmPlan } from './FarmToday';
import Primos from './Primos';
import { Currencies, Today } from './Resources';
import { CvBadge } from './Inventory';
import { Empty, when, number } from './Collection';
import { progressionTips, forgottenArtifacts } from '../lib/insights.mjs';
import { elements, elementName } from '../lib/collection.mjs';
import s from './Overview.module.css';

const glyph={Pyro:'pyro',Hydro:'hydro',Anémo:'anemo',Électro:'electro',Cryo:'cryo',Géo:'geo',Dendro:'dendro'};

export default function Overview({data,catalogue,account,customize,pair,devices,activity,characterCards}) {
  const prefs=account.customizations?.prefs??{},onPrefs=p=>customize('prefs',p),known=!!data.updatedAt;
  const farm=useFarmPlan(data,catalogue,account.customizations?.teams??[],prefs,onPrefs);
  const stats=[['users',data.characters.length,'Personnages','/characters'],['sword',data.weapons.length,'Armes','/inventory'],['flower',data.artifacts.length,'Artéfacts','/inventory'],['box',Object.keys(data.materials).length,'Matériaux','/inventory']];
  const equipment=[['star','5 étoiles',data.artifacts.filter(a=>a.rarity===5).length,'Artéfacts 5★'],['sword','Équipées',data.weapons.filter(w=>w.location).length,'Armes équipées'],['flower','Sets',new Set(data.artifacts.map(a=>a.setKey)).size,'Sets relevés']];
  return <section className={`overview-content ${s.overview}`}>
    <Currencies data={data} prefs={prefs}/>
    <div className={s.split}><Today data={data} prefs={prefs} onPrefs={onPrefs} farm={farm} catalogue={catalogue}/>
      <Primos prefs={prefs} onPrefs={onPrefs} scanned={data.materials?.Primogem!==undefined?{primos:data.materials.Primogem,fates:data.materials.IntertwinedFate,at:data.watermarks?.materials??data.profile?.at}:null}/></div>
    <FarmPlan data={data} catalogue={catalogue} farm={farm}/>
    <div className={s.stats}>{stats.map(([icon,count,name,href],i)=><Link href={href} className={s.stat} key={name} data-i={i}><span className={s.statIcon}><Icon name={icon}/></span><span><strong>{known?number(count):'—'}</strong><small>{name}</small></span></Link>)}</div>
    <div className={s.pair}>
      <section className={s.card}><div className={s.cardHead}><div><h3>Vos éléments</h3><p>Répartition de vos personnages</p></div><Link className="text-button" href="/characters">Voir l’équipe ↗</Link></div>
        <div className={s.elements}>{elements.map(e=>{const count=data.characters.filter(c=>elementName(catalogue.characters?.[c.key]?.element)===e).length;return <div className={s.element} data-element={e} key={e}><Icon name={glyph[e]}/><span>{e}</span><strong>{count}</strong></div>;})}</div></section>
      <section className={s.card}><div className={s.cardHead}><div><h3>Votre équipement</h3><p>D’après votre dernier relevé</p></div><Link className="text-button" href="/inventory">Inventaire ↗</Link></div>
        <div className={s.equipment}>{equipment.map(([icon,tag,count,label],i)=><div key={tag} data-i={i}><span className={s.tag}><Icon name={icon}/>{tag}</span><strong>{count}</strong><small>{label}</small></div>)}</div></section>
    </div>
    {data.characters.length?<section className="panel characters-panel"><div className="section-heading"><div><span className="eyebrow">VOTRE COLLECTION</span><h2>Vos compagnons de voyage</h2></div><Link href="/characters" className="text-button">Tous les personnages ↗</Link></div><div className="preview-grid">{characterCards([...data.characters].sort((a,b)=>b.level-a.level).slice(0,8))}</div></section>
      :<section className={s.empty}><span className={s.emptyIcon}><Icon name="users"/></span><h3>Le début d’une belle équipe</h3><p>Vos personnages, leurs aptitudes et leurs armes apparaîtront ici après votre premier scan Kamera.</p><button className="button primary" onClick={pair}><Icon name="link"/>Relier Kamera</button></section>}
    {data.characters.length>0&&<div className="insights-grid"><section className="panel"><div className="section-heading"><div><span className="eyebrow">PROCHAINES ÉTAPES</span><h2>Pistes de progression</h2></div></div>{(()=>{const tips=progressionTips(data,catalogue);return tips.length?<ul className="tips-list">{tips.map((t,i)=><li key={i}><Link href={'/characters/'+encodeURIComponent(t.key)}>{catalogue.characters?.[t.key]?.portrait&&<img src={catalogue.characters[t.key].portrait} width="36" height="36" alt=""/>}<span><strong>{t.title}</strong><small>{t.text}</small></span></Link></li>)}</ul>:<p className="muted">Rien d’urgent d’après vos relevés : vos personnages avancés ont aptitudes et artéfacts à jour.</p>;})()}</section>
            <section className="panel"><div className="section-heading"><div><span className="eyebrow">DANS VOTRE INVENTAIRE</span><h2>Trésors oubliés</h2></div><Link className="text-button" href="/inventory">Inventaire ↗</Link></div>{(()=>{const items=forgottenArtifacts(data);return items.length?<ul className="tips-list">{items.map((a,i)=><li key={i}><Link href="/inventory">{catalogue.artifacts?.[a.setKey]?.pieces?.[a.slotKey]?.image&&<img src={catalogue.artifacts[a.setKey].pieces[a.slotKey].image} width="36" height="36" alt=""/>}<span><strong>{catalogue.artifacts?.[a.setKey]?.name??a.setKey} · +{a.level}</strong><small>Artéfact 5★ sans propriétaire identifié</small></span><CvBadge item={a}/></Link></li>)}</ul>:<p className="muted">Aucun artéfact 5★ non équipé au-dessus de 25 de valeur CRIT.</p>;})()}</section></div>}
    <div className={s.pair}>
      <section className={s.card}><div className={s.cardHead}><div className={s.titled}><span className={s.headIcon}><Icon name="monitor"/></span><div><h3>Le lien avec votre compte</h3><p>Application Kamera FR pour Windows</p></div></div></div>
        <div className={s.meta}><div><span>Appareil</span><strong data-state={devices.length?'on':'off'}><i/>{devices[0]?.name??'À connecter'}</strong></div><div><span>Dernier envoi</span><strong>{when(devices[0]?.last_seen)}</strong></div></div>
        <div className={s.actions}><button className="button primary" onClick={pair}><Icon name="link"/>{devices.length?'Associer un autre appareil':'Associer un appareil'}</button><a className="button secondary" href="/api/download"><Icon name="download"/>Télécharger Kamera FR</a></div></section>
      <section className={`${s.card} activity-panel`}><div className={s.cardHead}><div className={s.titled}><span className={s.headIcon} data-mint><Icon name="clock"/></span><div><h3>Dernières synchronisations</h3><p>Les derniers relevés reçus</p></div></div><Link className="text-button" href="/sync">Voir le journal ↗</Link></div>{activity()}</section>
    </div>
  </section>;
}
