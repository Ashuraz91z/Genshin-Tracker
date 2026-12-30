// Why an event looks like someone trying to get in where they should not (null = nothing odd).
// ponytail: fixed patterns on recorded events; requests to non-API paths by scripts without JS are not recorded.
const probe=/\.(env|git|php|sql|bak|ini)\b|wp-|phpmyadmin|\.\.\/|\/etc\/|<script|cgi-bin/i;
export function suspect(e) {
  if(probe.test(`${e.name} ${e.detail??''}`))return 'Sonde (chemin piégé)';
  if(e.status===429)return 'Trop de tentatives';
  if(/\/(device\/)?login$/.test(e.name)&&e.status>=400)return 'Connexion ratée';
  if(e.name.includes('/api/admin')&&e.status>=400)return 'Tentative sur l’admin';
  if(e.status===401||e.status===403)return 'Accès refusé';
  if(e.kind==='api'&&e.status===404)return 'Route inexistante';
  return null;
}
// Semicolon CSV for French Excel. Cells starting with = + - @ are prefixed so a spreadsheet never runs them as formulas.
const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export const toCsv=rows=>'﻿'+rows.map(r=>r.map(cell).join(';')).join('\r\n');
// What an account can do right now: [label, tone]. Shared by the panel and the MCP.
export const failingPayment=['past_due','unpaid','incomplete'];
// Periods offered by the admin panel, in days; its API and the MCP accept the same ones.
export const periods=[1,2,7,30,90];
export function access(u,now=Date.now()) {
  if(u.disabled)return ['Suspendu','bad'];
  if(failingPayment.includes(u.sub_status))return ['Paiement en échec','bad'];
  if(['active','trialing'].includes(u.sub_status)&&u.sub_until>now)return [`Abonné ${u.sub_plan==='year'?'annuel':'mensuel'}`,'ok'];
  if(Date.parse(u.trial_ends)>now)return [`Essai · ${Math.ceil((Date.parse(u.trial_ends)-now)/864e5)} j`,'info'];
  return ['Sans accès','muted'];
}
// Same error seen several times → one group. open: never fixed · fixed: no occurrence since the fix · back: it happened again after the fix.
export function groupErrors(errors,fixes={}) {
  const grouped=new Map();
  for(const e of errors){const key=[e.kind,e.name,e.status,e.detail].join('|'),g=grouped.get(key)??{...e,sig:key,count:0,users:new Set(),first:e.at,last:e.at};g.count++;g.first=Math.min(g.first,e.at);g.last=Math.max(g.last,e.at);if(e.user)g.users.add(e.user);grouped.set(key,g);}
  for(const g of grouped.values()){const fixedAt=fixes[g.sig];g.state=!fixedAt?'open':g.last>fixedAt?'back':'fixed';}
  return [...grouped.values()].sort((a,b)=>b.last-a.last);
}
