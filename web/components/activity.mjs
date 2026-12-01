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
