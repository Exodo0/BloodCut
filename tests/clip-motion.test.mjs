import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultClipMotion,validClipMotion,clipMotionAt,clipMotionExpressions,sliceClipMotion,resetClipMotionWindow} from '../public/clip-motion.js';

test('Entrada y salida se combinan con curvas independientes',()=>{
  const m={enter:{type:'left',durationMs:400,easing:'linear'},exit:{type:'fade',durationMs:200,easing:'easeIn'}};
  assert.equal(validClipMotion(m,1000),true);
  assert.deepEqual(clipMotionAt(m,0,1000),{x:-.25,y:0,scale:1,opacity:1});
  assert.equal(clipMotionAt(m,200,1000).x,-.125);
  assert.equal(clipMotionAt(m,900,1000).opacity,.25);
  assert.equal(clipMotionAt(m,1000,1000).opacity,0);
  assert.match(clipMotionExpressions(m,1000,2).x,/clip/);
  assert.match(clipMotionExpressions(m,1000,0,'T').opacity,/T/);
  assert.equal(validClipMotion({...m,enter:{...m.enter,type:'unknown'}},1000),false);
  assert.equal(validClipMotion({...m,window:{offsetMs:800,totalMs:1000}},500),false);
});

test('Dividir conserva la fase de movimiento y permite reiniciar su ventana',()=>{
  const m={enter:{type:'zoomIn',durationMs:700,easing:'easeOut'},exit:{type:'down',durationMs:500,easing:'linear'}};
  const right=sliceClipMotion(m,1000,350,650);
  assert.equal(validClipMotion(right,650),true);
  for(const t of [0,100,400,649])assert.deepEqual(clipMotionAt(right,t,650),clipMotionAt(m,t+350,1000));
  assert.deepEqual(resetClipMotionWindow(right),m);
  assert.equal(validClipMotion(defaultClipMotion(),10),true);
});
