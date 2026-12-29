import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCube,validLut,validLutLibrary,builtinLuts,resolveLut,lutCube,applyLutPixels} from '../public/color-luts.js';

function swapCube() {
  const lines=['TITLE "Intercambio"','LUT_3D_SIZE 2'];
  for(let b=0;b<2;b++)for(let g=0;g<2;g++)for(let r=0;r<2;r++)lines.push([b,g,r].join(' '));
  return lines.join('\n');
}
test('LUT RGB valida dominio, orden, intensidad e interpolación',()=>{
  const lut=parseCube(swapCube(),{id:'12345678-1234-1234-1234-123456789abc'});
  assert.equal(validLut(lut),true);assert.equal(validLutLibrary([lut]),true);
  const pixels=new Uint8ClampedArray([255,0,0,255,64,128,192,100]);
  applyLutPixels(pixels,lut,100);
  assert.deepEqual([...pixels],[0,0,255,255,192,128,64,100]);
  const half=new Uint8ClampedArray([255,0,0,255]);applyLutPixels(half,lut,50);
  assert.deepEqual([...half],[128,0,128,255]);
  const round=parseCube(lutCube(lut),{id:lut.id,name:'Copia'});assert.equal(round.data,lut.data);
  assert.throws(()=>parseCube(swapCube().replace('LUT_3D_SIZE 2','LUT_1D_SIZE 2'),{id:lut.id}));
  assert.throws(()=>parseCube('LUT_3D_SIZE 2\n0 0 0',{id:lut.id}));
  assert.throws(()=>parseCube('DOMAIN_MAX 2 2 2\n'+swapCube(),{id:lut.id}));
});
test('Los looks incluidos son válidos y se resuelven por identificador',()=>{
  const list=builtinLuts();assert.equal(list.length,4);
  for(const l of list){assert.ok(validLut(l));assert.equal(resolveLut(l.id),l);}
  assert.equal(resolveLut('builtin-missing'),null);
  assert.equal(validLutLibrary(list),false);
});
