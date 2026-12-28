// Weekly domain schedule for the public /farm page, built from the same data as the notebook.
// Game day on the Europe server: resets at 04:00 UTC+1, so 03:00 UTC.
export const gameDay = (now = new Date()) => new Date(now.getTime() - 3 * 3600e3).getUTCDay();

// Three pairs of days, today's first (Sunday: everything is open, natural order).
export function farmWeek(planner, catalogue, day) {
  const pairs = [[1, 4], [2, 5], [3, 6]].sort((a, b) => b.includes(day) - a.includes(day));
  const books = new Map(), weapons = new Map(), taught = new Set();
  for (const [key, c] of Object.entries(planner.characters)) {
    for (const level of c.talents ?? []) for (const m of level) taught.add(m.key);
    if (planner.materialDays[c.talentBook]) books.set(c.talentBook, [...books.get(c.talentBook) ?? [], catalogue.characters[key]?.name ?? key]);
  }
  // One row per weapon material family: its 5-star tier, with the 5-star weapons that use it.
  for (const key of Object.keys(planner.materialDays)) if (!taught.has(key) && catalogue.materials[key]?.rarity === 5) weapons.set(key, []);
  for (const [key, w] of Object.entries(planner.weapons)) if (catalogue.weapons[key]?.rarity === 5)
    for (const m of new Set(w.ascension.flat().map(x => x.key))) weapons.get(m)?.push(catalogue.weapons[key].name);
  const rows = (map, days) => [...map].filter(([key]) => planner.materialDays[key].days.join() === days.join()).map(([key, users]) => {
    const { domain } = planner.materialDays[key];
    return { key, name: catalogue.materials[key].name, domain, region: planner.domainPlaces[domain]?.[0], users: users.sort() };
  });
  return pairs.map(days => ({ days, books: rows(books, days), weapons: rows(weapons, days) }));
}
