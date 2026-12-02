'use client';
// Landing page demo: the notebook's real components (farm plan, character cards, equipment, team simulation)
// fed with a hand-written demo account. Heavy data (catalogue, planner, simulator) loads only when the demo nears the viewport.
import { useEffect, useRef, useState } from 'react';
import FarmToday from './FarmToday';
import TeamInsights from './TeamInsights';
import CharacterEquipment from './CharacterEquipment';
import { CharacterCard } from './Collection';
import { useT } from './useLocale';
import { characterEquipment } from '../lib/collection.mjs';
import { defaultRotation } from '../lib/simulation.mjs';
import { demoData, demoCatalogue as demoCatalogueFr, demoCatalogueEn } from '../lib/demo-account.mjs';

const pickEvent = 'landing-demo:character';
const demoTeamsFr = [{ id: 'hydro', name: 'Neuvillette Hydro', characters: ['Neuvillette', 'Furina', 'Zhongli', 'Bennett'] }, { id: 'vape', name: 'Mavuika vaporisation', characters: ['Mavuika', 'Furina', 'Bennett', 'Clorinde'] }];
const card = (key, onClick, demoCatalogue) => { const character = demoData.characters.find(c => c.key === key); return <CharacterCard key={key} character={character} reference={demoCatalogue.characters[key]} equipment={characterEquipment(demoData, demoCatalogue, key)} onClick={onClick} />; };

// Hero: three real character cards. A click opens that character in the demo below.
export function HeroCards({ hint }) {
  const demoCatalogue = useT().locale === 'en' ? demoCatalogueEn : demoCatalogueFr;
  const open = key => window.dispatchEvent(new CustomEvent(pickEvent, { detail: key }));
  return <div className="landing-hero-cards"><div className="landing-hero-fan">{['Mavuika', 'Furina', 'Arlecchino'].map(key => card(key, () => open(key), demoCatalogue))}</div><p>{hint}</p></div>;
}

export default function LandingDemo({ tabs, note, more, less }) {
  const t0 = useT(), demoCatalogue = t0.locale === 'en' ? demoCatalogueEn : demoCatalogueFr, demoTeams = demoTeamsFr.map(x => ({ ...x, name: t0(x.name) }));
  const root = useRef(null), pick = useRef(null), [near, setNear] = useState(false), [tab, setTab] = useState('farm'), [open, setOpen] = useState(false), [picked, setPicked] = useState('Furina');
  const [catalogue, setCatalogue] = useState(null), [metadata, setMetadata] = useState(null), [draft, setDraft] = useState({ ...demoTeams[0], duration: 20, enemyLevel: 100, resistance: 10, iterations: 100, rotation: '', energy: 'normal' });
  useEffect(() => {
    // The landing is always dark; the app components pick their palette from data-theme. Restored on leave.
    const html = document.documentElement, theme = html.dataset.theme;
    html.dataset.theme = 'dark';
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '600px' });
    io.observe(root.current);
    const onPick = e => { setNear(true); pick.current(e.detail); };
    window.addEventListener(pickEvent, onPick);
    return () => { io.disconnect(); window.removeEventListener(pickEvent, onPick); if (theme) html.dataset.theme = theme; else delete html.dataset.theme; };
  }, []);
  useEffect(() => {
    if (!near) return;
    let alive = true;
    fetch(t0.locale === 'en' ? '/assets/catalogue.en.json' : '/assets/catalogue.json').then(r => r.json()).then(c => alive && setCatalogue(c)).catch(() => {});
    fetch('/simulator/data.json').then(r => r.json()).then(m => { if (!alive) return; setMetadata(m); setDraft(d => ({ ...d, rotation: defaultRotation(d.characters, m) })); }).catch(() => {});
    return () => { alive = false; };
  }, [near]);
  const show = key => { setTab('characters'); setPicked(key); setOpen(true); requestAnimationFrame(() => requestAnimationFrame(() => root.current?.querySelector('.landing-demo-equipment')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }))); };
  // Links inside the app components point to pages that need an account: keep the visitor on the demo.
  pick.current = show;
  const stay = e => { if (e.target.closest('a[href^="/"]')) e.preventDefault(); };
  const current = tabs.find(t => t.id === tab);
  return <div className="landing-demo" ref={root}>
    <div className="landing-demo-tabs" role="tablist" aria-label={note}>{tabs.map(t => <button key={t.id} role="tab" id={'demo-tab-' + t.id} aria-selected={t.id === tab} aria-controls="demo-panel" onClick={() => { setTab(t.id); setOpen(false); }}>{t.label}</button>)}</div>
    <p className="landing-demo-text">{current.text}</p>
    <div className="landing-demo-stage" data-open={open} id="demo-panel" role="tabpanel" aria-labelledby={'demo-tab-' + tab} onClickCapture={stay}>
      {tab === 'farm' && (catalogue ? <FarmToday data={demoData} catalogue={catalogue} teams={demoTeams} /> : <div className="landing-demo-loading" aria-busy="true" />)}
      {tab === 'characters' && <><div className="characters-grid">{demoData.characters.map(c => <div key={c.key} className={c.key === picked ? 'landing-demo-picked' : undefined}>{card(c.key, () => show(c.key), demoCatalogue)}</div>)}</div>
        <div className="panel landing-demo-equipment"><CharacterEquipment data={demoData} catalogue={demoCatalogue} characterKey={picked} onEdit={() => {}} /></div></>}
      {tab === 'teams' && <TeamInsights draft={draft} data={demoData} catalogue={catalogue ?? demoCatalogue} metadata={metadata} />}
    </div>
    <div className="landing-demo-foot"><button className="button secondary" aria-expanded={open} aria-controls="demo-panel" onClick={() => setOpen(o => !o)}>{open ? less : more}</button><p className="landing-demo-note">{note}</p></div>
  </div>;
}
