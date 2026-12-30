import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';

test('each new subscription is confirmed once to the player and to the operator, with a catch-up for missed ones',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-subscriber-')),sent=[],end=Math.floor(Date.UTC(2099,0,13,4)/1000);let down=false,userId;
  const sub=(id,status,interval,extra={})=>({id,customer:'cus_'+id,status,...extra,items:{data:[{current_period_end:end,price:{recurring:{interval}}}]}});
  const subs={sub_t:sub('sub_t','trialing','year'),sub_m:sub('sub_m','active','month'),sub_c:sub('sub_c','trialing','year',{cancel_at_period_end:true}),sub_new:sub('sub_new','active','month')};
  const stripe=async(method,path)=>{if(path==='checkout/sessions/cs_ok')return {client_reference_id:userId,subscription:'sub_new'};const s=subs[path.split('/')[1]];if(s)return s;throw new Error('unexpected '+path);};
  const api=createApi({dbPath:join(folder,'t.sqlite'),stripe,supportEmail:'boss@example.com',mailer:async mail=>{if(down)throw new Error('SMTP en panne');sent.push(mail);return {};}});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const add=(name,id,status,plan)=>{const user=api.store.register(name,'long-enough-password',name.toLowerCase()+'@example.com').id;api.store.setBilling(user,{customer:'cus',subscription:id,status,plan,until:end*1000});};
  // Subscribed before the mail existed; Resilie looks active locally but Stripe says it is ending.
  add('Essai','sub_t','trialing','year');add('Resilie','sub_c','trialing','year');
  down=true;assert.equal(await api.sendSubscriberMails(),0);assert.equal(sent.length,0);
  down=false;assert.equal(await api.sendSubscriberMails(),1,'retried once the SMTP is back');
  assert.deepEqual(sent.map(m=>m.to),['essai@example.com','boss@example.com']);
  assert.match(sent[0].text,/premier paiement aura lieu le 13 janvier 2099/);assert.match(sent[0].text,/14,99 €/);assert.match(sent[1].subject,/Essai \(annuel\)/);
  assert.equal(await api.sendSubscriberMails(),0,'once per subscription');
  add('Mensuel','sub_m','active','month');assert.equal(await api.sendSubscriberMails(),1);
  assert.match(sent[2].text,/actif dès maintenant/);assert.match(sent[2].text,/formule mensuelle.*1,99 €/);assert.doesNotMatch(sent[2].text,/premier paiement/i);

  let cookie;const call=async(path,data)=>{const r=await api.handle(new Request('http://localhost'+path,{method:'POST',headers:{host:'localhost',origin:'http://localhost','content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(data)}));cookie=r.headers.get('set-cookie')?.split(';')[0]??cookie;return r.status;};
  await call('/api/register',{name:'Retour',password:'long-enough-password',email:'retour@example.com',terms:true});
  userId=api.store.db.prepare("SELECT id FROM users WHERE name='Retour'").get().id;sent.length=0;
  assert.equal(await call('/api/billing/confirm',{session:'cs_ok'}),200);assert.equal(await call('/api/billing/confirm',{session:'cs_ok'}),200);
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(sent.map(m=>m.to),['retour@example.com','boss@example.com'],'the return from checkout sends right away, a reload does not');
});
