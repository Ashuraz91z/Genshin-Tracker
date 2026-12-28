import Link from 'next/link';
import { headers } from 'next/headers';
import styles from '../../../components/legal.module.css';
import { alternates, localeFromHeaders, localePath, translate } from '../../../lib/i18n.mjs';
import { dayNames } from '../../../lib/planner.mjs';
import { farmWeek, gameDay } from '../../../lib/farm-week.mjs';
import { farmCharacters } from '../../../lib/farm-character.mjs';
import { gameData } from './data';

const copy = {
  fr: {
    title: 'Quoi farmer aujourd’hui sur Genshin Impact — Genshin Tracker',
    description: 'Les livres d’aptitudes et matériaux d’arme Genshin Impact disponibles aujourd’hui et chaque jour de la semaine, avec le donjon, la région et les personnages concernés.',
    h1: 'Quoi farmer aujourd’hui sur Genshin Impact ?',
    today: day => <>Aujourd’hui, c’est <strong>{day.toLowerCase()}</strong> sur le serveur Europe. Les donjons changent chaque jour à 4 h, heure du serveur.</>,
    sunday: 'Le dimanche, tous les donjons sont ouverts : vous choisissez le livre ou le matériau que vous voulez.',
    others: 'Le dimanche, tous les matériaux de cette page sont disponibles.',
    open: 'ouvert aujourd’hui', and: ' et ', books: 'Livres d’aptitudes', weapons: 'Matériaux d’arme',
    book: 'Livre', material: 'Matériau', domain: 'Donjon', characters: 'Personnages', arms: 'Armes 5★',
    sheets: 'Matériaux par personnage', ctaTitle: 'Et pour votre compte ?', cta: 'Genshin Tracker trie cette liste selon vos personnages, ce que vous avez déjà et votre objectif, et estime la résine nécessaire.', link: 'Essayer gratuitement pendant 14 jours', home: 'Découvrir Genshin Tracker',
  },
  en: {
    title: 'What to farm today in Genshin Impact — Genshin Tracker',
    description: 'Genshin Impact talent books and weapon materials available today and every day of the week, with the domain, region and characters who need them.',
    h1: 'What should I farm today in Genshin Impact?',
    today: day => <>Today is <strong>{day}</strong> on the Europe server. Domains change every day at 4 a.m. server time.</>,
    sunday: 'On Sunday every domain is open: pick the book or material you want.',
    others: 'On Sunday, every material on this page is available.',
    open: 'open today', and: ' and ', books: 'Talent books', weapons: 'Weapon materials',
    book: 'Book', material: 'Material', domain: 'Domain', characters: 'Characters', arms: '5★ weapons',
    sheets: 'Materials by character', ctaTitle: 'What about your account?', cta: 'Genshin Tracker sorts this list by your characters, what you already own and your goal, and estimates the resin you need.', link: 'Try it free for 14 days', home: 'Discover Genshin Tracker',
  },
};

export async function generateMetadata() {
  const locale = localeFromHeaders(await headers()), { title, description } = copy[locale];
  return { title, description, alternates: alternates(locale, '/farm') };
}

function Table({ caption, first, last, rows, c }) {
  return <div className={styles.table}><table><caption>{caption}</caption><thead><tr><th scope="col">{first}</th><th scope="col">{c.domain}</th><th scope="col">{last}</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.key}><th scope="row">{r.name}</th><td>{r.domain}{r.region && <><br />{r.region}</>}</td><td>{r.users.join(', ')}</td></tr>)}</tbody></table></div>;
}

export default async function Page() {
  const locale = localeFromHeaders(await headers()), c = copy[locale], day = gameDay(), name = d => translate(locale, dayNames[d]);
  const { planner, catalogue } = gameData[locale], week = farmWeek(planner, catalogue, day);
  return <>
    <h1>{c.h1}</h1>
    <p>{c.today(name(day))} {day === 0 ? c.sunday : c.others}</p>
    {week.map(({ days, books, weapons }) => {
      const label = days.map(name).join(c.and);
      return <section key={label}><h2>{label}{(day === 0 || days.includes(day)) && ` — ${c.open}`}</h2>
        <Table caption={`${c.books} · ${label}`} first={c.book} last={c.characters} rows={books} c={c} />
        <Table caption={`${c.weapons} · ${label}`} first={c.material} last={c.arms} rows={weapons} c={c} /></section>;
    })}
    <h2>{c.sheets}</h2>
    <p>{farmCharacters.map((x, i) => <span key={x.key}>{i > 0 && ' · '}<Link href={localePath(locale, '/farm/' + x.slug)}>{catalogue.characters[x.key].name}</Link></span>)}</p>
    <h2>{c.ctaTitle}</h2><p>{c.cta}</p>
    <p><Link href={localePath(locale, '/app')}>{c.link}</Link> · <Link href={localePath(locale, '/')}>{c.home}</Link></p>
  </>;
}
