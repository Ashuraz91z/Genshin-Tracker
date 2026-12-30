import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';

test('every mail is kept for the panel, without its one-time link, until 90 days or account deletion',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-mails-')),sent=[];let down=false;
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async mail=>{if(down)throw new Error('SMTP en panne');sent.push(mail);return {};}});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const {id}=api.store.register('Alpha','long-enough-password','alpha@example.com');
  const forgot=()=>api.handle(new Request('http://localhost/api/password/forgot',{method:'POST',headers:{Host:'localhost',Origin:'http://localhost','Content-Type':'application/json'},body:JSON.stringify({email:'alpha@example.com'})}));
  assert.equal((await forgot()).status,200);down=true;assert.equal((await forgot()).status,200);
  const {mails}=api.store.adminOverview(),ok=mails.find(m=>m.status==='sent'),failed=mails.find(m=>m.status==='failed');
  assert.equal(mails.length,2);assert.equal(ok.user,'Alpha');assert.equal(ok.recipient,'alpha@example.com');assert.equal(ok.subject,sent[0].subject);
  const token=sent[0].text.match(/token=([\w-]+)/)[1];
  assert.ok(!JSON.stringify(mails).includes(token));assert.match(ok.body,/token=\(masqué\)/);
  assert.equal(ok.designed,1);const html=api.store.mailHtml(ok.id);
  assert.ok(sent[0].html.includes(token)&&!html.includes(token));assert.match(html,/Choisir un nouveau mot de passe/);
  assert.notEqual((await api.handle(new Request('http://localhost/api/admin/mails/'+ok.id,{headers:{Host:'localhost'}}))).status,200,'admins only');
  assert.equal(failed.error,'SMTP en panne');
  api.store.db.prepare("UPDATE mails SET at=? WHERE status='sent'").run(Date.now()-91*864e5);
  assert.equal(api.store.adminOverview().mails.length,1,'purged after 90 days');
  api.store.deleteUser(id);assert.equal(api.store.adminOverview().mails.length,0,'deleted with the account');
});
