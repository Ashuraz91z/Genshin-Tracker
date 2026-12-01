const fmt=n=>n.toLocaleString('fr-FR');
// Paimon's Bargains: up to 5 Pierres de la fatalité a month for 75 Astrions libres each, and 5 for 5 Astéries libres each.
const SHOP={stardust:75,starglitter:5,perMonth:5};

// Mora reserve below which upgrades risk stalling: the goal is not running dry when spending resin, not a full build total.
// ponytail: two fixed steps by Adventure Rank; tune them if they feel off for very new or very old accounts.
export const moraFloor=rank=>Number.isInteger(rank)&&rank<45?1_000_000:2_000_000;

export function currencyAdvice(data) {
  const m=data.materials??{},tips=[];
  if(m.Mora!==undefined){
    const floor=moraFloor(data.profile?.adventureRank);
    if(m.Mora<floor)tips.push({tone:m.Mora<floor/4?'bad':'warn',icon:'Mora',title:'Réserve de moras basse',text:`${fmt(m.Mora)} moras sur ${fmt(floor)} conseillés. Dépensez de la résine aux Fleurs de richesse (Flux de mora).`,meter:m.Mora/floor});
  }
  if(m.Primogem!==undefined||m.IntertwinedFate!==undefined){
    const wishes=Math.floor((m.Primogem??0)/160)+(m.IntertwinedFate??0);
    tips.push({tone:wishes>=90?'ok':'info',icon:'IntertwinedFate',title:`${fmt(wishes)} vœu${wishes>1?'x':''} sur les bannières événement`,text:`${fmt(m.Primogem??0)} primogemmes (160 par vœu) + ${fmt(m.IntertwinedFate??0)} Pierre${(m.IntertwinedFate??0)>1?'s':''} de la fatalité. 90 vœux garantissent un 5★, 180 celui de la bannière.`,meter:wishes/90,meterLabel:`${fmt(Math.min(wishes,90))} / 90`});
  }
  const shop=[['MasterlessStardust','Astrions libres',SHOP.stardust],['MasterlessStarglitter','Astéries libres',SHOP.starglitter]]
    .map(([key,name,price])=>({key,name,owned:m[key]??0,price,fates:Math.min(SHOP.perMonth,Math.floor((m[key]??0)/price))})).filter(s=>s.fates>0);
  if(shop.length)tips.push({tone:'info',icon:shop[0].key,title:'À échanger à la Boutique de Paimon',text:shop.map(s=>`${fmt(s.owned)} ${s.name} → ${s.fates} Pierre${s.fates>1?'s':''} de la fatalité`).join(' · ')+'. 5 par mois au plus : avant le 1er.'});
  return tips;
}
