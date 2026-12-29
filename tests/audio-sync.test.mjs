import test from 'node:test';
import assert from 'node:assert/strict';
import {correlateAudio} from '../audio-sync.mjs';

function noise(n) {
  let x=123456789;return Float32Array.from({length:n},()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/2147483648-1;});
}
test('Correlación de audio encuentra desfases positivos y negativos',()=>{
  const a=noise(10000),b=a.slice(2400,8400);
  const forward=correlateAudio(a,b),back=correlateAudio(b,a);
  assert.equal(forward.offsetMs,1200);assert.equal(back.offsetMs,-1200);
  assert.ok(forward.confidence>.99&&back.confidence>.99);
});
test('Correlación de audio rechaza silencio y señales periódicas ambiguas',()=>{
  assert.throws(()=>correlateAudio(new Float32Array(4000),new Float32Array(4000)),/fiable/);
  const tone=Float32Array.from({length:8000},(_,i)=>Math.sin(2*Math.PI*200*i/2000));
  assert.throws(()=>correlateAudio(tone,tone),/ambiguas/);
  assert.throws(()=>correlateAudio(tone.slice(0,100),tone));
});
