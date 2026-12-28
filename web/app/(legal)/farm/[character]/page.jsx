import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import styles from '../../../../components/legal.module.css';
import { alternates, localeFromHeaders, localePath, localeTag, translate } from '../../../../lib/i18n.mjs';
import { dayNames, openOn } from '../../../../lib/planner.mjs';
import { characterFarm, farmCharacters } from '../../../../lib/farm-character.mjs';
import { gameDay } from '../../../../lib/farm-week.mjs';
import { gameData } from '../data';

const copy = {
  fr: {
    title: name => `${name} : matériaux d’élévation, aptitudes et jours de farm — Genshin Tracker`,
    description: (name, book, days) => `Tous les matériaux de ${name} dans Genshin Impact, du niveau 1 au 90 et aptitudes 10 : quantités, donjons, ennemis et boss. ${book} : ${days} et dimanche.`,
    h1: name => `${name} : matériaux d’élévation et d’aptitudes`,
    days: (book, domain, days) => <>Livres d’aptitudes : <strong>{book}</strong>, {domain}. Disponibles le <strong>{days} et dimanche</strong>.</>,
    open: day => `Aujourd’hui, ${day} : ce donjon est ouvert (serveur Europe).`, closed: day => `Aujourd’hui, ${day} : ce donjon propose d’autres livres (serveur Europe).`,
    listTitle: 'Tous les matériaux nécessaires', caption: 'Élévation : du niveau 1 au 90. Aptitudes : les trois, du niveau 1 au 10.',
    material: 'Matériau', ascension: 'Élévation', talents: 'Aptitudes', where: 'Où le trouver',
    mora: n => <>Il faut aussi <strong>{n} moras</strong>. Les livres d’expérience, et les moras dépensés pour les utiliser, ne sont pas comptés.</>,
    explore: 'À ramasser en exploration', crown: 'Récompense d’événement ou d’offrande', enemy: 'Ennemis', boss: 'Boss', weekly: 'Boss hebdomadaire',
    ctaTitle: name => `Combien vous en manque-t-il pour ${name} ?`, cta: 'Genshin Tracker lit votre inventaire et vous dit ce qui manque, quoi farmer aujourd’hui et combien de résine prévoir.', link: 'Essayer gratuitement pendant 14 jours', all: 'Quoi farmer aujourd’hui', others: 'Autres personnages',
  },
  en: {
    title: name => `${name} ascension and talent materials, farm days — Genshin Tracker`,
    description: (name, book, days) => `Every material ${name} needs in Genshin Impact, from level 1 to 90 and talents to 10: amounts, domains, enemies and bosses. ${book}: ${days} and Sunday.`,
    h1: name => `${name} ascension and talent materials`,
    days: (book, domain, days) => <>Talent books: <strong>{book}</strong>, {domain}. Available on <strong>{days} and Sunday</strong>.</>,
    open: day => `Today, ${day}: this domain is open for them (Europe server).`, closed: day => `Today, ${day}: this domain drops other books (Europe server).`,
    listTitle: 'All the materials you need', caption: 'Ascension: level 1 to 90. Talents: all three, level 1 to 10.',
    material: 'Material', ascension: 'Ascension', talents: 'Talents', where: 'Where to find it',
    mora: n => <>You also need <strong>{n} Mora</strong>. Character EXP books, and the Mora spent using them, are not counted.</>,
    explore: 'Gathered while exploring', crown: 'Event or offering reward', enemy: 'Enemies', boss: 'Boss', weekly: 'Weekly boss',
    ctaTitle: name => `How many are you missing for ${name}?`, cta: 'Genshin Tracker reads your inventory and tells you what is missing, what to farm today and how much resin to plan for.', link: 'Try it free for 14 days', all: 'What to farm today', others: 'Other characters',
  },
};

async function load(params) {
  const { character } = await params, key = farmCharacters.find(c => c.slug === character)?.key;
  if (!key) notFound();
  const locale = localeFromHeaders(await headers()), { planner, catalogue } = gameData[locale];
  const farm = characterFarm(planner, catalogue, key), dayName = d => locale === 'en' ? translate(locale, dayNames[d]) : dayNames[d].toLowerCase();
  return { key, slug: character, locale, c: copy[locale], catalogue, farm, info: catalogue.characters[key], dayName, days: farm.days.map(dayName).join(', ') };
}

export async function generateMetadata({ params }) {
  const { slug, locale, c, farm, info, days } = await load(params);
  return { title: c.title(info.name), description: c.description(info.name, farm.bookName, days), alternates: alternates(locale, '/farm/' + slug) };
}

export default async function Page({ params }) {
  const { key, locale, c, catalogue, farm, info, dayName, days } = await load(params), L = href => localePath(locale, href), day = gameDay();
  const n = x => x ? x.toLocaleString(localeTag(locale)) : '—';
  const where = r => r.kind === 'domain' ? r.domain : r.drops.length && r.kind !== 'crown' ? `${c[r.kind]}${locale === 'en' ? ':' : ' :'} ${r.drops.join(', ')}${r.drops.length > 2 ? '…' : ''}` : c[r.kind];
  return <>
    <h1>{c.h1(info.name)}</h1>
    <img src={info.portrait} alt={info.name} width="96" height="96" />
    <p>{'★'.repeat(info.rarity)} · {translate(locale, info.element)} · {translate(locale, info.weapon)}</p>
    <p>{c.days(farm.bookName, `${farm.domain}${farm.region ? ` (${farm.region})` : ''}`, days)}<br />{openOn(farm, day) ? c.open(dayName(day)) : c.closed(dayName(day))}</p>
    <h2>{c.listTitle}</h2>
    <div className={styles.table}><table><caption>{c.caption}</caption><thead><tr><th scope="col">{c.material}</th><th scope="col">{c.ascension}</th><th scope="col">{c.talents}</th><th scope="col">{c.where}</th></tr></thead>
      <tbody>{farm.rows.map(r => <tr key={r.key}><th scope="row">{r.name}</th><td>{n(r.ascension)}</td><td>{n(r.talents)}</td><td>{where(r)}</td></tr>)}</tbody></table></div>
    <p>{c.mora(n(farm.mora))}</p>
    <h2>{c.ctaTitle(info.name)}</h2><p>{c.cta}</p>
    <p><Link href={L('/app')}>{c.link}</Link> · <Link href={L('/farm')}>{c.all}</Link></p>
    <h2>{c.others}</h2>
    <p>{farmCharacters.filter(x => x.key !== key).map((x, i) => <span key={x.key}>{i > 0 && ' · '}<Link href={L('/farm/' + x.slug)}>{catalogue.characters[x.key].name}</Link></span>)}</p>
  </>;
}
