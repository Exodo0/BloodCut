export function packTextLanes(items) {
  const lanes=[];
  for(const item of [...items].sort((a,b)=>a.startMs-b.startMs||a.endMs-b.endMs)) {
    let i=lanes.findIndex(l=>l.at(-1).endMs<=item.startMs);
    if(i<0){i=lanes.length;lanes.push([]);}lanes[i].push(item);
  }
  return lanes;
}
export function textDragTiming(item,mode,delta,snap=n=>n) {
  const {startMs,endMs}=item,len=endMs-startMs;
  delta=Math.round(delta);
  if(mode==='left')return {startMs:Math.max(0,Math.min(endMs-1,snap(startMs+delta))),endMs};
  if(mode==='right')return {startMs,endMs:Math.max(startMs+1,snap(endMs+delta))};
  let a=startMs+delta,b=endMs+delta;
  const sa=snap(a),sb=snap(b);
  if(sa===a&&sb!==b)a=sb-len;
  else if(sb===b||Math.abs(sa-a)<=Math.abs(sb-b))a=sa;else a=sb-len;
  a=Math.max(0,a);return {startMs:a,endMs:a+len};
}
export function titleTimingRange(old,startMs,endMs) {
  const range=old.motionRange||{startMs:old.startMs,endMs:old.endMs};
  if(endMs-startMs===old.endMs-old.startMs) {
    const delta=startMs-old.startMs;return {startMs:range.startMs+delta,endMs:range.endMs+delta};
  }
  return {startMs:Math.min(range.startMs,startMs),endMs:Math.max(range.endMs,endMs)};
}
export function validMotionRange(range,t) {
  return range==null||(Number.isSafeInteger(range.startMs)&&Number.isSafeInteger(range.endMs)&&
    range.startMs<=t.startMs&&range.endMs>=t.endMs&&range.endMs>range.startMs);
}
