import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCurves,validColorCurves,curveSegments,curveValue,curveLuts} from '../public/color-curves.js';
test('Curvas RGB monótonas y tablas por canal',()=>{
  const c=defaultCurves();assert.equal(validColorCurves(c),true);
  assert.equal(curveValue(curveSegments(c.master),123),123);
  c.master=[{x:0,y:0},{x:80,y:35},{x:180,y:210},{x:255,y:255}];
  c.r=[{x:0,y:0},{x:255,y:128}];assert.equal(validColorCurves(c),true);
  const l=curveLuts(c);assert.equal(l.r[255],128);assert.equal(l.g[255],255);
  for(let i=1;i<256;i++)assert.ok(l.g[i]>=l.g[i-1]);
  c.b=[{x:0,y:0},{x:100,y:150},{x:90,y:180},{x:255,y:255}];assert.equal(validColorCurves(c),false);
});
