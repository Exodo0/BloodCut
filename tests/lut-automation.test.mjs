import test from 'node:test';
import assert from 'node:assert/strict';
import {validLutKeys,lutStrengthAt,sliceLutKeys,lutStrengthExpression} from '../public/lut-automation.js';

test('Intensidad LUT interpola y valida claves',()=>{
  const keys=[{timeMs:0,strength:0,easing:'easeIn'},{timeMs:1000,strength:100}];
  assert.ok(validLutKeys(keys,1000));assert.equal(lutStrengthAt({lutStrengthKeys:keys},500),25);
  assert.equal(lutStrengthAt({lutStrength:42},0),42);
  assert.equal(validLutKeys(keys,999),false);assert.equal(validLutKeys([...keys].reverse()),false);
  assert.equal(validLutKeys([{timeMs:0,strength:101}]),false);
  assert.match(lutStrengthExpression(keys),/T/);
});
test('Recortar intensidad LUT conserva la curva temporal',()=>{
  const c={lutStrengthKeys:[{timeMs:0,strength:0,easing:'easeIn'},{timeMs:1000,strength:100}]};
  const part={lutStrengthKeys:sliceLutKeys(c,250,750)};
  assert.ok(validLutKeys(part.lutStrengthKeys,500));
  for(const t of [0,125,250,375,500])assert.ok(Math.abs(lutStrengthAt(c,t+250)-lutStrengthAt(part,t))<=1);
});
