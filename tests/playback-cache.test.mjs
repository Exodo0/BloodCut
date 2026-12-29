import test from 'node:test';
import assert from 'node:assert/strict';
import {PreviewCache} from '../public/playback-cache.js';
import {TimelineIndex,IntervalIndex} from '../public/timeline-index.js';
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
test('Los índices conservan todos los intervalos y el orden original en límites y solapamientos',()=>{
  let seed=123;const rand=()=>{seed=(seed*16807)%2147483647;return seed;};
  const items=Array.from({length:2000},(_,i)=>{const startMs=rand()%10000;return {id:String(i),startMs,endMs:startMs+1+rand()%2000};});
  const index=new IntervalIndex(items);
  for(let time=0;time<=12000;time+=37)
    assert.deepEqual(index.activeInOrder(time).map(x=>x.id),items.filter(x=>x.startMs<=time&&x.endMs>time).map(x=>x.id));
  assert.deepEqual(new IntervalIndex([]).active(0),[]);
});
