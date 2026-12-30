import test from 'node:test';
import assert from 'node:assert/strict';
import {loopTypes,defaultLoopMotion,validLoopMotion,shiftLoopMotion,loopAt,loopExpression} from '../public/loop-motion.js';
import {copyAttributes,pasteAttributes,validClipboard} from '../public/clip-attributes.js';

test('Los ciclos validan parámetros y conservan la fase al recortar',()=>{
  for(const type of loopTypes) {
    const m={...defaultLoopMotion(type),periodMs:1000,phaseMs:120};
    assert.ok(validLoopMotion(m));const shifted=shiftLoopMotion(m,350);
    for(const k of ['x','y','scale','rotation'])assert.ok(Math.abs(loopAt(m,600)[k]-loopAt(shifted,250)[k])<1e-9);
    assert.equal(shiftLoopMotion(m,-200).phaseMs,920);
    assert.ok(['x','y','scale','rotation'].some(k=>loopExpression(m,k)!==(k==='scale'?'1':'0')));
  }
  assert.equal(validLoopMotion({...defaultLoopMotion(),periodMs:0}),false);
  assert.equal(validLoopMotion({...defaultLoopMotion(),phaseMs:1200}),false);
  const motion={...defaultLoopMotion('float'),phaseMs:10},clip={inMs:0,outMs:1000,loopMotion:motion};
  const copied=copyAttributes(clip,['video']);assert.ok(validClipboard(copied));
  assert.equal(pasteAttributes(clip,['video'],copied,['motion']).loopMotion.phaseMs,0);
});
