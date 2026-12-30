import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultClipSurface,validClipSurface,hasClipSurface,surfaceMetrics,surfaceGraph} from '../public/clip-surface.js';
import {copyAttributes,pasteAttributes,validClipboard} from '../public/clip-attributes.js';

test('Contorno y sombra validan límites y se copian con los efectos',()=>{
  const surface={...defaultClipSurface(),strokeWidth:2,shadowOpacity:65,shadowX:-3};
  assert.ok(validClipSurface(surface));assert.ok(hasClipSurface(surface));
  const m=surfaceMetrics(surface,1920,1080);assert.ok(Math.abs(m.x+32.4)<1e-8);assert.equal(m.stroke,21.6);
  assert.equal(validClipSurface({...surface,strokeColor:'red'}),false);
  assert.equal(validClipSurface({...surface,shadowBlur:20}),false);
  const copied=copyAttributes({surface,inMs:0,outMs:1000},['video']);assert.ok(validClipboard(copied));
  assert.deepEqual(pasteAttributes({inMs:0,outMs:1000},['video'],copied,['effects']).surface,surface);
  const graph=surfaceGraph(surface,{width:320,height:180,rate:30,duration:1,index:0,input:'fg'});
  assert.match(graph.filters.join(';'),/dilation/);assert.match(graph.filters.join(';'),/alphaextract/);
});
