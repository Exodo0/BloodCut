import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';

export function validAudioMixKeys(keys,len) {
  return Array.isArray(keys)&&keys.length<=100&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&
    (!i||k.timeMs>keys[i-1].timeMs)&&Number.isFinite(k.pan)&&k.pan>=-100&&k.pan<=100&&
    Array.isArray(k.eq)&&k.eq.length===5&&k.eq.every(v=>Number.isFinite(v)&&v>=-18&&v<=18)&&
    (k.easing==null||easings.includes(k.easing))&&((k.easeFrom==null&&k.easeTo==null)||
    (Number.isFinite(k.easeFrom)&&Number.isFinite(k.easeTo)&&k.easeFrom>=0&&k.easeTo<=1&&k.easeFrom<k.easeTo)));
}
export function audioMixAt(m,keys,t) {
  if(!keys?.length)return m;
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  const f=a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs));
  const mix=(x,y)=>x+(y-x)*f;
  return {...m,pan:mix(a.pan,b.pan),eq:a.eq.map((v,i)=>mix(v,b.eq[i]))};
}
export function sliceAudioMixKeys(clip,from,to) {
  const keys=clip.audioMixKeys;if(!keys?.length)return undefined;
  const first=keys[0].timeMs,last=keys.at(-1).timeMs;
  const times=[...new Set([...keys.filter(k=>k.timeMs>=from&&k.timeMs<=to).map(k=>k.timeMs),
    ...(from>first&&from<last?[from]:[]),...(to>first&&to<last?[to]:[])])].sort((a,b)=>a-b);
  if(!times.length)times.push(from);
  return times.map((t,i)=>{
    const v=audioMixAt(clip.audioMix,keys,t),k={timeMs:Math.round(t-from),pan:v.pan,eq:v.eq};
    const next=times[i+1],a=keys.filter(v=>v.timeMs<=t).at(-1),b=a&&keys.find(v=>v.timeMs>a.timeMs);
    if(next!=null&&a&&b&&next<=b.timeMs) {
      const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      k.easing=a.easing||'linear';k.easeFrom=lo+(hi-lo)*(t-a.timeMs)/span;k.easeTo=lo+(hi-lo)*(next-a.timeMs)/span;
    }
    return k;
  });
}
export function panExpression(keys) {
  let expr=String(keys.at(-1).pan/100);
  for(let i=keys.length-2;i>=0;i--) {
    const a=keys[i],b=keys[i+1],ta=a.timeMs/1000,tb=b.timeMs/1000;
    const p=interpolationExpression(a,'(t-('+ta+'))/('+(tb-ta)+')');
    expr='if(lt(t,'+tb+'),('+a.pan/100+'+('+((b.pan-a.pan)/100)+')*('+p+')),'+expr+')';
  }
  return 'if(lt(t,'+keys[0].timeMs/1000+'),'+keys[0].pan/100+','+expr+')';
}
// FFmpeg equalizers accept gain commands at audio-frame boundaries.
export function audioMixCommands(m,keys,prefix='eq') {
  if(!keys?.length)return '';
  const times=[0];
  for(let i=0;i<keys.length;i++) {
    const a=keys[i],b=keys[i+1];
    if(i===0&&a.timeMs>0)times.push(a.timeMs);
    if(!b)break;
    const count=Math.min(400,Math.max(1,Math.ceil((b.timeMs-a.timeMs)/25)));
    for(let j=1;j<=count;j++)times.push(a.timeMs+(b.timeMs-a.timeMs)*j/count);
  }
  let previous='',lines=[];
  for(const t of times) {
    const eq=audioMixAt(m,keys,t).eq.map(v=>Number(v.toFixed(2))),sig=eq.join(',');
    if(sig===previous)continue;previous=sig;
    lines.push((t/1000).toFixed(6)+' '+eq.map((g,i)=>'equalizer@'+prefix+i+' g '+g).join(', ')+';');
  }
  return lines.join('\n')+'\n';
}
