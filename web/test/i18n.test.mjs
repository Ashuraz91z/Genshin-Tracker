import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { translate } from '../lib/i18n.mjs';
import english from '../lib/locales/en/index.mjs';

test('translate fills placeholders and matches sentences built by a lib', () => {
  assert.equal(translate('fr', 'Il manque {n}', { n: 3 }), 'Il manque 3');
  assert.equal(translate('en', 'Anémo'), 'Anemo');
  assert.equal(translate('en', 'Texte sans traduction'), 'Texte sans traduction');
});

// Every literal passed to t(…) / t.rich(…) in the components has an English entry.
test('every t() literal in the components has an English translation', () => {
  const dir = new URL('../components/', import.meta.url), missing = [];
  for (const file of readdirSync(dir).filter(f => /\.(jsx|js|mjs)$/.test(f) && f !== 'useLocale.js')) {
    const src = readFileSync(new URL(file, dir), 'utf8');
    for (const m of src.matchAll(/\bt(?:\.rich)?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) {
      if (m[1] === '`' && m[2].includes('${')) continue;
      const key = m[2].replace(/\\(['"`\\])/g, '$1');
      if (english[key] === undefined) missing.push(`${file}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('English entries keep the placeholders of the French key', () => {
  const bad = Object.entries(english).filter(([fr, en]) => typeof en !== 'string' || [...fr.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join() !== [...en.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join());
  assert.deepEqual(bad.map(([fr]) => fr), []);
});
