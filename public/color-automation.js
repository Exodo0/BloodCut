import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';

export const gradeFields=['brightness','contrast','saturation'];
export const gradeDefaults=()=>({brightness:0,contrast:100,saturation:100});
export function validGradeKeys(keys,len=Infinity) {
  return keys==null||Array.isArray(keys)&&keys.length<=32&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&
    (!i||k.timeMs>keys[i-1].timeMs)&&Number.isInteger(k.brightness)&&Math.abs(k.brightness)<=100&&
    ['contrast','saturation'].every(f=>Number.isInteger(k[f])&&k[f]>=0&&k[f]<=200)&&
    (k.easing==null||easings.includes(k.easing))&&(k.easeFrom==null||(Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1))&&
    (k.easeTo==null||(Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1))&&(k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo));
}
export function gradeAt(c,t=0) {
  const keys=c.colorKeys||[];
  if(!keys.length)return Object.fromEntries(gradeFields.map(f=>[f,c[f]??gradeDefaults()[f]]));
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  const p=a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs));
  return Object.fromEntries(gradeFields.map(f=>[f,a[f]+(b[f]-a[f])*p]));
}
export function sliceGradeKeys(c,from,to) {
  const keys=c.colorKeys;if(!keys?.length)return undefined;
  const times=[from,...keys.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs)];
  if(to>from&&keys.some(k=>k.timeMs>=to))times.push(to);
  return times.map((t,i)=>{
    const value=gradeAt(c,t),next=times[i+1],a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs);
    let ease={easing:'linear'};
    if(next!=null&&a&&b&&next<=b.timeMs){const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      ease={easing:a.easing||'linear',easeFrom:lo+(hi-lo)*(t-a.timeMs)/span,easeTo:lo+(hi-lo)*(next-a.timeMs)/span};}
    return {timeMs:Math.round(t-from),...Object.fromEntries(gradeFields.map(f=>[f,Math.round(value[f])])),...ease};
  });
}
export function gradeExpression(keys,field) {
  let expr=String(keys.at(-1)[field]);
  for(let i=keys.length-2;i>=0;i--) {
    const a=keys[i],b=keys[i+1],ta=a.timeMs/1000,tb=b.timeMs/1000;
    const p=interpolationExpression(a,'(t-'+ta+')/('+tb+'-'+ta+')');
    expr='if(lt(t,'+tb+'),('+a[field]+'+('+b[field]+'-('+a[field]+'))*('+p+')),'+expr+')';
  }
  return 'if(lt(t,'+keys[0].timeMs/1000+'),'+keys[0][field]+','+expr+')';
}
export function animatedGradeFilter(c) {
  if(!c.colorKeys?.length)return '';
  return "eq=brightness='("+gradeExpression(c.colorKeys,'brightness')+")/200':contrast='("+gradeExpression(c.colorKeys,'contrast')+")/100':saturation='("+gradeExpression(c.colorKeys,'saturation')+")/100':eval=frame";
}
