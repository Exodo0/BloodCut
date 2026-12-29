import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultHsl} from '../public/hsl.js';
import {hslAt,validHslKeys,sliceHslKeys,hslHald,HSL_HALD_SIDE} from '../public/hsl-automation.js';
import {clipDefaults,validSettings} from '../public/editing.js';
import {copyAttributes,pasteAttributes} from '../public/clip-attributes.js';

test('HSL animado interpola gamas y conserva claves al cortar y copiar',()=>{
  const a=defaultHsl(),b=defaultHsl();b.red.hue=120;b.blue.saturation=-80;
  const keys=[{timeMs:0,hsl:a,easing:'easeIn'},{timeMs:1000,hsl:b}];
  assert.equal(validHslKeys(keys,1000),true);assert.equal(validHslKeys(keys,999),false);
  assert.equal(validHslKeys([{timeMs:0,hsl:{red:b.red}}],1000),false);
  const c=clipDefaults({hslKeys:keys});assert.equal(validSettings(c,1000),true);
  assert.equal(hslAt(c,500).red.hue,30);assert.equal(hslAt(c,500).blue.saturation,-20);
  const right=sliceHslKeys(c,500,1000);assert.equal(hslAt({hslKeys:right},0).red.hue,30);
  assert.equal(hslAt({hslKeys:right},250).red.hue,hslAt(c,750).red.hue);
  const copied=copyAttributes({...c,inMs:0,outMs:1000},['video']);
  assert.equal(pasteAttributes({inMs:0,outMs:500},['video'],copied,['color']).hslKeys[1].timeMs,500);
  const hald=hslHald(a);assert.equal(hald.length,HSL_HALD_SIDE**2*3);
  assert.deepEqual(Array.from(hald.slice(0,3)),[0,0,0]);assert.deepEqual(Array.from(hald.slice(-3)),[255,255,255]);
  const full=Array.from({length:16},(_,i)=>({timeMs:100+i*50,hsl:a}));
  const shifted=sliceHslKeys({hslKeys:full},0,1000);assert.equal(shifted.length,16);assert.equal(validHslKeys(shifted,1000),true);
});
