import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultHsl,validHsl,hasHsl,adjustHsl,applyHslPixels,hslCube,HSL_LUT_SIZE} from '../public/hsl.js';
test('HSL selectivo ajusta una gama y mantiene neutrales y alfa',()=>{
  const h=defaultHsl();assert.equal(hasHsl(h),false);assert.equal(validHsl(h),true);
  h.red.hue=120;assert.equal(hasHsl(h),true);
  const red=adjustHsl(1,0,0,h);assert.ok(red[1]>.99&&red[0]<.01);
  assert.deepEqual(adjustHsl(0,1,0,h),[0,1,0]);assert.deepEqual(adjustHsl(.5,.5,.5,h),[.5,.5,.5]);
  const pixels=new Uint8ClampedArray([255,0,0,120,0,255,0,255,50,50,50,0]);
  applyHslPixels(pixels,h);assert.ok(pixels[1]>250&&pixels[0]<5);assert.equal(pixels[3],120);
  assert.deepEqual([...pixels.slice(4)],[0,255,0,255,50,50,50,0]);
  assert.equal(validHsl({...h,red:{hue:181,saturation:0,luminance:0}}),false);
  const lines=hslCube(h).trim().split('\n');assert.equal(lines.length,4+HSL_LUT_SIZE**3);
});
