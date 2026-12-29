import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceToTime,timeToSource,rateAtSource,sliceCurve,validCurve} from '../public/retiming.js';
import {duration,clipDefaults,validSettings} from '../public/editing.js';
test('Curvas de velocidad integran, invierten y conservan el tramo al dividir',()=>{
  const clip={inMs:1000,outMs:5000,speedCurve:[{at:0,rate:50},{at:400,rate:200},{at:1000,rate:100}]};
  assert.equal(validCurve(clip.speedCurve),true);
  assert.equal(validCurve([{at:0,rate:0},{at:1000,rate:100}]),false);
  assert.equal(validSettings(clipDefaults(clip),duration(clip)),true);
  for(const x of [-500,0,100,1600,2700,4000,4500])assert.ok(Math.abs(timeToSource(clip,sourceToTime(clip,x))-x)<1e-7);
  assert.equal(rateAtSource(clip,1600),2);
  const cut=2100,left={...clip,outMs:clip.inMs+cut,speedCurve:sliceCurve(clip,0,cut)};
  const right={...clip,inMs:clip.inMs+cut,speedCurve:sliceCurve(clip,cut,4000)};
  assert.ok(Math.abs(sourceToTime(left,cut)+sourceToTime(right,4000-cut)-sourceToTime(clip,4000))<2);
});
