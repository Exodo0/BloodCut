import test from 'node:test';
import assert from 'node:assert/strict';
import {layerEffectsAt,validLayerEffects,validLayerEffectKeys,sliceLayerEffectKeys,effectExpression,effectPasses} from '../public/layer-effects.js';
test('Efectos de capa interpolan, validan y conservan la animación al cortar',()=>{
  const c={layerEffects:{blur:0,sharpen:0},layerEffectKeys:[
    {timeMs:0,blur:0,sharpen:20,easing:'easeInOut'},{timeMs:1000,blur:100,sharpen:80}]};
  assert.ok(validLayerEffects(c.layerEffects));assert.equal(validLayerEffects({blur:-1,sharpen:0}),false);
  assert.ok(validLayerEffectKeys(c.layerEffectKeys,1000));assert.equal(validLayerEffectKeys(c.layerEffectKeys,900),false);
  assert.deepEqual(layerEffectsAt(c,500),{blur:50,sharpen:50,vignette:0,grain:0});
  const right={...c,layerEffectKeys:sliceLayerEffectKeys(c,250,1000)};
  assert.ok(Math.abs(layerEffectsAt(right,250).blur-layerEffectsAt(c,500).blur)<1);
  assert.ok(validLayerEffectKeys(right.layerEffectKeys,750));
  assert.deepEqual(effectPasses(c),['blur','sharpen']);assert.match(effectExpression(c,'blur'),/T/);
});
test('Viñeta y grano conservan claves antiguas y se interpolan al recortar',()=>{
  const c={layerEffectKeys:[{timeMs:0,blur:0,sharpen:0,vignette:20,grain:10},{timeMs:1000,blur:0,sharpen:0,vignette:100,grain:90}]};
  assert.ok(validLayerEffectKeys(c.layerEffectKeys,1000));
  assert.deepEqual(layerEffectsAt(c,500),{blur:0,sharpen:0,vignette:60,grain:50});
  assert.deepEqual(effectPasses(c),['vignette','grain']);
  assert.equal(sliceLayerEffectKeys(c,500,1000)[0].grain,50);
  assert.equal(validLayerEffectKeys([{timeMs:0,blur:0,sharpen:0,grain:101}]),false);
});
