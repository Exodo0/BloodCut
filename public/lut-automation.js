import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';

export function validLutKeys(keys,len=Infinity) {
  return keys==null||Array.isArray(keys)&&keys.length<=32&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&
    k.timeMs>=0&&k.timeMs<=len&&(!i||k.timeMs>keys[i-1].timeMs)&&Number.isInteger(k.strength)&&k.strength>=0&&k.strength<=100&&
    (k.easing==null||easings.includes(k.easing))&&(k.easeFrom==null||Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1)&&
    (k.easeTo==null||Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1)&&(k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo));
}
export function lutStrengthAt(c,t=0) {
  const keys=c.lutStrengthKeys||[];if(!keys.length)return c.lutStrength??100;
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  return a.strength+(b.strength-a.strength)*(a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs)));
}
export function sliceLutKeys(c,from,to) {
  const keys=c.lutStrengthKeys;if(!keys?.length)return undefined;
  const times=[...(from>=keys[0].timeMs||to<=keys[0].timeMs?[from]:[]),...keys.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs)];
  if(to>from&&keys.some(k=>k.timeMs>=to))times.push(to);
  if(!times.length)times.push(from);
  return times.map((t,i)=>{
    const next=times[i+1],a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs);let ease={easing:'linear'};
    if(next!=null&&a&&b&&next<=b.timeMs){
      const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      ease={easing:a.easing||'linear',easeFrom:lo+(hi-lo)*(t-a.timeMs)/span,easeTo:lo+(hi-lo)*(next-a.timeMs)/span};
    }
    return {timeMs:Math.round(t-from),strength:Math.round(lutStrengthAt(c,t)),...ease};
  });
}
export function lutStrengthExpression(keys) {
  if(!keys?.length)return '100';
  let expr=String(keys.at(-1).strength);
  for(let i=keys.length-2;i>=0;i--){
    const a=keys[i],b=keys[i+1],ta=a.timeMs/1000,tb=b.timeMs/1000;
    const p=interpolationExpression(a,'(T-'+ta+')/('+tb+'-'+ta+')');
    expr='if(lt(T,'+tb+'),('+a.strength+'+('+b.strength+'-('+a.strength+'))*('+p+')),'+expr+')';
  }
  return 'if(lt(T,'+keys[0].timeMs/1000+'),'+keys[0].strength+','+expr+')';
}
