import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePrefs } from '../lib/customization.mjs';
test('farmPriority keeps a short list of unique keys and rejects anything else', () => {
  assert.deepEqual(validatePrefs({farmPriority:['TeachingsOfBallad','TeachingsOfBallad','Donjon de la bénédiction : Fête aux fleurs']}).farmPriority,['TeachingsOfBallad','Donjon de la bénédiction : Fête aux fleurs']);
  assert.deepEqual(validatePrefs({farmPriority:[]}).farmPriority,[]);
  assert.throws(()=>validatePrefs({farmPriority:'TeachingsOfBallad'}));
  assert.throws(()=>validatePrefs({farmPriority:['<script>']}));
  assert.throws(()=>validatePrefs({farmPriority:Array.from({length:41},(_,i)=>'k'+i)}));
});

test('firstStepsHidden only accepts a boolean', () => {
  assert.equal(validatePrefs({firstStepsHidden:true}).firstStepsHidden,true);
  assert.throws(()=>validatePrefs({firstStepsHidden:'oui'}));
});
