import test from 'node:test';
import assert from 'node:assert/strict';
import {videoEffects,defaultVideoEffect,validVideoEffect,videoEffectValue,sliceVideoEffect,videoEffectExpression,videoEffectFilter} from '../public/video-effects.js';
import {validAdjustment,adjustmentDefaults} from '../public/adjustments.js';

test('Efectos validan claves, intensidad y exclusión de censura y color',()=>{
  for(const type of Object.keys(videoEffects)) {
    const f=defaultVideoEffect(type);assert.ok(validVideoEffect(f,1000));assert.ok(videoEffectFilter(f,320,180));
    assert.ok(validAdjustment({...adjustmentDefaults(),id:'fx',trackId:'v',startMs:0,endMs:1000,videoEffect:f}));
  }
  const f={...defaultVideoEffect(),keys:[{timeMs:0,value:0,easing:'easeIn'},{timeMs:1000,value:100}]};
  assert.equal(videoEffectValue(f,500),.25);assert.equal(validVideoEffect(f,999),false);
  assert.equal(validVideoEffect({...f,keys:[...f.keys,f.keys[1]]},1000),false);
  assert.equal(validAdjustment({...adjustmentDefaults(),id:'fx',trackId:'v',startMs:0,endMs:1000,brightness:5,videoEffect:f}),false);
});
test('Recortar conserva la curva y la fase de los pulsos',()=>{
  const f={...defaultVideoEffect('huePulse'),frequency:1.5,keys:[{timeMs:0,value:0,easing:'easeIn'},{timeMs:1000,value:100}]};
  const sliced=sliceVideoEffect(f,200,800);assert.ok(validVideoEffect(sliced,600));
  for(const t of [0,100,300,599])assert.ok(Math.abs(videoEffectValue(f,t+200)-videoEffectValue(sliced,t))<.012);
  assert.equal(sliced.phaseMs,200);assert.match(videoEffectExpression(sliced,2),/sin\(2\*PI\*1.5/);
});
