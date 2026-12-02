'use client';
import { useEffect, useState } from 'react';
import { useLocale } from './useLocale';
const cache={};
export default function usePlanner() {
  const locale=useLocale(),[planner,setPlanner]=useState(null);
  useEffect(()=>{let alive=true;(cache[locale]??=fetch(locale==='en'?'/assets/planner.en.json':'/assets/planner.json').then(r=>{if(!r.ok)throw Error();return r.json();}).catch(()=>{delete cache[locale];return null;})).then(p=>{if(alive)setPlanner(p);});return()=>{alive=false;};},[locale]);
  return planner;
}
