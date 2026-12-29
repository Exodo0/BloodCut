import test from 'node:test';
import assert from 'node:assert/strict';
import {PreviewCache} from '../public/playback-cache.js';
import {TimelineIndex} from '../public/timeline-index.js';
test('Caché de visor reutiliza clips preparados y libera los descartados',()=>{
  const made=[];
  const factory=()=>{const v={addEventListener(type,fn){this[type]=fn;},pause(){this.paused=true;},removeAttribute(){this.removed=true;},load(){this.loaded=true;}};made.push(v);return v;};
  const cache=new PreviewCache(factory,2),a={id:'a',url:'/a',time:2},b={id:'b',url:'/b',time:1},c={id:'c',url:'/c',time:0};
  cache.update([a,b,c],0);assert.equal(made.length,2);made[0].loadedmetadata();assert.equal(made[0].currentTime,2);
  assert.equal(cache.take('a','/a'),made[0]);cache.update([c],250);
  assert.equal(made[1].removed,true);assert.equal(cache.take('c','/different'),null);assert.equal(made[2].loaded,true);
  cache.clear();assert.equal(cache.entries.size,0);
});
test('Índice de línea de tiempo incluye solapamientos y límites en proyectos largos',()=>{
  const clips=Array.from({length:10000},(_,i)=>({id:String(i),startMs:i*1000,inMs:0,outMs:500}));
  clips.push({id:'long',startMs:0,inMs:0,outMs:10000000});
  const index=new TimelineIndex(clips);
  assert.deepEqual(new Set(index.active(1234500).map(c=>c.id)),new Set(['long']));
  assert.deepEqual(new Set(index.active(1234200).map(c=>c.id)),new Set(['1234','long']));
  assert.deepEqual(index.upcoming(1234200,2000).map(c=>c.id),['1235','1236']);
  assert.equal(index.end,10000000);
});
