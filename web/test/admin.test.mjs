import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { unlock } from './admin-unlock.mjs';

test('support: a ZIP can be attached without an account, only an unlocked admin downloads it, and it is erased',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-file-')),api=createApi({dbPath:join(folder,'t.sqlite'),adminEmails:'boss@example.com'});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const raw=(path,{method='GET',data,cookie}={})=>api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost',...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
  const call=async(...args)=>{const r=await raw(...args);return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],body:await r.json()};};
  const join1=(name)=>call('/api/register',{method:'POST',data:{name,password:'long-password-1',email:name+'@example.com',terms:true}});
  const boss=await join1('boss'),player=await join1('player');
  const zip=Buffer.concat([Buffer.from([0x50,0x4b,3,4]),Buffer.alloc(100,7)]),ask=(file,cookie)=>call('/api/support',{method:'POST',cookie,data:{name:'Anonyme',email:'anon@example.com',subject:'Bug dans Kamera',body:'Le scan est bloqué.',file}});
  assert.equal((await ask(Buffer.from('<html>not a zip, long enough</html>').toString('base64'))).status,400);
  assert.equal((await ask(Buffer.alloc(10*1024*1024+4).toString('base64'))).status,413);
  assert.equal((await ask(zip.toString('base64'))).status,200);
  assert.equal((await ask(zip.toString('base64'),player.cookie)).status,200);
  const mine=(await call('/api/support',{cookie:player.cookie})).body.tickets[0];assert.equal(mine.file,zip.length);
  const url='/api/admin/ticket-files/'+mine.id;
  assert.equal((await raw(url,{cookie:player.cookie})).status,403);
  api.store.verifyEmail(api.store.userByEmail('boss@example.com').id);
  assert.equal((await raw(url,{cookie:boss.cookie})).status,403,'second factor required');
  await unlock(call,boss.cookie);
  assert.deepEqual(Buffer.from(await (await raw(url,{cookie:boss.cookie})).arrayBuffer()),zip);
  api.store.deleteUser(api.store.userByEmail('player@example.com').id);
  assert.equal((await raw(url,{cookie:boss.cookie})).status,404,'erased with the account');
  const count=()=>api.store.db.prepare('SELECT COUNT(*) n FROM ticket_files').get().n;
  assert.equal(count(),1);api.store.purge(Date.now()+31*864e5);assert.equal(count(),0,'erased after 30 days');
});

test('admin: access by confirmed e-mail, support thread, user actions, usage events',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-admin-')),sent=[];
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async mail=>{sent.push(mail);},adminEmails:'boss@example.com',supportEmail:'support@example.com'});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost','x-forwarded-for':'203.0.113.7',...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],body:await r.json()};};
  const boss=await call('/api/register',{method:'POST',data:{name:'Boss',password:'long-password-1',email:'boss@example.com',terms:true}});
  const player=await call('/api/register',{method:'POST',data:{name:'Joueuse',password:'long-password-1',email:'joueuse@example.com',terms:true}});

  assert.equal((await call('/api/admin',{cookie:boss.cookie})).status,403,'unconfirmed admin e-mail is refused');
  assert.equal((await call('/api/admin',{cookie:player.cookie})).status,403);
  api.store.verifyEmail(api.store.userByEmail('boss@example.com').id);await unlock(call,boss.cookie);
  assert.equal((await call('/api/account',{cookie:boss.cookie})).body.user.admin,true);

  // Guest contact, then a signed-in request answered from the panel.
  assert.equal((await call('/api/support',{method:'POST',data:{name:'Anonyme',email:'anon@example.com',subject:'Question',body:'Bonjour, une question.'}})).status,200);
  assert.equal((await call('/api/support',{method:'POST',data:{subject:'Import',body:'Mon import échoue toujours.'},cookie:player.cookie})).body.email,'joueuse@example.com');
  assert.equal(sent.at(-1).to,'support@example.com');
  await call('/api/events',{method:'POST',data:{events:[{kind:'click',name:'Importer mon inventaire'},{kind:'error',name:'TypeError',detail:'x is undefined'},{kind:'error',name:'Script error.',detail:':0 /mot-de-passe'},{kind:'bad',name:'ignored'}]},cookie:player.cookie});
  await call('/api/import',{method:'POST',data:{good:'nope'},cookie:player.cookie});
  api.store.record(null,'api','POST /api/pair',403,'Confirmez votre adresse e-mail (lien reçu à l’inscription, renvoyable depuis votre compte) pour utiliser l’essai gratuit.');

  let overview=(await call('/api/admin',{cookie:boss.cookie})).body;
  assert.equal(overview.users.length,2);
  assert.equal(overview.tickets.length,2);
  assert.ok(overview.usage.some(u=>u.name==='Importer mon inventaire'&&u.users===1));
  assert.ok(overview.errors.some(e=>e.kind==='error'&&e.user==='Joueuse'));
  assert.ok(overview.errors.some(e=>e.name==='POST /api/import'&&e.status===400),'failed imports show up as problems');
  assert.ok(!overview.errors.some(e=>e.name==='Script error.'),'detail-less third-party script errors are left out');
  assert.ok(!overview.errors.some(e=>e.name==='POST /api/pair'),'the expected confirm-your-e-mail refusal is left out');
  assert.ok(overview.activity.some(e=>e.name==='POST /api/import'&&e.user),'activity feed lists each event with its account');
  assert.ok(overview.activity.some(e=>e.name==='GET /api/admin'&&e.status===403&&e.ip==='203.0.113.7'),'refused attempts on the admin are recorded');
  assert.ok(overview.activity.filter(e=>!e.status||e.status<400).every(e=>e.ip==null),'normal activity never keeps the full IP');
  const ticket=overview.tickets.find(x=>x.subject==='Import');
  await call('/api/admin/tickets/'+ticket.id,{method:'POST',data:{body:'Essayez de rescanner.'},cookie:boss.cookie});
  assert.equal(sent.at(-1).to,'joueuse@example.com');
  let mine=(await call('/api/support',{cookie:player.cookie})).body.tickets;
  assert.deepEqual(mine[0].messages.map(m=>m.author),['user','admin']);
  assert.equal(mine[0].status,'answered');
  mine=(await call('/api/support/'+ticket.id,{method:'POST',data:{body:'Merci, ça marche.'},cookie:player.cookie})).body.tickets;
  assert.equal(mine[0].status,'open');
  assert.equal((await call('/api/support/'+ticket.id,{method:'POST',data:{body:'intrusion'},cookie:boss.cookie})).status,404,'only the author replies as user');

  const playerId=api.store.userByEmail('joueuse@example.com').id;
  await call('/api/admin/users/'+playerId,{method:'POST',data:{action:'extend',months:1},cookie:boss.cookie});
  assert.ok(Date.parse(api.store.billing(playerId).trial_ends)>Date.now()+40*864e5);
  await call('/api/admin/users/'+playerId,{method:'POST',data:{action:'disable'},cookie:boss.cookie});
  assert.equal((await call('/api/account',{cookie:player.cookie})).status,401,'suspension closes sessions');
  assert.equal((await call('/api/login',{method:'POST',data:{name:'Joueuse',password:'long-password-1'}})).status,403);
  await call('/api/admin/users/'+playerId,{method:'POST',data:{action:'enable'},cookie:boss.cookie});
  assert.equal((await call('/api/login',{method:'POST',data:{name:'Joueuse',password:'long-password-1'}})).status,200);
  assert.equal((await call('/api/admin/users/'+api.store.userByEmail('boss@example.com').id,{method:'POST',data:{action:'delete'},cookie:boss.cookie})).status,409);
  await call('/api/admin/users/'+playerId,{method:'POST',data:{action:'delete'},cookie:boss.cookie});
  overview=(await call('/api/admin',{cookie:boss.cookie})).body;
  assert.equal(overview.users.length,1);
  assert.equal(overview.tickets.length,2,'support history survives account deletion');
});

test('admin hardening: e-mail squat released, admin actions logged, header-safe tickets',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-admin-')),sent=[];
  const api=createApi({dbPath:join(folder,'t.sqlite'),mailer:async mail=>{sent.push(mail);},adminEmails:'boss@example.com',supportEmail:'support@example.com'});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const call=async(path,{method='GET',data,cookie}={})=>{const r=await api.handle(new Request('http://localhost'+path,{method,headers:{host:'localhost',origin:'http://localhost',...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data&&JSON.stringify(data)}));
    return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],body:await r.json()};};
  const squat=await call('/api/register',{method:'POST',data:{name:'Squat',password:'long-password-1',email:'boss@example.com',terms:true}});
  const boss=await call('/api/register',{method:'POST',data:{name:'Boss',password:'long-password-1',email:'BOSS@example.com',terms:true}});
  assert.equal(boss.status,200,'an unconfirmed squatter does not block the admin address');
  assert.equal(api.store.userByEmail('boss@example.com').name,'Boss');
  api.store.verifyEmail(api.store.userByEmail('boss@example.com').id);await unlock(call,boss.cookie);
  assert.equal((await call('/api/register',{method:'POST',data:{name:'Squat2',password:'long-password-1',email:'boss@example.com',terms:true}})).status,409,'a confirmed admin address stays taken');
  assert.equal((await call('/api/account',{cookie:squat.cookie})).body.user.admin,false);

  await call('/api/support',{method:'POST',data:{name:'A\r\nBcc: x@evil.test',email:'anon@example.com',subject:'Hi\r\nBcc: x@evil.test',body:'Bonjour, une question.'}});
  assert.ok(!/[\r\n]/.test(sent.at(-1).subject),'no line break reaches the Subject header');

  const squatId=api.store.db.prepare("SELECT id FROM users WHERE name='Squat'").get().id;
  await call('/api/admin/users/'+squatId,{method:'POST',data:{action:'disable'},cookie:boss.cookie});
  const {audit}=(await call('/api/admin',{cookie:boss.cookie})).body;
  assert.equal(audit[0].name,'user:disable');assert.equal(audit[0].user,'Boss');
});

test('activity: suspicious moves are flagged and CSV cells cannot run as formulas',async()=>{
  const { suspect, toCsv } = await import('../components/activity.mjs');
  assert.equal(suspect({kind:'api',name:'GET /api/admin',status:403}),'Tentative sur l’admin');
  assert.equal(suspect({kind:'api',name:'POST /api/login',status:401}),'Connexion ratée');
  assert.equal(suspect({kind:'page',name:'/.env'}),'Sonde (chemin piégé)');
  assert.equal(suspect({kind:'click',name:'Sauvegarder'}),null);
  assert.equal(toCsv([['=HYPERLINK("x")','a;b']]),'﻿"\'=HYPERLINK(""x"")";"a;b"');
});
