import Help from '../../../components/Help';
import { headers } from 'next/headers';
import { alternates, localeFromHeaders } from '../../../lib/i18n.mjs';

const meta = {
  fr: { title: 'Aide et contact — Genshin Tracker', description: 'Questions fréquentes et formulaire de contact de Genshin Tracker.' },
  en: { title: 'Help and contact — Genshin Tracker', description: 'Frequently asked questions and the Genshin Tracker contact form.' },
};

export async function generateMetadata() {
  const locale = localeFromHeaders(await headers());
  return { ...meta[locale], alternates: alternates(locale, '/aide') };
}

// ?kamera=1.0.5 comes from « Signaler un bug » in Kamera and fills in the subject.
export default async function Page({ searchParams }) {
  const { kamera } = await searchParams;
  const locale = localeFromHeaders(await headers());
  return <Help locale={locale} kamera={/^\d+\.\d+\.\d+$/.test(kamera) ? kamera : undefined} />;
}
