'use client';
import { createContext, useContext, useMemo } from 'react';
import { translate, localePath, localeTag } from '../lib/i18n.mjs';

const Locale = createContext('fr');
// Set once in the root layout from the x-locale header (/en/... pages are English).
export function LocaleProvider({ locale, children }) { return <Locale.Provider value={locale}>{children}</Locale.Provider>; }
export const useLocale = () => useContext(Locale);

// t('Texte français', {vars}) → the English text on /en pages. Also carries the locale helpers so one hook is enough:
// t.locale, t.tag ('fr-FR' | 'en-US', for toLocaleString / Intl), t.L(href) for internal links,
// t.rich('… {b} …', {b: <b>…</b>}) when the sentence holds elements.
export function useT() {
  const locale = useContext(Locale);
  return useMemo(() => {
    const t = (text, vars) => translate(locale, text, vars);
    t.locale = locale; t.tag = localeTag(locale); t.L = href => localePath(locale, href);
    t.rich = (text, nodes) => translate(locale, text).split(/\{(\w+)\}/).map((p, i) => i % 2 ? <span key={i}>{nodes[p]}</span> : p);
    return t;
  }, [locale]);
}
