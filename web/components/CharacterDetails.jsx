import Link from 'next/link';
import CharacterEquipment from './CharacterEquipment';
import UpgradeGuide from './UpgradeGuide';
import { elementName } from '../lib/collection.mjs';
import { setFarmFocus } from './FarmToday';
import { useT } from './useLocale';
export default function CharacterDetails({character,reference={},data,catalogue,onEdit}){
  const t=useT();
  return <section className="character-page"><Link className="text-button" href={t.L('/characters')}>{t('← Tous les personnages')}</Link><div className="character-profile panel" data-element={elementName(reference.element)}>{reference.portrait&&<img src={reference.portrait} alt="" width="220" height="220"/>}<div><span className="eyebrow">{t(elementName(reference.element))} · {t('{n} ÉTOILES',{n:reference.rarity})}</span><h2>{reference.name??character.key}</h2><p>{t('Niveau {level} · Constellation {c}',{level:character.level,c:character.constellation})}</p><div className="profile-talents">{['auto','skill','burst'].map((key,i)=><div key={key}><strong><span>{t('Nv.')}</span>{character.talent[key]}</strong><span>{t(['Attaque normale','Compétence','Déchaînement'][i])}</span></div>)}</div><small>{t('Aptitudes de base relevées, avant bonus de constellation.')}</small><p><Link className="button secondary" href={t.L('/app#farm')} onClick={()=>setFarmFocus(character.key)}>{t('Farmer pour {name}',{name:reference.name??character.key})}</Link></p></div></div><UpgradeGuide character={character} data={data} catalogue={catalogue}/><CharacterEquipment data={data} catalogue={catalogue} characterKey={character.key} onEdit={onEdit}/></section>;
}
