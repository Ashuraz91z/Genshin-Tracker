import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';

test('admin overview counts Kamera scans and manual imports apart',t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-admin-scans-')),api=createApi({dbPath:join(folder,'t.sqlite')});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const db=api.store.db,id='u1';db.prepare("INSERT INTO users(id,name) VALUES(?,'Scan')").run(id);
  const add=(scanId,device)=>db.prepare("INSERT INTO scans(user_id,scan_id,received,device,report,counts,applied) VALUES(?,?,?,?,'{}','{}','{}')").run(id,scanId,new Date().toISOString(),device);
  add('k1','Windows');add('k2','Windows');add('m1','Import manuel');
  const u=api.store.adminOverview().users.find(u=>u.id===id);
  assert.equal(u.scans,2);assert.equal(u.imports,1);assert.ok(u.last_scan&&u.last_import);
});
