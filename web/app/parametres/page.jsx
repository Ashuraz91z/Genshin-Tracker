import { headers } from 'next/headers';
import Tracker from '../../components/Tracker';
import { localeFromHeaders } from '../../lib/i18n.mjs';
export async function generateMetadata(){return {title:localeFromHeaders(await headers())==='en'?'Settings — Genshin Tracker':'Paramètres — Genshin Tracker',robots:{index:false}};}
export default function Page(){return <Tracker view="settings"/>;}
