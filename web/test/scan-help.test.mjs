import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';

test('a scan full of errors sends one help mail a month, to confirmed addresses only',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-scan-help-')),sent=[];
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async mail=>{sent.push(mail);return {};}});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const player=(name,verified)=>{const {id}=api.store.register(name,'long-enough-password',name.toLowerCase()+'@example.com');if(verified)api.store.verifyEmail(id);
    return {id,token:api.store.connect({id,name},'PC').token};};
  let n=0;
  const sync=async({token},errors,weapons=[])=>{const response=await api.handle(new Request('http://localhost/api/sync',{method:'POST',headers:{Host:'localhost','Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({scanId:'scan-number-'+String(++n).padStart(8,'0'),capturedAt:new Date().toISOString(),good:{format:'GOOD',version:3,weapons},report:{status:'finished_with_errors',selected:{weapons:true},resolution:'1280x720',errors}})}));
    assert.equal(response.status,200,await response.clone().text());};
  const sword={key:'DullBlade',level:1,ascension:0,refinement:1,location:'',lock:false},a=player('Alpha',true);
  await sync(a,['one error'],[sword]);assert.equal(sent.length,0,'a small problem is not worth a mail');
  await sync(a,Array(50).fill('Invalid refinement level'));
  assert.equal(sent.length,1);assert.equal(sent[0].to,'alpha@example.com');assert.match(sent[0].text,/HDR/);assert.equal(sent[0].replyTo,'contact@genshin-tracker.com');assert.match(sent[0].text,/1280 × 720/);assert.match(sent[0].text,/\(50\)/);
  for(const body of [sent[0].text,sent[0].html])for(const url of ['https://youtu.be/C-nVFi8LKV0','https://youtu.be/vw5h-ACJj8s','https://discord.gg/2U3tMjPQHg','/sync'])assert.ok(body.includes(url),url);
  await sync(a,Array(50).fill('Invalid refinement level'));assert.equal(sent.length,1,'not twice in a month');
  assert.ok(api.store.scanHelpDue(a.id,'scan-number-00000003',Date.now()+31*864e5));
  const b=player('Beta',false);
  assert.equal(api.store.sync(b.id,'PC',{scanId:'scan-of-beta-000001',capturedAt:new Date().toISOString(),good:{format:'GOOD',version:3,weapons:[]},report:{selected:{weapons:true},errors:['x']}}).ok,true);
  assert.equal(api.store.scanHelpDue(b.id,'scan-of-beta-000001'),null,'unconfirmed address');
});
