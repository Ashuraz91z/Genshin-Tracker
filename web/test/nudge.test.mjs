import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';

test('sign-ups who never paired a PC get one nudge after 3 days, only with a confirmed e-mail',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-nudge-')),sent=[];
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async mail=>{sent.push(mail);return {};}});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const ids={};
  for(const name of ['Dormeur','Actif','Muet']){ids[name]=api.store.register(name,'long-enough-password',name.toLowerCase()+'@example.com').id;}
  api.store.verifyEmail(ids.Dormeur);api.store.verifyEmail(ids.Actif); // Muet: e-mail never confirmed
  api.store.connect({id:ids.Actif,name:'Actif'},'PC');
  assert.equal(await api.sendInactiveNudges(),0,'too early: just signed up');
  const later=Date.now()+4*864e5;
  const due=api.store.inactiveDue(later).map(u=>u.name);
  assert.deepEqual(due,['Dormeur'],'paired and unconfirmed accounts are skipped');
  assert.equal(await api.sendInactiveNudges(later),due.length);
  assert.equal(sent[0].to,'dormeur@example.com');assert.match(sent[0].text,/\/app/);
  assert.equal(await api.sendInactiveNudges(later),0,'only once');
  assert.equal(await api.sendInactiveNudges(Date.now()+40*864e5),0,'old accounts are left alone');
});
