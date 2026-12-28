// Two languages: French (default, served at /) and English (served at /en/, same routes).
// proxy.js rewrites /en/... to the French route and sets x-locale: en.
export const locales = ['fr', 'en'];

export function localeFromHeaders(headers) {
  return headers.get('x-locale') === 'en' ? 'en' : 'fr';
}

// Prefix an internal path with the current language. External URLs and #anchors are returned unchanged.
export function localePath(locale, href) {
  if (locale !== 'en' || typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return href;
  return href === '/' ? '/en' : '/en' + href;
}

// Metadata for a page that exists in both languages: French speakers get /, everyone else /en.
export const alternates = (locale, path) => ({ canonical: localePath(locale, path), languages: { fr: path, en: localePath('en', path), 'x-default': localePath('en', path) } });

export const localeTag = locale => locale === 'en' ? 'en-US' : 'fr-FR';
export const LOCALE_COOKIE = 'gt-locale';

// Interface text is written in French in the code; English comes from lib/locales/en/*.mjs, keyed by the French text.
// A key may hold {placeholders}: t('Il manque {n} moras', {n}) fills them, and a finished French sentence built by a lib
// (advice, planner…) is matched against the same key, its captured parts being translated in turn.
// shortcut: the English dictionary ships to every visitor (~tens of kB); split it by page if it grows.
import english from './locales/en/index.mjs';
const fill = (text, vars) => vars ? text.replace(/\{(\w+)\}/g, (all, k) => vars[k] ?? all) : text;
const patterns = Object.entries(english).filter(([fr]) => /\{\w+\}/.test(fr)).map(([fr, en]) => {
  const names = [], source = fr.split(/(\{\w+\})/).map(p => { const m = /^\{(\w+)\}$/.exec(p); if (m) { names.push(m[1]); return '([\\s\\S]+?)'; } return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('');
  return { re: new RegExp('^' + source + '$'), names, en };
});
// A number a lib formatted in French (« 1 234 567 », « 1,2 M ») inside a sentence → English format (1,234,567 / 1.2M).
const frNumber = /^(-?\d{1,3}(?:[ \u202f\u00a0]\d{3})*)(?:,(\d+))?([ \u202f\u00a0]?(?:M|k|%))?$/;
const number = v => { const m = frNumber.exec(v); return m ? m[1].replace(/[ \u202f\u00a0]/g, ',') + (m[2] ? '.' + m[2] : '') + (m[3] ? (m[3].trim() === '%' ? '%' : m[3].trim()) : '') : v; };
const seen = new Map();
export function translate(locale, text, vars) {
  if (typeof text !== 'string' || !text) return text;
  if (locale !== 'en') return fill(text, vars);
  if (english[text] !== undefined) return fill(english[text], vars);
  if (vars) return fill(text, vars);
  if (seen.has(text)) return seen.get(text);
  let out = text;
  for (const p of patterns) {
    const m = p.re.exec(text);
    if (m) { const v = Object.fromEntries(p.names.map((n, i) => [n, translate('en', number(m[i + 1]))])); out = fill(p.en, v); break; }
  }
  if (seen.size < 5000) seen.set(text, out);
  return out;
}
