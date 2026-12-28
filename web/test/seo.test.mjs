import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { farmWeek, gameDay } from '../lib/farm-week.mjs';
import { alternates } from '../lib/i18n.mjs';
const json = name => JSON.parse(readFileSync(new URL('../public/assets/' + name, import.meta.url)));

test('game day changes at 04:00 UTC+1', () => {
  assert.equal(gameDay(new Date('2026-12-28T02:59:00Z')), 0);
  assert.equal(gameDay(new Date('2026-12-28T03:00:00Z')), 1);
});

test('farm week lists every book and weapon family once, today first, in both languages', () => {
  for (const suffix of ['', '.en']) {
    const planner = json(`planner${suffix}.json`), week = farmWeek(planner, json(`catalogue${suffix}.json`), 2);
    assert.deepEqual(week[0].days, [2, 5]);
    const books = week.flatMap(w => w.books), expected = new Set(Object.values(planner.characters).map(c => c.talentBook).filter(Boolean));
    assert.equal(books.length, expected.size);
    assert.ok(week[0].books.find(b => b.key === 'TeachingsOfJustice').users.includes('Furina'));
    for (const w of week) { assert.equal(w.weapons.length, w.books.length); for (const r of [...w.books, ...w.weapons]) assert.ok(r.name && r.region && r.users.length, r.key); }
  }
});

test('alternates point both languages at each other', () => {
  const languages = { fr: '/farm', en: '/en/farm', 'x-default': '/en/farm' };
  assert.deepEqual(alternates('fr', '/farm'), { canonical: '/farm', languages });
  assert.deepEqual(alternates('en', '/farm'), { canonical: '/en/farm', languages });
});
