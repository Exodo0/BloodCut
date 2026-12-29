import test from 'node:test';
import assert from 'node:assert/strict';
import {rippleAfterRemoval} from '../public/ripple.js';
const clip=(id,startMs,outMs,trackId='v')=>({id,trackId,startMs,inMs:0,outMs});
test('El cierre conserva solapamientos, huecos previos y otras pistas',()=>{
  const clips=[clip('cut',100,400),clip('overlay',200,100),clip('after',600,100),clip('audio',600,100,'a')];
  const result=rippleAfterRemoval({clips},{clips:clips.filter(c=>c.id!=='cut')},['cut'],['v']);
  assert.deepEqual(result.clips.map(c=>[c.id,c.startMs]),[['overlay',100],['after',300],['audio',600]]);
});
test('El cierre de grupo une intervalos superpuestos sin descontarlos dos veces',()=>{
  const clips=[clip('a',0,300),clip('b',200,300),clip('c',600,100)];
  const result=rippleAfterRemoval({clips},{clips:[clips[2]]},['a','b'],['v']);
  assert.equal(result.clips[0].startMs,100);
});
