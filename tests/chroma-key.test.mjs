import test from 'node:test';
import assert from 'node:assert/strict';
import {keyHex,keyPixels,validKeyHex,spillFilter} from '../public/chroma-key.js';

test('Clave personalizada elimina el color elegido y reduce el derrame',()=>{
  assert.equal(keyHex('blue'),'#0000ff');assert.equal(keyHex('custom','#ff00ff'),'#ff00ff');
  assert.equal(validKeyHex('#ff00ff'),true);assert.equal(validKeyHex('#abc'),false);
  const pixels=new Uint8ClampedArray([255,0,255,255, 180,180,180,255]);
  keyPixels(pixels,'#ff00ff',10,10,0);
  assert.equal(pixels[3],0);assert.equal(pixels[7],255);
  const tinted=new Uint8ClampedArray([144,192,144,255]),clean=tinted.slice();
  keyPixels(clean,'#00ff00',10,10,100);
  assert.ok(clean[1]-clean[0]<tinted[1]-tinted[0]);
  assert.ok(spillFilter('#00ff00',10,10,100).includes('geq='));
  assert.equal(spillFilter('#00ff00',10,10,0),'');
});
