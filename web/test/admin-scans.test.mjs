import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.mjs';
import { reviewScan } from '../lib/scan.mjs';

test('admin overview counts Kamera scans and manual imports apart',t=>{
  const folder=mkdtempSync(join(tmpdir(),'gt-admin-scans-')),api=createApi({dbPath:join(folder,'t.sqlite')});
  t.after(()=>{api.close();rmSync(folder,{recursive:true,force:true});});
  const db=api.store.db,id='u1';db.prepare("INSERT INTO users(id,name) VALUES(?,'Scan')").run(id);
  const add=(scanId,device)=>db.prepare("INSERT INTO scans(user_id,scan_id,received,device,report,counts,applied) VALUES(?,?,?,?,'{}','{}','{}')").run(id,scanId,new Date().toISOString(),device);
  add('k1','Windows');add('k2','Windows');add('m1','Import manuel');
  const u=api.store.adminOverview().users.find(u=>u.id===id);
  assert.equal(u.scans,2);assert.equal(u.imports,1);assert.ok(u.last_scan&&u.last_import);
});

test('a scan is judged on what the player asked for',()=>{
  const report=(status,selected,extra={})=>({status,selected,errors:[],...extra});
  assert.equal(reviewScan(report('finished_unverified',{weapons:true}),{characters:0,weapons:12},{characters:'empty_scan',weapons:'replaced'}).level,'ok');
  const empty=reviewScan(report('finished_with_errors',{characters:true,weapons:true}),{characters:0,weapons:12},{characters:'empty_scan',weapons:'merged'});
  assert.equal(empty.level,'bad');assert.deepEqual(empty.issues,['rien de lu : personnages']);
  const materials=reviewScan(report('finished_unverified',{developmentItems:true}),{materials:0},{materials:'empty_scan'});
  assert.equal(materials.level,'bad');
  const stopped=reviewScan(report('interrupted',{characters:true},{events:[{message:'Personnage lu : Amber'}]}),{characters:0},{characters:'empty_scan'});
  assert.equal(stopped.level,'info');assert.equal(stopped.lastStep,'Personnage lu : Amber');
  assert.equal(reviewScan(report('failed',{weapons:true}),{weapons:3},{weapons:'merged'}).level,'bad');
  assert.equal(reviewScan({},{weapons:0},{}).level,'bad'); // manual import, no selection
});
test('scan errors are grouped by message',()=>{
  const {errors,issues,level}=reviewScan({status:'finished_with_errors',selected:{artifacts:true},errorCount:900,errors:['Unable to validate information for artifact ID#1','Invalid artifact level\nArtifact 1','OCR artifact #1 : pièce ignorée','OCR artifact #22 : pièce ignorée']},{artifacts:4},{artifacts:'merged'});
  assert.equal(level,'info');assert.deepEqual(issues,['900 erreur(s) de lecture']);
  assert.deepEqual(errors,[{text:'OCR artifact #… : pièce ignorée',count:2},{text:'Invalid artifact level',count:1}]);
});
