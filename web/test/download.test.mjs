import test from 'node:test';
import assert from 'node:assert/strict';
import { packageName } from '../lib/api.mjs';

// First local header of a ZIP whose first entry is `name`.
const zipHead=name=>{const n=Buffer.from(name),h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(n.length,26);return Buffer.concat([h,n]);};

test('the download is named after the package folder inside the ZIP', () => {
  assert.equal(packageName(zipHead('GenshinTracker-KameraFR-1.0.0/')),'GenshinTracker-KameraFR-1.0.0.zip');
  assert.equal(packageName(zipHead('GenshinTracker-KameraFR-1.2.10/InventoryKamera.FR.exe')),'GenshinTracker-KameraFR-1.2.10.zip');
});

test('an unknown package keeps a neutral name instead of a wrong version', () => {
  assert.equal(packageName(zipHead('autre-dossier/')),'GenshinTracker-KameraFR.zip');
  assert.equal(packageName(Buffer.from('PK\x03\x04fixture-download')),'GenshinTracker-KameraFR.zip');
  assert.equal(packageName(Buffer.alloc(0)),'GenshinTracker-KameraFR.zip');
});
