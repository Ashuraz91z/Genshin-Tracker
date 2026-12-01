import test from 'node:test';
import assert from 'node:assert/strict';
import { currencyAdvice, moraFloor } from '../lib/advice.mjs';
import { fiveStarChances } from '../lib/primos.mjs';

test('Mora advice is a low-balance warning scaled by Adventure Rank, not a build total',()=>{
  assert.equal(moraFloor(40),1_000_000);assert.equal(moraFloor(55),2_000_000);assert.equal(moraFloor(undefined),2_000_000);
  const low=currencyAdvice({materials:{Mora:137986},profile:{adventureRank:55}});
  assert.equal(low[0].title,'Réserve de moras basse');assert.equal(low[0].tone,'bad');assert.equal(currencyAdvice({materials:{Mora:1500000},profile:{adventureRank:55}})[0].tone,'warn');assert.equal(currencyAdvice({materials:{Mora:16919},profile:{adventureRank:55}})[0].tone,'bad');assert.match(low[0].text,/137\s986 moras sur 2\s000\s000/);
  assert.equal(currencyAdvice({materials:{Mora:2500000},profile:{adventureRank:55}}).length,0);
  assert.equal(currencyAdvice({materials:{Mora:1200000},profile:{adventureRank:30}}).length,0);
});

test('wish count and Paimon shop exchanges come from scanned currencies',()=>{
  const tips=currencyAdvice({materials:{Primogem:197,IntertwinedFate:0,MasterlessStardust:435,MasterlessStarglitter:0}});
  assert.equal(tips[0].title,'1 vœu sur les bannières événement');
  assert.match(tips[1].text,/435 Astrions libres → 5 Pierres de la fatalité/);assert.doesNotMatch(tips[1].text,/Astéries/);
});

test('Paimon shop tip hides once done this month and comes back on the 1st',()=>{
  const data={materials:{MasterlessStardust:450}},nov=new Date(2026,10,20),dec=new Date(2026,11,1);
  assert.equal(currencyAdvice(data,{shopDone:'2026-11',now:nov}).length,0);
  const back=currencyAdvice(data,{shopDone:'2026-11',now:dec})[0];
  assert.equal(back.action,'shop');assert.equal(back.badge,'Nouveau mois');
});

test('wish tip uses the saved pity: odds, guarantee and wishes left',()=>{
  assert.equal(fiveStarChances(1,89).any,1);assert.ok(Math.abs(fiveStarChances(1,0).any-0.006)<1e-9);
  const c=fiveStarChances(90,0);assert.equal(Math.round(c.any*1e6),1e6);assert.ok(c.featured>0.5&&c.featured<1);
  assert.ok(fiveStarChances(20,80,true).featured>1-1e-9);
  const t=currencyAdvice({materials:{Primogem:160*10}},{wish:{pity:80,guaranteed:true}})[0];
  assert.match(t.text,/Pity 80 \(pity douce\), prochain 5★ garanti/);assert.match(t.text,/presque 100 % de chance/);assert.match(t.text,/encore 10 vœux pour le 5★ de la bannière/);
  assert.equal(t.tone,'ok');assert.equal(t.meterLabel,'Pity 80 / 90');
  assert.match(currencyAdvice({materials:{Primogem:259}})[0].text,/Indiquez votre pity/);
});
