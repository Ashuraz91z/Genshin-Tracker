import Icon from './Icon';
import { number, slotNames, statNames } from './Collection';
import { characterEquipment } from '../lib/collection.mjs';
import { critValue } from '../lib/insights.mjs';
import { CvBadge, Substats } from './Inventory';

function EquipmentItem({item,weapon=false,slot,onEdit}) {
  const rarity=item.rarity?`${item.rarity} étoiles`:'Rareté inconnue';
  return <article className={`equipped-item rarity-${item.rarity}`} aria-label={item.name}>
    <div className="equipped-heading">
      <span className="equipped-art" title={rarity}>{item.image?<img src={item.image} alt="" width="64" height="64" loading="lazy"/>:<Icon name={weapon?'sword':'flower'}/>}</span>
      <span className="equipped-context">{weapon?item.weapon:<>{slotNames[slot]} · {item.setName}</>}<span className="sr-only"> · {rarity}</span></span>
      {weapon?<strong className="equipped-main">{item.name}{item.lock&&<span className="equipped-lock" title={weapon?'Arme verrouillée':'Pièce verrouillée'}><Icon name="lock"/><span className="sr-only">Verrouillée</span></span>}{item.manualId&&<span className="manual-label">Saisie manuelle</span>}</strong>:<strong className="equipped-main" title={item.name}>{statNames[item.mainStatKey]??item.mainStatKey}<span className="equipped-level">+{item.level}</span>{item.lock&&<span className="equipped-lock" title={weapon?'Arme verrouillée':'Pièce verrouillée'}><Icon name="lock"/><span className="sr-only">Verrouillée</span></span>}{item.manualId&&<span className="manual-label">Saisie manuelle</span>}</strong>}
      {weapon?<span className="equipped-weapon-meta"><strong>Niv. {item.level}</strong><span>R{item.refinement}</span></span>:<CvBadge item={item} large/>}
      {!weapon&&<button className="text-button" onClick={onEdit} aria-label={`Modifier ${slotNames[slot]?.toLowerCase()??'la pièce'} ${item.name}`}>Modifier</button>}
    </div>
    {!weapon&&<Substats stats={item.substats}/>}
  </article>;
}
export default function CharacterEquipment({data,catalogue,characterKey,onEdit}) {
  const equipment=characterEquipment(data,catalogue,characterKey);
  return <section className="character-equipment" aria-label="Équipements du personnage"><div className="section-heading"><div><span className="eyebrow">SON ÉQUIPEMENT</span><h3>Arme et artéfacts</h3></div><span className="equipment-count">{equipment.identifiedSlots}/5 emplacements identifiés · CV total {Math.round(Object.values(equipment.slots).flat().reduce((sum,item)=>sum+critValue(item),0)*10)/10}</span></div><p className="equipment-note">D’après vos relevés. Un emplacement non identifié ne signifie pas qu’il est vide dans le jeu.</p>{equipment.ambiguous&&<p className="equipment-warning" role="status">Plusieurs objets sont associés au même emplacement. Les relevés peuvent contenir d’anciens équipements ; tous sont affichés, sans en choisir un à votre place.</p>}
    <div className="equipment-layout"><section className="weapon-equipped"><h4><Icon name="sword"/>Arme</h4>{equipment.weapons.length?equipment.weapons.map(item=><EquipmentItem key={item.id} item={item} weapon/>):<div className="equipment-missing"><Icon name="sword"/><span>Arme non identifiée</span></div>}{equipment.sets.length>0&&<div className="equipped-sets"><h4>Sets relevés</h4>{equipment.sets.map(set=><div key={set.name}><span className="set-name">{set.image&&<img src={set.image} alt="" width="28" height="28" loading="lazy"/>}{set.name}</span><strong>{set.count} pièce{set.count>1?'s':''}</strong></div>)}<p>Les bonus actifs ne sont pas déduits de ces relevés.</p></div>}</section><section className="artifacts-equipped"><h4><Icon name="flower"/>Artéfacts</h4>{Object.entries(equipment.slots).map(([slot,items])=><div className="equipment-slot" key={slot}>{items.length>1&&<div className="slot-heading"><h5>{slotNames[slot]}</h5><span>Plusieurs pièces à vérifier</span></div>}{items.length?items.map(item=><EquipmentItem key={item.id} item={item} slot={slot} onEdit={()=>onEdit(slot,item)}/>):<button className="equipment-missing" onClick={()=>onEdit(slot)}><Icon name="flower"/><span>{slotNames[slot]} non identifié{['flower','plume','goblet','circlet'].includes(slot)?'e':''}<strong>Ajouter un artéfact</strong></span><span aria-hidden="true">+</span></button>}</div>)}</section></div>
  </section>;
}
