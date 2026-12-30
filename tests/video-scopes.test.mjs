import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeScopes,scopeWidth as W,scopeHeight as H} from '../public/video-scopes.js';

test('Los monitores conservan muestras y distinguen canales y posición',()=>{
  const {bins,levels,samples}=analyzeScopes(Uint8Array.from([255,0,0,0,255,0,0,0,255,255,255,255]),4,1);
  assert.equal(samples,4);assert.equal(levels.white,.25);assert.ok(levels.mean>0&&levels.mean<1);
  for(const a of [...Object.values(bins.histogram),bins.waveform,...Object.values(bins.parade),bins.vectorscope])
    assert.equal(a.reduce((s,v)=>s+v,0),4);
  assert.equal(bins.histogram.r[W-1],2);assert.equal(bins.histogram.b[0],2);
  assert.equal(bins.parade.r[(H-1)*W+W/4],1);
  assert.deepEqual(Object.keys(analyzeScopes(Uint8Array.from([0,0,0]),1,1,['histogram']).bins),['histogram']);
  assert.throws(()=>analyzeScopes(new Uint8Array(2),1,1));
});
