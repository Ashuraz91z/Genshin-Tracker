// Génère le String Catalog de l'app (GenshinTracker/Localizable.xcstrings) depuis le dictionnaire anglais du site
// (web/lib/locales/en, clé = texte français) et les textes propres à l'app (GenshinTracker/ios-strings.en.json).
// Écrit aussi l'ordre des clés à trous ({n}…) : la traduction d'une phrase construite essaie les motifs dans cet ordre, comme le site.
// Usage : node ios/scripts/strings.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const site = (await import(new URL('../../web/lib/locales/en/index.mjs', import.meta.url))).default;
const app = JSON.parse(readFileSync(root + 'GenshinTracker/ios-strings.en.json', 'utf8'));
const all = { ...site, ...app };
const strings = {};
for (const key of Object.keys(all).sort()) strings[key] = { extractionState: 'manual', localizations: { en: { stringUnit: { state: 'translated', value: all[key] } } } };
writeFileSync(root + 'GenshinTracker/Localizable.xcstrings', JSON.stringify({ sourceLanguage: 'fr', strings, version: '1.0' }, null, 2) + '\n');
writeFileSync(root + 'GenshinTracker/patterns.json', JSON.stringify(Object.keys(all).filter(k => /\{\w+\}/.test(k))) + '\n');
console.log(Object.keys(all).length + ' textes');
