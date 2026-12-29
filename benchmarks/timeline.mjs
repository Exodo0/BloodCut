import {performance} from 'node:perf_hooks';
import {TimelineIndex} from '../public/timeline-index.js';

const count=100000,clips=Array.from({length:count},(_,i)=>({id:String(i),startMs:i*1000,inMs:0,outMs:500}));
clips.unshift({id:'long',startMs:0,inMs:0,outMs:count*1000});
let start=performance.now();
const index=new TimelineIndex(clips),buildMs=performance.now()-start;
let max=0;const prefix=index.entries.map(e=>max=Math.max(max,e.end));
function previous(time) {
  const out=[];
  for(let i=index.after(time)-1;i>=0&&prefix[i]>time;i--)if(index.entries[i].end>time)out.push(index.entries[i].clip);
  return out.reverse();
}
const times=Array.from({length:2000},(_,i)=>((i*7919)%count)*1000+200);
function measure(fn) {
  let checksum=0;const start=performance.now();
  for(const time of times)checksum+=fn(time).length;
  return {ms:performance.now()-start,checksum};
}
const old=measure(previous),current=measure(t=>index.active(t));
if(old.checksum!==current.checksum)throw Error('Resultados distintos');
console.log(JSON.stringify({clips:clips.length,queries:times.length,buildMs,previousMs:old.ms,indexedMs:current.ms,
  speedup:old.ms/Math.max(current.ms,.001),matches:current.checksum},null,2));
