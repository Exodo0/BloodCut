import test from 'node:test';
import assert from 'node:assert/strict';
import {rampPresets,presetRamp,rampPosition,rampCoordinate,moveRampPoint,insertRampPoint,rampDuration,rampPath,setRampEasing} from '../public/speed-ramp.js';
import {validCurve,rateAtSource} from '../public/retiming.js';

test('Preajustes e intensidad producen curvas válidas y duraciones coherentes',()=>{
  const clip={inMs:1000,outMs:5000,speedPct:100};
  for(const p of rampPresets)for(const strength of [0,1,50,100]){
    const points=presetRamp(p.id,strength);assert.equal(validCurve(points),true);
    assert.ok(rampDuration(clip,points)>0);
    if(!strength)assert.equal(rampDuration(clip,points),4000);
    assert.ok(!/NaN|Infinity/.test(rampPath(points)));
  }
  assert.ok(rampDuration(clip,presetRamp('slow'))>4000);
  assert.ok(rampDuration(clip,presetRamp('fast'))<4000);
  assert.equal(presetRamp('missing'),null);assert.equal(presetRamp('slow',101),null);
});

test('Suavizado por tramo y al insertar puntos conserva la rampa',()=>{
  const points=setRampEasing([{at:0,rate:50},{at:1000,rate:250}],0,'smooth',true);
  const inserted=insertRampPoint(points,250,Math.round(rateAtSource({inMs:0,outMs:1000,speedCurve:points},250)*100));
  assert.equal(inserted.points[0].easeTo,.25);assert.equal(inserted.points[1].easeFrom,.25);
  assert.ok(validCurve(inserted.points));
  assert.equal(moveRampPoint(inserted.points,1,{at:300,rate:100})[1].easing,'smooth');
  assert.equal(setRampEasing(points,0,'linear')[0].easing,undefined);
});

test('La gráfica logarítmica permite editar sin cruzar puntos ni alterar extremos',()=>{
  for(const rate of [25,50,100,200,400])for(const at of [0,123,500,1000]){
    const p=rampPosition(at,rate);assert.deepEqual(rampCoordinate(p.x,p.y),{at,rate});
  }
  const original=[{at:0,rate:50},{at:500,rate:200},{at:1000,rate:100}];
  const moved=moveRampPoint(original,1,{at:1100,rate:500});
  assert.deepEqual(moved[1],{at:999,rate:400});assert.equal(original[1].at,500);
  assert.deepEqual(moveRampPoint(original,0,{at:300,rate:1})[0],{at:0,rate:25});
  const inserted=insertRampPoint(original,250,Math.round(rateAtSource({inMs:0,outMs:1000,speedCurve:original},250)*100));
  assert.equal(inserted.index,1);assert.deepEqual(inserted.points[1],{at:250,rate:125});
  assert.equal(insertRampPoint(original,500,100),null);assert.equal(insertRampPoint(null,50,100),null);
  assert.equal(validCurve(moved),true);
});
