import {validInterpolation,interpolationFactor,sliceInterpolation} from './interpolation.js';

export function validOpacityKeys(keys,limit) {
  return Array.isArray(keys)&&keys.length<=100&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=limit&&
    (!i||k.timeMs>keys[i-1].timeMs)&&Number.isFinite(k.opacityPct)&&k.opacityPct>=0&&k.opacityPct<=100&&
    validInterpolation(k));
}
export function opacityAt(c,time) {
  const keys=c.opacityKeyframes;
  if(!keys?.length)return c.opacityPct??100;
  const a=keys.filter(k=>k.timeMs<=time).at(-1)||keys[0],b=keys.find(k=>k.timeMs>time)||a;
  const f=a===b?0:interpolationFactor(a,(time-a.timeMs)/(b.timeMs-a.timeMs));
  return a.opacityPct+(b.opacityPct-a.opacityPct)*f;
}
export function sliceOpacity(c,from,to) {
  const keys=c.opacityKeyframes;if(!keys?.length)return undefined;
  const first=keys[0].timeMs,last=keys.at(-1).timeMs;
  const times=[...new Set([...keys.filter(k=>k.timeMs>=from&&k.timeMs<=to).map(k=>k.timeMs),
    ...(from>first&&from<last?[from]:[]),...(to>first&&to<last?[to]:[])])].sort((a,b)=>a-b);
  if(!times.length)times.push(from);
  return [...new Map(times.map((t,i)=>{
    const timeMs=Math.max(0,Math.round(t-from)),next=times[i+1],a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs);
    const k={timeMs,opacityPct:opacityAt(c,t)};
    if(next!=null&&a&&b&&next<=b.timeMs){
      const span=b.timeMs-a.timeMs;Object.assign(k,sliceInterpolation(a,(t-a.timeMs)/span,(next-a.timeMs)/span));
    }
    return [timeMs,k];
  })).values()];
}
