import test from 'node:test';
import assert from 'node:assert/strict';
import {clipDefaults,fadeLevel,validSettings} from '../public/editing.js';

test('La vista previa conserva potencia en el punto medio del cruce',()=>{
  const base={inMs:0,outMs:1000,fadeInMs:500,fadeOutMs:0,audioFadeInCurve:'equalPower'};
  const tail={inMs:0,outMs:1000,fadeInMs:0,fadeOutMs:500,audioFadeOutCurve:'equalPower'};
  const a=fadeLevel(base,250,true),b=fadeLevel(tail,750,true);
  assert.ok(Math.abs(a*a+b*b-1)<1e-10);
  assert.equal(fadeLevel({...base,audioFadeInCurve:'linear'},250,true),0.5);
  assert.equal(fadeLevel(base,250),0.5);
  assert.ok(validSettings(clipDefaults(base),1000));
  assert.equal(validSettings(clipDefaults({...base,audioFadeInCurve:'invalid'}),1000),false);
});
