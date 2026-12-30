import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { createCaptures, chunkSize } from '../lib/captures.mjs';

const id='a'.repeat(32),zip=Buffer.concat([Buffer.from('PK\x03\x04','latin1'),Buffer.alloc(chunkSize+1000,7)]);
function setup(t) {
  const folder=mkdtempSync(join(tmpdir(),'gt-captures-')),api=createApi({dbPath:join(folder,'t.sqlite'),adminEmails:'boss@example.com'});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const player=(name,email)=>{const {id}=api.store.register(name,'long-enough-password',email);api.store.verifyEmail(id);return {id,token:api.store.connect({id,name},'PC').token,cookie:'gt_session='+api.store.session({id,name})};};
  const call=(method,path,{token,cookie,body,range}={})=>api.handle(new Request('http://localhost'+path,{method,body,headers:{Host:'localhost',...(token&&{Authorization:'Bearer '+token}),...(cookie&&{Cookie:cookie,Origin:'http://localhost'}),...(range&&{Range:range}),...(typeof body==='string'&&{'Content-Type':'application/json'})}}));
  return {api,player,call,files:()=>readdirSync(join(folder,'captures')),folder};
}
const start=(size=zip.length,extra={})=>JSON.stringify({id,size,kamera:'1.0.4',resolution:'1280x720',language:'FR',errors:942,...extra});

test('captures arrive in pieces, resume where they stopped, and only an admin can fetch them',async t=>{
  const {api,player,call,files,folder}=setup(t),a=player('Alpha','a@example.com'),b=player('Beta','b@example.com'),boss=player('Boss','boss@example.com');
  assert.equal((await call('GET','/api/admin/captures/'+id,{cookie:boss.cookie})).status,403,'admin without the second factor');
  api.store.unlockAdmin(boss.cookie.slice(11),Date.now()+6e4);
  assert.equal((await call('POST','/api/captures',{body:start()})).status,401);
  assert.deepEqual(await (await call('POST','/api/captures',{token:a.token,body:start()})).json(),{received:0,chunk:chunkSize,done:false});
  const piece=(offset,data,who=a)=>call('POST',`/api/captures/${id}?offset=${offset}`,{token:who.token,body:data});
  assert.equal((await piece(0,Buffer.from('not a zip'))).status,400);
  assert.equal((await piece(0,zip.subarray(0,chunkSize),b)).status,404,'someone else’s upload');
  assert.equal((await piece(0,zip.subarray(0,chunkSize+1))).status,413);
  assert.deepEqual(await (await piece(0,zip.subarray(0,chunkSize))).json(),{received:chunkSize,done:false});
  assert.deepEqual(await (await piece(0,zip.subarray(0,chunkSize))).json(),{received:chunkSize,done:false},'a repeated piece writes nothing');
  assert.equal((await (await call('POST','/api/captures',{token:a.token,body:start()})).json()).received,chunkSize,'resume');
  assert.equal((await call('GET','/api/admin/captures/'+id,{cookie:boss.cookie})).status,404,'not complete yet');
  assert.equal((await (await piece(chunkSize,zip.subarray(chunkSize))).json()).done,true);
  assert.deepEqual(readFileSync(join(folder,'captures',id+'.zip')),zip);
  assert.equal((await call('GET','/api/admin/captures/'+id,{cookie:a.cookie})).status,403);
  const whole=await call('GET','/api/admin/captures/'+id,{cookie:boss.cookie});
  assert.equal(whole.status,200);assert.match(whole.headers.get('content-disposition'),/captures-Alpha-/);assert.deepEqual(Buffer.from(await whole.arrayBuffer()),zip);
  const part=await call('GET','/api/admin/captures/'+id,{cookie:boss.cookie,range:'bytes=8388608-'});
  assert.equal(part.status,206);assert.equal((await part.arrayBuffer()).byteLength,zip.length-8388608);
  const [listed]=(await (await call('GET','/api/admin',{cookie:boss.cookie})).json()).captures;
  assert.deepEqual([listed.user,listed.errors,listed.resolution,listed.kamera],['Alpha',942,'1280x720','1.0.4']);
  assert.equal((await call('DELETE','/api/admin/captures/'+id,{cookie:boss.cookie})).status,200);assert.deepEqual(files(),[]);
});

test('a large ZIP joined to the help form: signed-in browser, own finished upload only',async t=>{
  const {api,player,call}=setup(t),a=player('Alpha','a@example.com'),b=player('Beta','b@example.com'),boss=player('Boss','boss@example.com');
  const ask=who=>call('POST','/api/support',{cookie:who.cookie,body:JSON.stringify({subject:'Bug dans Kamera',body:'Images du scan jointes.',capture:id})});
  const noOrigin=await api.handle(new Request('http://localhost/api/captures',{method:'POST',body:start(),headers:{Host:'localhost',Cookie:a.cookie,'Content-Type':'application/json'}}));
  assert.equal(noOrigin.status,401,'a cookie needs the site’s origin');
  assert.equal((await call('POST','/api/captures',{cookie:a.cookie,body:start()})).status,200);
  assert.equal((await ask(a)).status,400,'not complete yet');
  for(const offset of [0,chunkSize])assert.equal((await call('POST',`/api/captures/${id}?offset=${offset}`,{cookie:a.cookie,body:zip.subarray(offset,offset+chunkSize)})).status,200);
  assert.equal((await ask(b)).status,404,'someone else’s upload');
  assert.equal((await ask(a)).status,200);
  api.store.unlockAdmin(boss.cookie.slice(11),Date.now()+6e4);
  const overview=await (await call('GET','/api/admin',{cookie:boss.cookie})).json();
  assert.equal(overview.tickets.length,1,'refused requests leave no ticket');assert.equal(overview.captures[0].ticket_id,overview.tickets[0].id);
});

test('captures are limited, expire, and go with the account',async t=>{
  const {api,player,call,files,folder}=setup(t),a=player('Alpha','a@example.com');
  assert.equal((await call('POST','/api/captures',{token:a.token,body:start(5*1024**3+1)})).status,413);
  await api.captures.start(a.id,JSON.parse(start()));await api.captures.append(a.id,id,0,[zip.subarray(0,100)]);
  assert.equal(files().length,1);
  writeFileSync(join(folder,'captures','notes.txt'),'kept');api.captures.purge();assert.equal(files().length,2);
  api.captures.purge(Date.now()+8*864e5);assert.deepEqual(files(),['notes.txt'],'an abandoned upload expires after a week');
  for(const c of 'bcd')await api.captures.start(a.id,{id:c.repeat(32),size:10});
  await assert.rejects(api.captures.start(a.id,{id:'e'.repeat(32),size:10}),/cette semaine/);
  const small=createCaptures({db:api.store.db,folder:join(folder,'captures'),total:35}),b=player('Beta','b@example.com');
  await assert.rejects(small.start(b.id,{id:'f'.repeat(32),size:10}),/plein/);
  await api.captures.append(a.id,'b'.repeat(32),0,[zip.subarray(0,10)]);
  assert.equal((await call('POST','/api/account/delete',{cookie:a.cookie,body:JSON.stringify({password:'long-enough-password'})})).status,200);
  assert.equal(existsSync(join(folder,'captures','b'.repeat(32)+'.zip')),false);assert.equal(api.captures.list().length,0);
});
