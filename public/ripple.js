import {duration} from './editing.js';
function merge(ranges) {
  const out=[];
  for(const [start,end] of ranges.sort((a,b)=>a[0]-b[0])) {
    if(end<=start)continue;
    const last=out.at(-1);if(last&&start<=last[1])last[1]=Math.max(last[1],end);else out.push([start,end]);
  }
  return out;
}
// Close only time occupied exclusively by removed clips, preserving overlapping clips.
export function rippleAfterRemoval(before,after,ids,trackIds) {
  const removed=new Set(ids),enabled=new Set(trackIds),gaps=new Map();
  for(const track of enabled) {
    const range=c=>[c.startMs,c.startMs+duration(c)];
    const cut=merge(before.clips.filter(c=>c.trackId===track&&removed.has(c.id)).map(range));
    const occupied=merge(after.clips.filter(c=>c.trackId===track).map(range));
    const empty=[];
    for(const [start,end] of cut) {
      let cursor=start;
      for(const [a,b] of occupied) {
        if(b<=cursor)continue;if(a>=end)break;
        if(a>cursor)empty.push([cursor,Math.min(a,end)]);
        cursor=Math.max(cursor,b);if(cursor>=end)break;
      }
      if(cursor<end)empty.push([cursor,end]);
    }
    gaps.set(track,empty);
  }
  return {...after,clips:after.clips.map(c=>{
    const shift=(gaps.get(c.trackId)||[]).reduce((n,[a,b])=>n+(b<=c.startMs?b-a:0),0);
    return shift?{...c,startMs:c.startMs-shift}:c;
  })};
}
