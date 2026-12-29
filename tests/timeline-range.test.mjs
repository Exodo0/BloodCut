import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineExtent,validWorkRange,fitWorkRange} from '../public/timeline-range.js';

test('El rango se valida contra el montaje y se ajusta al acortarlo',()=>{
  const p={clips:[{startMs:100,inMs:0,outMs:1000,speedPct:200}],titles:[{endMs:900}],captions:[{endMs:700}],adjustments:[{endMs:800}]};
  assert.equal(timelineExtent(p),900);assert.equal(validWorkRange({startMs:100,endMs:900},900),true);
  assert.equal(validWorkRange({startMs:900,endMs:900},900),false);
  assert.equal(validWorkRange({startMs:0,endMs:901},900),false);
  assert.deepEqual(fitWorkRange({startMs:100,endMs:900},500),{startMs:100,endMs:500});
  assert.equal(fitWorkRange({startMs:100,endMs:900},100),null);
});
test('La extensión admite proyectos con más de cien mil clips',()=>{
  const clips=Array.from({length:150000},(_,i)=>({startMs:i*1000,inMs:0,outMs:500}));
  assert.equal(timelineExtent({clips}),149999500);
});
