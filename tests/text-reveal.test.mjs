import test from 'node:test';
import assert from 'node:assert/strict';
import {revealParts,revealUnits,revealCount,validTextReveal,revealTimingRange} from '../public/text-reveal.js';

test('Revelado respeta grafemas y palabras Unicode',()=>{
  assert.equal(revealUnits('A👩‍💻é','character'),3);
  assert.equal(revealUnits('Hola  mundo\nfrío','word'),3);
  assert.equal(revealParts('Hola mundo','word').at(-1).wordIndex,1);
  const r={unit:'character',enterMs:1000,exitMs:500,easing:'linear'};
  assert.ok(validTextReveal(r,'Hola'));assert.equal(validTextReveal(r,'Hola {x}'),false);
  assert.equal(validTextReveal(r,'a'.repeat(201)),false);
  const t={text:'Hola',startMs:1000,endMs:3000,reveal:r};
  assert.equal(revealCount(t,1000),0);assert.equal(revealCount(t,1500),2);
  assert.equal(revealCount(t,2200),4);assert.equal(revealCount(t,2750),2);
  const range=revealTimingRange(t,1500,2500);
  assert.deepEqual(range,{startMs:1000,endMs:3000});
  assert.equal(revealCount({...t,startMs:1500,endMs:2500,revealRange:range},1500),2);
  assert.deepEqual(revealTimingRange({...t,startMs:1500,endMs:2500,revealRange:range},2000,3000),{startMs:1500,endMs:3500});
});
