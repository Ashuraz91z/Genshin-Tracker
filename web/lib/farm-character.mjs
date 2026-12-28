import { characterNeeds } from './planner.mjs';

// Characters with a public /farm/<slug> page. Add a planner.json key here to publish one more.
const featured = ['Furina', 'Mavuika', 'Neuvillette', 'RaidenShogun', 'Nahida', 'KaedeharaKazuha', 'HuTao', 'Arlecchino', 'Skirk', 'Columbina'];
export const farmCharacters = featured.map(key => ({ key, slug: key.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase() }));

// Materials from level 1 to 90 (ascension) and from 1 to 10 on the three talents, with where each one comes from.
export function characterFarm(planner, catalogue, key) {
  const plan = planner.characters[key];
  const ascension = characterNeeds({ ascension: 0 }, plan, { ascension: 6, talent: 1 });
  const talents = characterNeeds({ ascension: 6 }, plan, { ascension: 6, talent: 10 });
  const rows = Object.keys({ ...ascension, ...talents }).filter(k => k !== 'Mora').map(k => {
    const drops = planner.drops[k] ?? [], info = planner.materialDays[k];
    return { key: k, name: catalogue.materials[k].name, ascension: ascension[k] ?? 0, talents: talents[k] ?? 0,
      kind: info ? 'domain' : k === 'CrownOfInsight' ? 'crown' : drops.length ? ['enemy', 'boss', 'weekly'][drops[0].b] : 'explore',
      domain: info?.domain, drops: drops.map(d => d.n) };
  });
  const book = planner.materialDays[plan.talentBook];
  return { rows, mora: (ascension.Mora ?? 0) + (talents.Mora ?? 0), days: book.days, domain: book.domain, region: planner.domainPlaces[book.domain]?.[0], bookName: catalogue.materials[plan.talentBook].name };
}
