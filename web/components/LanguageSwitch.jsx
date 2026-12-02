'use client';
import { usePathname } from 'next/navigation';
import { useLocale } from './useLocale';
import { localePath, LOCALE_COOKIE } from '../lib/i18n.mjs';

// FR / EN switch. A full page load, since the language is chosen on the server; the cookie keeps the choice
// for French links (emails, bookmarks), which proxy.js then sends to /en.
export default function LanguageSwitch({ className = 'language-switch' }) {
  const locale = useLocale(), base = (usePathname() ?? '/').replace(/^\/en(?=\/|$)/, '') || '/';
  const pick = l => () => { document.cookie = `${LOCALE_COOKIE}=${l};path=/;max-age=31536000;samesite=lax`; };
  return <nav className={className} aria-label={locale === 'en' ? 'Language' : 'Langue'}>
    {[['fr', 'FR', 'Français'], ['en', 'EN', 'English']].map(([l, short, name]) =>
      <a key={l} href={localePath(l, base)} hrefLang={l} lang={l} title={name} aria-current={l === locale ? 'true' : undefined} onClick={pick(l)}>{short}</a>)}
  </nav>;
}
