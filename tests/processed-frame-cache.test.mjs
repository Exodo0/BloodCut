import test from 'node:test';
import assert from 'node:assert/strict';
import {ProcessedFrameCache,processedFrameKey} from '../public/processed-frame-cache.js';

test('La caché limita memoria y descarta primero los fotogramas menos usados',()=>{
  const cache=new ProcessedFrameCache(8,2),image=()=>({data:new Uint8ClampedArray(4)});
  const a=image(),b=image(),c=image();
  cache.set('a',a);cache.set('b',b);assert.equal(cache.get('a'),a);
  cache.set('c',c);assert.equal(cache.get('b'),null);assert.equal(cache.get('a'),a);
  cache.set('oversized',{data:new Uint8ClampedArray(12)});
  assert.equal(cache.stats().bytes,8);assert.equal(cache.stats().evictions,1);
  cache.clear();assert.deepEqual(cache.stats(),{entries:0,bytes:0,hits:0,misses:0,evictions:0});
});
test('Las claves incluyen origen, tiempo y ajustes y evitan video en reproducción',()=>{
  const video={tagName:'VIDEO',src:'/a',videoWidth:1920,videoHeight:1080,currentTime:.5,paused:true,readyState:2};
  const key=processedFrameKey(video,[640,360,'green']);
  assert.ok(key);
  assert.notEqual(key,processedFrameKey({...video,currentTime:.6},[640,360,'green']));
  assert.notEqual(key,processedFrameKey(video,[640,360,'blue']));
  assert.equal(processedFrameKey({...video,paused:false},[]),null);
  assert.equal(processedFrameKey({...video,seeking:true},[]),null);
});
