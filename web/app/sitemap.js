import { alternates } from '../lib/i18n.mjs';
const base='https://genshin-tracker.com';
const absolute=languages=>Object.fromEntries(Object.entries(languages).map(([l,path])=>[l,base+path]));
// Bilingual pages: one entry per language, each listing the other. Legal pages: French only.
export default function sitemap(){return [
  ...[['/','weekly',1],['/farm','daily',0.9],['/aide','monthly',0.5],['/roadmap','monthly',0.5]].flatMap(([path,changeFrequency,priority])=>['fr','en'].map(l=>{const {canonical,languages}=alternates(l,path);return {url:base+canonical,changeFrequency,priority,alternates:{languages:absolute(languages)}};})),
  ...['/mentions-legales','/confidentialite','/conditions-utilisation','/cookies'].map(path=>({url:base+path,changeFrequency:'yearly',priority:0.1})),
];}
