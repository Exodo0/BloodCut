import test from 'node:test';
import assert from 'node:assert/strict';
import {opacityAt,sliceOpacity,validOpacityKeys} from '../public/opacity.js';

test('La opacidad conserva las curvas al cortar y valida las claves',()=>{
  const c={opacityPct:80,opacityKeyframes:[{timeMs:0,opacityPct:0,easing:'easeInOut'},{timeMs:1000,opacityPct:100}]};
  assert.equal(opacityAt({opacityPct:42},0),42);
  assert.equal(validOpacityKeys(c.opacityKeyframes,1000),true);
  assert.equal(validOpacityKeys([...c.opacityKeyframes].reverse(),1000),false);
  assert.equal(validOpacityKeys([{timeMs:0,opacityPct:101}],1000),false);
  const sliced={opacityKeyframes:sliceOpacity(c,230,780)};
  assert.equal(validOpacityKeys(sliced.opacityKeyframes,550),true);
  for(const t of [0,50,220,400,550])assert.ok(Math.abs(opacityAt(sliced,t)-opacityAt(c,t+230))<1e-8);
});
