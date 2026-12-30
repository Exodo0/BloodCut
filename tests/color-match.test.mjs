import test from 'node:test';
import assert from 'node:assert/strict';
import {matchColorSamples,colorMatchCurves,validColorMatch} from '../public/color-match.js';
import {curveLuts,validColorCurves} from '../public/color-curves.js';
import {copyAttributes,pasteAttributes} from '../public/clip-attributes.js';

test('Igualar color calcula curvas monótonas, intensidad y copia reversible',()=>{
  const a=Uint8Array.from([70,90,110,80,100,120,90,110,130,100,120,140,110,130,150]);
  const b=Uint8Array.from([90,70,130,100,80,140,110,90,150,120,100,160,130,110,170]);
  const curves=matchColorSamples(a,b),match={curves,strength:100};
  assert.ok(validColorCurves(curves));assert.ok(validColorMatch(match));
  const full=curveLuts(colorMatchCurves(match)),half=curveLuts(colorMatchCurves({...match,strength:50}));
  assert.ok(full.r[90]>half.r[90]&&half.r[90]>90);
  assert.ok(full.g[110]<half.g[110]&&half.g[110]<110);
  assert.equal(colorMatchCurves({...match,strength:0}),null);
  assert.equal(validColorMatch({...match,strength:101}),false);
  assert.throws(()=>matchColorSamples(new Uint8Array(2),b));
  const copied=copyAttributes({inMs:0,outMs:1000,colorMatch:match},['video']);
  assert.deepEqual(pasteAttributes({inMs:0,outMs:1000},['video'],copied,['color']).colorMatch,match);
  delete copied.groups.color.colorMatch;
  assert.equal(pasteAttributes({inMs:0,outMs:1000},['video'],copied,['color']).colorMatch,null);
});
