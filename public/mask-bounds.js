import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';

export const boundFields=['x','y','width','height','feather'];
export function validBoundsKeys(keys,len) {
  return Array.isArray(keys)&&keys.length<=100&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&
    (!i||k.timeMs>keys[i-1].timeMs)&&boundFields.every(f=>Number.isFinite(k[f])&&k[f]>=(f==='width'||f==='height'?1:0)&&k[f]<=100)&&
    (k.easing==null||easings.includes(k.easing))&&((k.easeFrom==null&&k.easeTo==null)||
    (Number.isFinite(k.easeFrom)&&Number.isFinite(k.easeTo)&&k.easeFrom>=0&&k.easeTo<=1&&k.easeFrom<k.easeTo)));
}
export function boundsAt(s,t=0) {
  const keys=s.maskBoundsKeys;
  if(!keys?.length||!['rectangle','ellipse'].includes(s.maskType))
    return {x:s.maskX??50,y:s.maskY??50,width:s.maskWidth??80,height:s.maskHeight??80,feather:s.maskFeather??0};
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  const f=a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs));
  return Object.fromEntries(boundFields.map(k=>[k,a[k]+(b[k]-a[k])*f]));
}
export function sliceBounds(s,from,to) {
  const keys=s.maskBoundsKeys;if(!keys?.length)return undefined;
  const first=keys[0].timeMs,last=keys.at(-1).timeMs;
  const times=[...new Set([...keys.filter(k=>k.timeMs>=from&&k.timeMs<=to).map(k=>k.timeMs),
    ...(from>first&&from<last?[from]:[]),...(to>first&&to<last?[to]:[])])].sort((a,b)=>a-b);
  if(!times.length)times.push(from);
  return times.map((t,i)=>{
    const k={timeMs:Math.round(t-from),...boundsAt(s,t)},next=times[i+1],a=keys.filter(v=>v.timeMs<=t).at(-1),b=a&&keys.find(v=>v.timeMs>a.timeMs);
    if(next!=null&&a&&b&&next<=b.timeMs) {
      const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      k.easing=a.easing||'linear';k.easeFrom=lo+(hi-lo)*(t-a.timeMs)/span;k.easeTo=lo+(hi-lo)*(next-a.timeMs)/span;
    }
    return k;
  });
}
export function boundsExpression(keys,field,fallback) {
  if(!keys?.length)return String(fallback);
  let expr=String(keys.at(-1)[field]);
  for(let i=keys.length-2;i>=0;i--) {
    const a=keys[i],b=keys[i+1],ta=a.timeMs/1000,tb=b.timeMs/1000;
    const p=interpolationExpression(a,'(T-'+ta+')/('+(tb-ta)+')');
    expr='if(lt(T,'+tb+'),('+a[field]+'+('+b[field]+'-('+a[field]+'))*('+p+')),'+expr+')';
  }
  return 'if(lt(T,'+keys[0].timeMs/1000+'),'+keys[0][field]+','+expr+')';
}
