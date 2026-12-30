import {interpolationFactor,validInterpolation,sliceInterpolation} from './interpolation.js';

export function validVolumeKeys(keys,limit) {
  return Array.isArray(keys)&&keys.length<=100&&keys.every(k=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=limit&&
    Number.isFinite(k.volumePct)&&k.volumePct>=0&&k.volumePct<=200&&validInterpolation(k))&&new Set(keys.map(k=>k.timeMs)).size===keys.length;
}
export function volumeAt(c,time) {
  const keys=c.volumeKeyframes;if(!keys?.length)return c.volumePct??100;
  const sorted=[...keys].sort((a,b)=>a.timeMs-b.timeMs);
  const a=sorted.filter(k=>k.timeMs<=time).at(-1)||sorted[0],b=sorted.find(k=>k.timeMs>time)||a;
  const f=a===b?0:interpolationFactor(a,(time-a.timeMs)/(b.timeMs-a.timeMs));
  return a.volumePct+(b.volumePct-a.volumePct)*f;
}
export function sliceVolumeKeys(keys,from,to) {
  if(!keys?.length)return undefined;
  const sorted=[...keys].sort((a,b)=>a.timeMs-b.timeMs);
  const first=sorted[0].timeMs,last=sorted.at(-1).timeMs;
  const times=[...new Set([...sorted.filter(k=>k.timeMs>=from&&k.timeMs<=to).map(k=>k.timeMs),
    ...(from>first&&from<last?[from]:[]),...(to>first&&to<last?[to]:[])])].sort((a,b)=>a-b);
  if(!times.length)times.push(from);
  return [...new Map(times.map((t,i)=>{
    const timeMs=Math.max(0,Math.round(t-from)),next=times[i+1],a=sorted.filter(k=>k.timeMs<=t).at(-1),b=a&&sorted.find(k=>k.timeMs>a.timeMs);
    const k={timeMs,volumePct:volumeAt({volumeKeyframes:sorted},t)};
    if(next!=null&&a&&b&&next<=b.timeMs) {
      const span=b.timeMs-a.timeMs;Object.assign(k,sliceInterpolation(a,(t-a.timeMs)/span,(next-a.timeMs)/span));
    }
    return [timeMs,k];
  })).values()];
}
