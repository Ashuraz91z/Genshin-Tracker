import { useEffect, useRef } from 'react';
import Icon from './Icon';
import { elementName } from '../lib/collection.mjs';
import { useT } from './useLocale';
export const number=(n,tag='fr-FR')=>new Intl.NumberFormat(tag).format(n);
export const when=(value,tag='fr-FR')=>value?new Intl.DateTimeFormat(tag,{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value)):tag==='en-US'?'No scan yet':'Pas encore de scan';
export function Modal({children,onClose,label,className}) {
  const t=useT(),dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();dialog.current.querySelector('[data-autofocus]')?.focus();},[]);
  return <dialog ref={dialog} className={className} onClose={onClose} aria-label={label&&t(label)}><form method="dialog"><button className="close-button" aria-label={t('Fermer la fenêtre')}>×</button></form>{children}</dialog>;
}
export function Empty({title,description,onPair}) {
  const t=useT();
  return <div className="empty-state"><div className="empty-orbit"><Icon name="star"/></div><h3>{t(title)}</h3><p>{t(description)}</p>{onPair&&<button className="button secondary" onClick={onPair}>{t('Relier Kamera')} <Icon name="link"/></button>}</div>;
}
const slotOrder=['flower','plume','sands','goblet','circlet'];
// Weapon + the 5 artifact slots as thumbnails; a dashed square marks what the scan could not identify.
export function Loadout({equipment}) {
  const t=useT(),weapon=equipment.weapons[0],thumb=(item,label)=>item?.image?<img src={item.image} alt="" title={item.name} width="34" height="34" loading="lazy" className={`rarity-${item.rarity}`}/>:<span className="loadout-empty" title={label}/>;
  return <div className="character-loadout">
    <div className="loadout-weapon">{thumb(weapon,t('Arme non identifiée'))}<span><strong>{weapon?weapon.name:t('Arme non identifiée')}</strong>{weapon&&<small>{t('Niv. {level}',{level:weapon.level})} · R{weapon.refinement??1}</small>}</span></div>
    <div className="loadout-artifacts">{slotOrder.map(slot=>{const item=equipment.slots[slot][0];return <span key={slot}>{thumb(item,t('Artéfact non identifié'))}<small>{item?'+'+(item.level??0):'—'}</small></span>;})}</div>
  </div>;
}
export function CharacterCard({character,reference={},equipment,onClick}) {
  const t=useT(),name=reference.name??character.key;
  return <button className="character-card" data-element={elementName(reference.element)} onClick={onClick} aria-label={t('Voir {name}',{name})}><div className={`portrait-wrap ${reference.rarity===4?'four':''}`}>
    {reference.portrait?<img src={reference.portrait} alt="" loading="lazy" width="200" height="190"/>:<span className="portrait-initial">{name[0]}</span>}
    <span className="element-badge">{t(elementName(reference.element)||'Non référencé')}</span></div><div className="character-info"><div className="stars" aria-label={t('{n} étoiles',{n:reference.rarity??'?'})}>{'✦'.repeat(reference.rarity??0)}</div><h3>{name}</h3><div><span>{t('Niv. {level}',{level:character.level})}</span><span>C{character.constellation}</span></div>{equipment&&<Loadout equipment={equipment}/>}</div></button>;
}
// quests: older scans (journal de quêtes, removed) still carry this count.
const categories={characters:'Personnages',weapons:'Armes',artifacts:'Artéfacts',materials:'Matériaux',quests:'Quêtes'};
const outcomes={log_replaced:'journal de quêtes remplacé par ce relevé',partial_merged:'pièces valides fusionnées, pièces précédentes conservées',merged:'données fusionnées',replaced:'inventaire actualisé, compteur concordant',first_partial:'premier relevé partiel enregistré',preserved_previous:'inventaire précédent conservé, scan incomplet',older_scan:'relevé plus ancien, données actuelles conservées',empty_scan:'aucune donnée lisible, données précédentes conservées',manual_replaced:'inventaire remplacé à votre demande, import non vérifié'};
export function Activity({scan,details=false,catalogue}) {
  const t=useT();
  const issue=scan.report.errors.length>0||scan.report.partialCharacters.length>0||['interrupted','failed','finished_with_errors','imported'].includes(scan.report.status)||Object.values(scan.applied).some(v=>['partial_merged','preserved_previous','first_partial','older_scan','empty_scan','manual_replaced'].includes(v));
  const total=Object.entries(scan.counts).map(([key,n])=>`${number(n,t.tag)} ${t(categories[key]??key).toLocaleLowerCase(t.locale)}`).join(' · ');
  return <><div className="activity-row"><span className={`activity-icon ${issue?'warning':''}`}><Icon name={issue?'shield':'refresh'}/></span><div><div className="activity-title">{scan.device}</div><p>{total||t('Aucune catégorie actualisée')}</p></div><div className="activity-time"><div className={`status-badge ${issue?'warning':''}`}>{issue?t('À vérifier'):t('Reçu')}</div><div>{when(scan.received,t.tag)}</div></div></div>
    {details&&<details className="scan-details" open={issue||undefined}><summary>{t('Détails du relevé')}</summary><p>{t('Capture : {captured} · Réception : {received} · Statut : {status}. L’exhaustivité du compte reste non vérifiée.',{captured:when(scan.captured,t.tag),received:when(scan.received,t.tag),status:scan.report.status})}</p><ul>
      {Object.entries(scan.applied).map(([key,value])=><li key={key}>{t('{category} : {n} reçus — {outcome}',{category:t(categories[key]??key),n:number(scan.counts[key]??0,t.tag),outcome:t(outcomes[value]??value)})}</li>)}
      {scan.report.rejectedArtifacts>0&&<li>{t('{n} artéfact(s) invalides exclus. Le reste du relevé a été traité ; l’ancien inventaire peut avoir été conservé.',{n:scan.report.rejectedArtifacts})}</li>}
      {scan.counts.characters===0&&<li>{t('Aucun personnage valide dans ce fichier. Vérifiez que la catégorie Personnages est cochée et consultez les erreurs OCR.')}</li>}
      {scan.report.partialCharacters.map((c,i)=><li key={`partial-${i}`}>{t('Personnage incomplet : {name}',{name:catalogue.characters?.[c.key]?.name??c.key})}</li>)}
      {scan.report.errors.map((error,i)=><li key={`error-${i}`}>{t(error)}</li>)}
      {scan.report.errorCount>scan.report.errors.length&&<li>{t('Autres erreurs disponibles dans le rapport local de Kamera.')}</li>}</ul>{scan.report.events?.length>0&&<><h3>{t('Étapes du scan')}</h3><ol className="scan-timeline">{scan.report.events.map((event,i)=><li key={i}><time>{event.at?when(event.at,t.tag):t('Heure inconnue')}</time> {t(event.message)}</li>)}</ol></>}</details>}</>;
}
export const statNames={hp:'PV',hp_:'PV %',atk:'ATQ',atk_:'ATQ %',def:'DÉF',def_:'DÉF %',enerRech_:'Recharge d’énergie',eleMas:'Maîtrise élémentaire',critRate_:'Taux CRIT',critDMG_:'DGT CRIT',heal_:'Bonus de soins',physical_dmg_:'DGT physiques',pyro_dmg_:'Bonus DGT Pyro',hydro_dmg_:'Bonus DGT Hydro',anemo_dmg_:'Bonus DGT Anémo',electro_dmg_:'Bonus DGT Électro',cryo_dmg_:'Bonus DGT Cryo',geo_dmg_:'Bonus DGT Géo',dendro_dmg_:'Bonus DGT Dendro'};
export const slotNames={flower:'Fleur',plume:'Plume',sands:'Sablier',goblet:'Coupe',circlet:'Couronne'};
