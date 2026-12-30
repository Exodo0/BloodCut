import test from 'node:test';
import assert from 'node:assert/strict';
import {transitionFactor,transitionMotion,transitionExpression,transitionAlphaFilter,shapePreview} from '../public/transitions.js';
import {fadeLevel} from '../public/editing.js';
import {previewWipe,wipeFilter} from '../public/masks.js';
import {planTransitionBatch} from '../public/transition-batch.js';

test('La interpolación de transición controla movimiento, opacidad y máscaras',()=>{
  const s={fadeInMs:1000,transitionType:'dissolve',transitionEasing:'easeIn',startMs:0,inMs:0,outMs:2000};
  assert.equal(transitionFactor(s,500),.25);assert.equal(fadeLevel(s,500),.25);
  assert.equal(transitionMotion({...s,transitionType:'slideLeft'},500).x,-.75);
  assert.equal(fadeLevel({...s,transitionType:'slideLeft'},500),1);
  assert.equal(transitionMotion({...s,transitionType:'dipWhite'},500).dip.opacity,.5);
  assert.match(transitionExpression(s,'T'),/clip/);assert.match(transitionAlphaFilter(s),/geq/);
  assert.notEqual(shapePreview({...s,transitionType:'iris'},500),shapePreview({...s,transitionType:'iris',transitionEasing:'linear'},500));
  assert.notEqual(previewWipe({...s,transitionType:'wipeLeft'},500),previewWipe({...s,transitionType:'wipeLeft',transitionEasing:'linear'},500));
  assert.match(wipeFilter({...s,transitionType:'wipeLeft'}),/clip/);
});
test('Transiciones en lote conservan interpolación y rechazan valores inválidos',()=>{
  const p={tracks:[{id:'v',kind:'video'}],clips:['a','b'].map((id,i)=>({id,trackId:'v',mediaId:'m',startMs:i*1000,inMs:0,outMs:1000}))};
  const opts={trackId:'v',clipIds:['b'],durationMs:300,transitionEasing:'easeOut'};
  const plan=planTransitionBatch(p,opts);assert.ok(!plan.error,plan.error);
  assert.equal(plan.clips.find(c=>c.id==='b').transitionEasing,'easeOut');
  assert.ok(planTransitionBatch(p,{...opts,transitionEasing:'invalid'}).error);
});
