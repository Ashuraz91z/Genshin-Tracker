import { fiveStarChances, wishesToGuarantee } from './primos.mjs';
const fmt=n=>n.toLocaleString('fr-FR');
// Paimon's Bargains: up to 5 Pierres de la fatalité a month for 75 Astrions libres each, and 5 for 5 Astéries libres each.
const SHOP={stardust:75,starglitter:5,perMonth:5};

// Mora reserve below which upgrades risk stalling: the goal is not running dry when spending resin, not a full build total.
// ponytail: two fixed steps by Adventure Rank; tune them if they feel off for very new or very old accounts.
export const moraFloor=rank=>Number.isInteger(rank)&&rank<45?1_000_000:2_000_000;

const pct=x=>x>=0.995?'presque 100 %':x<0.01&&x>0?'moins de 1 %':`${Math.round(x*100)} %`;
export const monthKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;

// wish : pity saisie par le joueur dans la prévision de primogemmes (absente tant qu'il ne l'a pas renseignée).
// shopDone : mois (AAAA-MM) où le joueur a fait ses échanges à la Boutique de Paimon ; le conseil revient le 1er du mois suivant.
export function currencyAdvice(data,{wish,shopDone,now=new Date()}={}) {
  const m=data.materials??{},tips=[];
  if(m.Mora!==undefined){
    const floor=moraFloor(data.profile?.adventureRank);
    if(m.Mora<floor)tips.push({tone:m.Mora<floor/4?'bad':'warn',icon:'Mora',title:'Réserve de moras basse',text:`${fmt(m.Mora)} moras sur ${fmt(floor)} conseillés. Dépensez de la résine aux Fleurs de richesse (Flux de mora).`,meter:m.Mora/floor});
  }
  if(m.Primogem!==undefined||m.IntertwinedFate!==undefined){
    const wishes=Math.floor((m.Primogem??0)/160)+(m.IntertwinedFate??0);
    const head={tone:wishes>=90?'ok':'info',icon:'IntertwinedFate',title:`${fmt(wishes)} vœu${wishes>1?'x':''} sur les bannières événement`};
    const owned=`${fmt(m.Primogem??0)} primogemmes (160 par vœu) + ${fmt(m.IntertwinedFate??0)} Pierre${(m.IntertwinedFate??0)>1?'s':''} de la fatalité.`;
    if(wish?.pity===undefined)tips.push({...head,text:`${owned} 90 vœux garantissent un 5★, 180 celui de la bannière. Indiquez votre pity dans la prévision de primogemmes pour voir vos chances.`,meter:wishes/90,meterLabel:`${fmt(Math.min(wishes,90))} / 90`});
    else{const {pity,guaranteed}=wish,c=fiveStarChances(wishes,pity,guaranteed),left=90-pity,banner=wishesToGuarantee(pity,guaranteed);
      const state=`Pity ${pity}${pity>=74?' (pity douce)':''}, ${guaranteed?'prochain 5★ garanti':'50/50 en jeu'}.`;
      const odds=wishes?` Avec ${wishes>1?`vos ${fmt(wishes)} vœux`:'votre vœu'} : ${pct(c.any)} de chance d’un 5★${guaranteed?'':`, ${pct(c.featured)} pour celui de la bannière`}.`:'';
      const worst=guaranteed?` Au pire encore ${left} vœu${left>1?'x':''} pour le 5★ de la bannière.`:` Au pire encore ${left} vœu${left>1?'x':''} pour un 5★, ${banner} pour celui de la bannière.`;
      tips.push({...head,tone:wishes>=banner?'ok':head.tone,text:state+odds+worst,meter:pity/90,meterLabel:`Pity ${pity} / 90`});}
  }
  const shop=[['MasterlessStardust','Astrions libres',SHOP.stardust],['MasterlessStarglitter','Astéries libres',SHOP.starglitter]]
    .map(([key,name,price])=>({key,name,owned:m[key]??0,price,fates:Math.min(SHOP.perMonth,Math.floor((m[key]??0)/price))})).filter(s=>s.fates>0);
  const fresh=now.getDate()<=3;
  if(shop.length&&shopDone!==monthKey(now))tips.push({tone:fresh?'warn':'info',badge:fresh?'Nouveau mois':undefined,action:'shop',icon:shop[0].key,title:'À échanger à la Boutique de Paimon',text:shop.map(s=>`${fmt(s.owned)} ${s.name} → ${s.fates} Pierre${s.fates>1?'s':''} de la fatalité`).join(' · ')+'. Stock remis à zéro chaque 1er du mois.'});
  return tips;
}
