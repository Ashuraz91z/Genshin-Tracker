import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translate } from '../lib/i18n.mjs';
import { currencyAdvice } from '../lib/advice.mjs';
import { goals, goalPlan, upgradeGuide, farmEstimate, dayNames, daysLabel } from '../lib/planner.mjs';
import { sources, forecast, nextBanners, baseRates, featuredFor } from '../lib/primos.mjs';
import { analyzeTeam, teamSummary } from '../lib/team.mjs';
import { archetypes, recommendTeams, adviseTeam } from '../lib/recommend.mjs';
import { progressionTips, critGrade } from '../lib/insights.mjs';
import { buildSimulation } from '../lib/simulation.mjs';
import { validatePrefs, validateTeam } from '../lib/customization.mjs';
import { validateScan } from '../lib/scan.mjs';
import { plans, included } from '../lib/plans.mjs';

const j = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const planner = j('../public/assets/planner.en.json'), catalogue = j('../public/assets/catalogue.en.json'), metadata = j('../public/simulator/data.json');
const en = text => translate('en', text);
// A French sentence is "covered" when it changes and no obvious French word is left behind.
const leftovers = /\b(niveau|vœux?|moras|artéfacts?|pièces?|personnages?|aptitudes?|équipe|ouvert|Livres|Matériaux|Donjon|pity douce|Au pire|Avec vos?|garanti|Réactions?|Survie|Résonance|porté|manque|identifié)/;
// Words that are identical in both languages.
const same = new Set(['Phase 2', 'Excellent', 'Natlan', 'Nod-Krai', 'Raiden National', 'Raiden hypercarry', 'Skirk Cryo/Hydro', 'Neuvillette Hydro', 'Set', '7.2 · Phase 2', '7.3 · Phase 1']);
const covered = (text, where = '') => { const out = en(text); if (same.has(text)) return out; assert.notEqual(out, text, `not translated ${where}: ${text}`); assert.doesNotMatch(out, leftovers, `French left in: ${out}`); return out; };

test('advice tips are fully translated, whatever branch built them', () => {
  const texts = [];
  const tips = [
    ...currencyAdvice({ materials: { Mora: 100000, Primogem: 500, IntertwinedFate: 3, MasterlessStardust: 450, MasterlessStarglitter: 12 }, profile: { adventureRank: 55 } }, { now: new Date(2026, 11, 1) }),
    ...currencyAdvice({ materials: { Primogem: 160, IntertwinedFate: 1, MasterlessStarglitter: 12 } }),
    ...currencyAdvice({ materials: { Primogem: 160 * 40, IntertwinedFate: 2 } }, { wish: { pity: 80, guaranteed: false } }),
    ...currencyAdvice({ materials: { Primogem: 160 * 4 } }, { wish: { pity: 10, guaranteed: true } }),
    ...currencyAdvice({ materials: { Primogem: 160 } }, { wish: { pity: 89, guaranteed: true } }),
    ...currencyAdvice({ materials: { Primogem: 0, IntertwinedFate: 0 } }, { wish: { pity: 5, guaranteed: false } }),
  ];
  for (const tip of tips) texts.push(tip.title, tip.text, tip.badge);
  assert.ok(tips.length >= 8);
  for (const text of texts.filter(Boolean)) covered(text, 'advice');
  assert.equal(en('0 vœu sur les bannières événement'), '0 wishes on the event banners');
});

test('planner guide, goals and farm labels are translated', () => {
  const data = { characters: [{ key: 'Bennett', level: 70, ascension: 4, constellation: 6, talent: { auto: 1, skill: 6, burst: 8 } }], weapons: [{ key: 'AquilaFavonia', level: 20, ascension: 1, refinement: 1, location: 'Bennett' }], artifacts: [{ setKey: 'EmblemOfSeveredFate', slotKey: 'sands', rarity: 5, level: 8, mainStatKey: 'hp_', location: 'Bennett', lock: false, substats: [{ key: 'atk_', value: 5 }] }], materials: {} };
  for (const day of [1, 2]) {
    const guide = upgradeGuide(data.characters[0], data, catalogue, planner, day);
    assert.ok(guide.steps.length >= 4);
    for (const step of guide.steps) { covered(step.area, 'area'); covered(step.title, 'step title'); covered(step.text, 'step text'); }
  }
  for (const goal of Object.values(goals)) { covered(goal.label); if (goal.hint) covered(goal.hint); }
  dayNames.forEach(d => covered(d));
  for (const info of [{ days: [1, 4] }, { days: [2, 5] }, { days: [3, 6] }]) covered(daysLabel(info));
  const plan = goalPlan(data, catalogue, planner, null, goals.all.target, 2);
  assert.ok(plan.today.length || plan.later.length);
  for (const [fr, sources_] of [['Boss hebdomadaire', [{ n: 'Foo', b: 2, c: 1 }]], ['Boss', [{ n: 'Foo', b: 1, c: 1 }]], ['Ennemis', [{ n: 'Foo', b: 0 }]]]) covered(farmEstimate(sources_, 5).where, fr);
});

test('primogem forecast, banners and rates are translated', () => {
  const rows = forecast({ primos: 0, target: new Date(2027, 2, 1) }, new Date(2026, 11, 2)).rows;
  assert.equal(rows.length, sources.length);
  for (const r of rows) covered(r.name, 'source');
  for (const b of nextBanners(new Date(2026, 11, 2), 4)) covered(b.label);
  covered(baseRates.fiftyFifty);
  for (const date of [new Date(2026, 10, 25), new Date(2026, 11, 30)]) {
    const up = featuredFor(date);
    covered(up.version); covered(up.checked);
  }
});

test('team analysis, summaries and recommendations are translated', () => {
  const char = key => ({ key, level: 60, ascension: 3, constellation: 0, talent: { auto: 1, skill: 4, burst: 4 } });
  const box = { characters: ['Xiangling', 'Bennett', 'Xingqiu', 'Sucrose', 'Beidou', 'Fischl', 'Zhongli', 'Ganyu', 'Nahida'].map(char), weapons: [], artifacts: [], materials: {} };
  const teams = [['Xiangling'], ['Xiangling', 'Bennett'], ['Xiangling', 'Bennett', 'Xingqiu', 'Sucrose'], ['Beidou', 'Fischl', 'Xingqiu', 'Zhongli'], ['Ganyu', 'Xiangling', 'Bennett', 'Zhongli'], ['Nahida', 'Fischl', 'Xingqiu', 'Bennett']];
  assert.equal(en('Résonance : Fervent Flammes, Cœur d’eau · Réactions : Vaporisation, Gel · Survie : Bennett'), 'Resonance: Fervent Flames, Soothing Water · Reactions: Vaporize, Freeze · Support: Bennett');
  for (const keys of teams) {
    const a = analyzeTeam(keys, box, catalogue);
    for (const line of [...a.good, ...a.bad, ...a.info]) covered(line, keys.join());
    if (keys.length > 1) covered(teamSummary(keys, catalogue), 'summary ' + keys.join());
  }
  // a fully equipped member with a strong build, a duplicated 4-piece group set and a weapon below 80
  const mk = (slotKey, location) => ({ setKey: 'NoblesseOblige', slotKey, rarity: 5, level: 20, mainStatKey: 'atk_', location, lock: false, substats: [{ key: 'critRate_', value: 10.5 }, { key: 'critDMG_', value: 21 }] });
  const worn = { ...box, weapons: [{ key: 'AquilaFavonia', level: 40, ascension: 2, refinement: 1, location: 'Bennett' }], artifacts: ['flower', 'plume', 'sands', 'goblet', 'circlet'].flatMap(s => [mk(s, 'Bennett'), mk(s, 'Xiangling')]) };
  const a = analyzeTeam(['Bennett', 'Xiangling', 'Xingqiu', 'Sucrose'], worn, catalogue);
  for (const line of [...a.good, ...a.bad, ...a.info]) covered(line, 'worn team');
  assert.ok(a.bad.some(l => /ne se cumule pas/.test(l)) && a.good.some(l => /solides/.test(l)));
  for (const archetype of archetypes) { covered(archetype.name, archetype.id); covered(archetype.tag, archetype.id); covered(archetype.text, archetype.id); }
  const advice = adviseTeam(['Xiangling', 'Bennett', 'Beidou', 'Fischl'], box, catalogue);
  assert.ok(advice.swaps.length || advice.archetype);
  for (const swap of advice.swaps) covered(swap.text, 'swap');
  assert.ok(recommendTeams(box, catalogue).length);
});

test('insights, simulation issues and validation errors are translated', () => {
  for (const cv of [50, 40, 30, 20, 5]) covered(critGrade(cv).label);
  const data = { characters: [{ key: 'Bennett', level: 85, ascension: 6, constellation: 0, talent: { auto: 1, skill: 3, burst: 4 } }, { key: 'Xiangling', level: 40, ascension: 2, constellation: 0, talent: { auto: 1, skill: 1, burst: 1 } }], weapons: [], artifacts: [{ setKey: 'A', slotKey: 'flower', rarity: 5, level: 4, mainStatKey: 'hp', location: 'Bennett', lock: false, substats: [] }, { setKey: 'A', slotKey: 'plume', rarity: 5, level: 8, mainStatKey: 'atk', location: '', lock: false, substats: [{ key: 'critRate_', value: 14 }, { key: 'critDMG_', value: 30 }] }], materials: {} };
  const tips = progressionTips(data, catalogue, 10);
  assert.ok(tips.length >= 3);
  for (const tip of tips) covered(tip.text, 'tip');
  const issues = buildSimulation({ characters: ['Bennett', 'Xiangling', 'Unknown'], duration: 2, enemyLevel: 100, resistance: 10, iterations: 20, rotation: 'char x', energy: 'normal' }, data, catalogue, metadata).issues;
  assert.ok(issues.length >= 4);
  for (const issue of issues) covered(issue, 'simulation');
  const failures = [() => validatePrefs({ pity: 200 }), () => validatePrefs({ sources: { abyss: { amount: -1 } } }), () => validatePrefs({}), () => validateTeam({ name: '' }, data), () => validateTeam({ name: 'x', characters: ['Bennett'], duration: 1 }, data), () => validateScan(null), () => validateScan({ scanId: 'x' })];
  for (const fail of failures) { let message; try { fail(); } catch (error) { message = error.message; } assert.ok(message); covered(message, 'validation'); }
  assert.equal(en('Artéfact #3 exclu : Artéfact invalide.'), 'Artifact #3 excluded: Invalid artifact.');
});

test('server errors and plan copy are translated', () => {
  for (const message of ['Pseudo ou mot de passe incorrect.', 'Ce pseudo est déjà utilisé.', 'Votre essai gratuit est terminé. Choisissez une formule pour continuer.', 'Trop de tentatives. Réessayez dans dix minutes.', 'Code incorrect ou déjà utilisé. Attendez le suivant et réessayez.', 'Mot de passe : 8 à 128 caractères.', 'Appareil non associé ou accès révoqué.', 'Équipe introuvable.', 'Erreur interne. Vos données précédentes sont conservées.'])
    assert.notEqual(en(message), message, message);
  assert.match(en('Votre abonnement n’a pas pu être résilié, le compte n’a pas été supprimé. Réessayez plus tard ou écrivez à aide@exemple.fr.'), /^Your subscription could not be cancelled.*aide@exemple\.fr\.$/);
  for (const plan of plans) for (const field of ['name', 'price', 'period', 'short', 'monthly', 'note']) covered(plan[field] === 'Sans engagement' ? plan[field] : plan[field], plan.id + field);
  for (const line of included) covered(line, 'included');
});
