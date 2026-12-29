'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useReportWebVitals } from 'next/web-vitals';

// Records which pages and buttons are used and which errors happen, never what people type.
const queue=[];
const clean=text=>String(text??'').replace(/\s+/g,' ').trim().slice(0,80);
// A browser marked « internal » (the admin's own, from the panel) is not counted.
export const internal=()=>{try{return localStorage.getItem('gt_internal')==='1';}catch{return false;}};
export function push(kind,name,detail) {if(name&&queue.length<200&&!internal())queue.push({kind,name:clean(name),detail:detail&&String(detail).slice(0,400)});}
const staff=()=>/^\/(admin|market)(\/|$)/.test(location.pathname);
// Arrival from outside (never an in-site page or a reload): the referring site's host or the link's utm_source, no storage on the device.
let entered=false;
function enter() {
  if(entered||internal()||staff())return;entered=true;
  let from='';try{from=document.referrer&&new URL(document.referrer).hostname;}catch{}
  if(from===location.hostname||performance.getEntriesByType('navigation')[0]?.type!=='navigate')return;
  queue.push({kind:'entry',name:location.pathname,detail:(new URLSearchParams(location.search).get('utm_source')??from).slice(0,100)});flush();
}
const landing=typeof location==='undefined'?'':location.pathname;
function vital({name,value}) {
  if(!['LCP','INP','CLS','TTFB'].includes(name)||internal()||staff()||queue.length>=200)return;
  queue.push({kind:'vital',name:landing,metric:name,value});if(document.visibilityState==='hidden')flush();
}
function flush() {
  if(!queue.length)return;
  fetch('/api/events',{method:'POST',keepalive:true,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({events:queue.splice(0,50)})}).catch(()=>{});
}

export default function Telemetry() {
  const pathname=usePathname();
  useReportWebVitals(vital);
  useEffect(enter,[]);
  useEffect(()=>{if(!pathname.startsWith('/admin'))push('page',pathname);},[pathname]);
  useEffect(()=>{
    const click=event=>{
      if(location.pathname.startsWith('/admin'))return;
      const target=event.target.closest?.('button,a,[role=tab],summary');
      if(target)push('click',target.dataset.track??target.getAttribute('aria-label')??target.textContent??target.getAttribute('href'),location.pathname);
    };
    const error=event=>push('error',event.message??'Erreur',`${event.filename??''}:${event.lineno??''} ${location.pathname}`);
    const rejection=event=>push('error',event.reason?.message??String(event.reason),location.pathname);
    const hide=()=>{if(document.visibilityState==='hidden')flush();};
    const timer=setInterval(flush,15000);
    document.addEventListener('click',click,{capture:true});window.addEventListener('error',error);window.addEventListener('unhandledrejection',rejection);document.addEventListener('visibilitychange',hide);
    return()=>{clearInterval(timer);document.removeEventListener('click',click,{capture:true});window.removeEventListener('error',error);window.removeEventListener('unhandledrejection',rejection);document.removeEventListener('visibilitychange',hide);};
  },[]);
  return null;
}
