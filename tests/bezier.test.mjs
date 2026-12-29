import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultBezier,bezierAt,bezierPath,validBezier,validMaskKeys,splitBezier,rasterizeBezier,sliceMaskKeys} from '../public/bezier.js';
test('Bézier interpola geometría y suavizado, divide segmentos y conserva claves',()=>{
  const a=defaultBezier(),b=a.map(p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,k.toLowerCase().includes('x')?v+50:v])));
  const s={maskBezier:a,maskKeyframes:[{timeMs:0,points:a,feather:0,easing:'easeInOut'},{timeMs:1000,points:b,feather:40}]};
  assert.equal(validBezier(a),true);assert.equal(validMaskKeys(s.maskKeyframes,a,1000),true);
  const mid=bezierAt(s,500);assert.equal(mid.points[0].x,175);assert.equal(mid.feather,20);
  assert.ok(bezierPath(a).includes(' C '));assert.equal(splitBezier(a,0).length,5);
  const sliced=sliceMaskKeys(s,250,750);assert.equal(sliced[0].timeMs,0);assert.equal(sliced.at(-1).timeMs,500);
  const actual=bezierAt({...s,maskKeyframes:sliced},250);assert.ok(Math.abs(actual.points[0].x-mid.points[0].x)<=1);
  const mask=rasterizeBezier(a,20,100,100);assert.equal(mask[0],0);assert.equal(mask[5050],255);
  assert.ok(mask.some(v=>v>0&&v<255));
});
