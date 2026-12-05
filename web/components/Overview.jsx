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
import { useT } from './useLocale';
import s from './Overview.module.css';

const glyph={Pyro:'pyro',Hydro:'hydro',Anémo:'anemo',Électro:'electro',Cryo:'cryo',Géo:'geo',Dendro:'dendro'};

// Premiers pas d'un compte neuf : chaque étape se coche d'après le compte, la liste disparaît au premier relevé (ou si on la masque).
function FirstSteps({account,data,devices,pair,resend,importGood,onHide}) {
  const t=useT(),user=account.user,linked=devices.length>0,scanned=data.characters.length>0;
  const steps=[
    {icon:'mail',done:!!user.emailVerified,title:'Confirmer votre adresse e-mail',text:user.email?t('Ouvrez le lien reçu à l’inscription : il débloque l’essai gratuit.'):t('Ajoutez une adresse pour débloquer l’essai gratuit.'),
      action:user.email?<button type="button" className="text-button" onClick={resend}>{t('Renvoyer le lien')}</button>:<Link className="text-button" href={t.L('/parametres')}>{t('Ajouter mon e-mail')}</Link>},
    {icon:'download',done:linked,title:'Installer Kamera FR',text:t('Le scanner tourne sur votre PC Windows, à côté du jeu.'),action:<a className="text-button" href="/api/download">{t('Télécharger')}</a>},
    {icon:'link',done:linked,title:'Relier votre PC',text:t('Connectez-vous dans Kamera avec ce compte, ou utilisez un code à usage unique.'),action:<button type="button" className="text-button" onClick={pair}>{t('Créer un code')}</button>},
    {icon:'upload',done:scanned,title:'Lancer votre premier scan',text:t('Vos personnages, armes et artéfacts arrivent ici tout seuls.'),action:<button type="button" className="text-button" onClick={importGood}>{t('Pas de PC Windows ? Importer un fichier GOOD')}</button>},
  ];
  const done=steps.filter(x=>x.done).length,next=steps.findIndex(x=>!x.done);
  return <section className={`${s.card} ${s.steps}`} aria-labelledby="first-steps-title">
    <div className={s.cardHead}><div><span className="eyebrow">{t('PREMIERS PAS')}</span><h3 id="first-steps-title">{t('Remplir votre carnet')}</h3><p>{t('{done} sur {total} étapes faites',{done,total:steps.length})}</p></div><button type="button" className="text-button" onClick={onHide}>{t('Masquer')}</button></div>
    <div className={s.progress} role="progressbar" aria-valuemin="0" aria-valuemax={steps.length} aria-valuenow={done} aria-label={t('Progression des premiers pas')}><i style={{width:`${done/steps.length*100}%`}}/></div>
    <ol className={s.stepList}>{steps.map((x,i)=><li key={x.title} data-done={x.done||undefined} aria-current={i===next?'step':undefined}>
      <span className={s.stepIcon}><Icon name={x.done?'check':x.icon}/></span>
      <div><strong>{t(x.title)}</strong>{x.done?<small>{t('Fait')}</small>:<><small>{x.text}</small>{x.action}</>}</div></li>)}</ol>
  </section>;
}

export default function Overview({data,catalogue,account,customize,pair,devices,activity,characterCards,resend,importGood}) {
  const t=useT(),prefs=account.customizations?.prefs??{},onPrefs=p=>customize('prefs',p),known=!!data.updatedAt;
  const farm=useFarmPlan(data,catalogue,account.customizations?.teams??[],prefs,onPrefs);
  const stats=[['users',data.characters.length,'Personnages','/characters'],['sword',data.weapons.length,'Armes','/inventory'],['flower',data.artifacts.length,'Artéfacts','/inventory'],['box',Object.keys(data.materials).length,'Matériaux','/inventory']];
  const equipment=[['star','5 étoiles',data.artifacts.filter(a=>a.rarity===5).length,'Artéfacts 5★'],['sword','Équipées',data.weapons.filter(w=>w.location).length,'Armes équipées'],['flower','Sets',new Set(data.artifacts.map(a=>a.setKey)).size,'Sets relevés']];
  return <section className={`overview-content ${s.overview}`}>
    {!data.characters.length&&!prefs.firstStepsHidden&&<FirstSteps account={account} data={data} devices={devices} pair={pair} resend={resend} importGood={importGood} onHide={()=>onPrefs({firstStepsHidden:true})}/>}
    <Currencies data={data} prefs={prefs}/>
    {/* Sans primogemmes relevées, la prévision des vœux n'a rien à montrer : on la retire. */}
    <div className={`${s.split} ${data.materials?.Primogem===undefined?s.single:''}`}><Today data={data} prefs={prefs} onPrefs={onPrefs} farm={farm} catalogue={catalogue}/>
      {data.materials?.Primogem!==undefined&&<Primos prefs={prefs} onPrefs={onPrefs} scanned={{primos:data.materials.Primogem,fates:data.materials.IntertwinedFate,at:data.watermarks?.materials??data.profile?.at}}/>}</div>
    <FarmPlan data={data} catalogue={catalogue} farm={farm}/>
    <div className={s.stats}>{stats.map(([icon,count,name,href],i)=><Link href={t.L(href)} className={s.stat} key={name} data-i={i}><span className={s.statIcon}><Icon name={icon}/></span><span><strong>{known?number(count,t.tag):'—'}</strong><small>{t(name)}</small></span></Link>)}</div>
    <div className={s.pair}>
      <section className={s.card}><div className={s.cardHead}><div><h3>{t('Vos éléments')}</h3><p>{t('Répartition de vos personnages')}</p></div><Link className="text-button" href={t.L('/characters')}>{t('Voir l’équipe ↗')}</Link></div>
        <div className={s.elements}>{elements.map(e=>{const count=data.characters.filter(c=>elementName(catalogue.characters?.[c.key]?.element)===e).length;return <div className={s.element} data-element={e} key={e}><Icon name={glyph[e]}/><span>{t(e)}</span><strong>{count}</strong></div>;})}</div></section>
      <section className={s.card}><div className={s.cardHead}><div><h3>{t('Votre équipement')}</h3><p>{t('D’après votre dernier relevé')}</p></div><Link className="text-button" href={t.L('/inventory')}>{t('Inventaire ↗')}</Link></div>
        <div className={s.equipment}>{equipment.map(([icon,tag,count,label],i)=><div key={tag} data-i={i}><span className={s.tag}><Icon name={icon}/>{t(tag)}</span><strong>{count}</strong><small>{t(label)}</small></div>)}</div></section>
    </div>
    {data.characters.length?<section className="panel characters-panel"><div className="section-heading"><div><span className="eyebrow">{t('VOTRE COLLECTION')}</span><h2>{t('Vos compagnons de voyage')}</h2></div><Link href={t.L('/characters')} className="text-button">{t('Tous les personnages ↗')}</Link></div><div className="preview-grid">{characterCards([...data.characters].sort((a,b)=>b.level-a.level).slice(0,8))}</div></section>
      :<section className={s.empty}><span className={s.emptyIcon}><Icon name="users"/></span><h3>{t('Le début d’une belle équipe')}</h3><p>{t('Vos personnages, leurs aptitudes et leurs armes apparaîtront ici après votre premier scan Kamera.')}</p><button className="button primary" onClick={pair}><Icon name="link"/>{t('Relier Kamera')}</button></section>}
    {data.characters.length>0&&<div className="insights-grid"><section className="panel"><div className="section-heading"><div><span className="eyebrow">{t('PROCHAINES ÉTAPES')}</span><h2>{t('Pistes de progression')}</h2></div></div>{(()=>{const tips=progressionTips(data,catalogue);return tips.length?<ul className="tips-list">{tips.map((tp,i)=><li key={i}><Link href={t.L('/characters/'+encodeURIComponent(tp.key))}>{catalogue.characters?.[tp.key]?.portrait&&<img src={catalogue.characters[tp.key].portrait} width="36" height="36" alt=""/>}<span><strong>{t(tp.title)}</strong><small>{t(tp.text)}</small></span></Link></li>)}</ul>:<p className="muted">{t('Rien d’urgent d’après vos relevés : vos personnages avancés ont aptitudes et artéfacts à jour.')}</p>;})()}</section>
            <section className="panel"><div className="section-heading"><div><span className="eyebrow">{t('DANS VOTRE INVENTAIRE')}</span><h2>{t('Trésors oubliés')}</h2></div><Link className="text-button" href={t.L('/inventory')}>{t('Inventaire ↗')}</Link></div>{(()=>{const items=forgottenArtifacts(data);return items.length?<ul className="tips-list">{items.map((a,i)=><li key={i}><Link href={t.L('/inventory')}>{catalogue.artifacts?.[a.setKey]?.pieces?.[a.slotKey]?.image&&<img src={catalogue.artifacts[a.setKey].pieces[a.slotKey].image} width="36" height="36" alt=""/>}<span><strong>{catalogue.artifacts?.[a.setKey]?.name??a.setKey} · +{a.level}</strong><small>{t('Artéfact 5★ sans propriétaire identifié')}</small></span><CvBadge item={a}/></Link></li>)}</ul>:<p className="muted">{t('Aucun artéfact 5★ non équipé au-dessus de 25 de valeur CRIT.')}</p>;})()}</section></div>}
    <div className={s.pair}>
      <section className={s.card}><div className={s.cardHead}><div className={s.titled}><span className={s.headIcon}><Icon name="monitor"/></span><div><h3>{t('Le lien avec votre compte')}</h3><p>{t('Application Kamera FR pour Windows')}</p></div></div></div>
        <div className={s.meta}><div><span>{t('Appareil')}</span><strong data-state={devices.length?'on':'off'}><i/>{devices[0]?.name??t('À connecter')}</strong></div><div><span>{t('Dernier envoi')}</span><strong>{t(when(devices[0]?.last_seen,t.tag))}</strong></div></div>
        <div className={s.actions}><button className="button primary" onClick={pair}><Icon name="link"/>{devices.length?t('Associer un autre appareil'):t('Associer un appareil')}</button><a className="button secondary" href="/api/download"><Icon name="download"/>{t('Télécharger Kamera FR')}</a></div></section>
      <section className={`${s.card} activity-panel`}><div className={s.cardHead}><div className={s.titled}><span className={s.headIcon} data-mint><Icon name="clock"/></span><div><h3>{t('Dernières synchronisations')}</h3><p>{t('Les derniers relevés reçus')}</p></div></div><Link className="text-button" href={t.L('/sync')}>{t('Voir le journal ↗')}</Link></div>{activity()}</section>
    </div>
  </section>;
}
