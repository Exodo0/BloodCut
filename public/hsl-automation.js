import {hslBands,defaultHsl,validHsl,adjustHsl} from './hsl.js';
import {easings,interpolationFactor} from './interpolation.js';

const fields=['hue','saturation','luminance'];
export function validHslKeys(keys,len=Infinity) {
  return keys==null||Array.isArray(keys)&&keys.length<=16&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&
    (!i||k.timeMs>keys[i-1].timeMs)&&k.hsl!=null&&validHsl(k.hsl)&&(k.easing==null||easings.includes(k.easing))&&
    (k.easeFrom==null||(Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1))&&
    (k.easeTo==null||(Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1))&&(k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo));
}
export function hslAt(c,t=0) {
  const keys=c.hslKeys||[];if(!keys.length)return c.hsl||null;
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  const p=a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs));
  return Object.fromEntries(hslBands.map(({id})=>[id,Object.fromEntries(fields.map(f=>[f,a.hsl[id][f]+(b.hsl[id][f]-a.hsl[id][f])*p]))]));
}
export const roundHsl=hsl=>Object.fromEntries(hslBands.map(({id})=>[id,Object.fromEntries(fields.map(f=>[f,Math.round(hsl[id][f])]))]));
export function sliceHslKeys(c,from,to) {
  const keys=c.hslKeys;if(!keys?.length)return undefined;
  const times=[...(from>=keys[0].timeMs||to<=keys[0].timeMs?[from]:[]),
    ...keys.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs)];
  if(to>from&&keys.some(k=>k.timeMs>=to))times.push(to);
  if(!times.length)times.push(from);
  return times.map((t,i)=>{
    const next=times[i+1],a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs);let ease={easing:'linear'};
    if(next!=null&&a&&b&&next<=b.timeMs){const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      ease={easing:a.easing||'linear',easeFrom:lo+(hi-lo)*(t-a.timeMs)/span,easeTo:lo+(hi-lo)*(next-a.timeMs)/span};}
    return {timeMs:Math.round(t-from),hsl:roundHsl(hslAt(c,t)||defaultHsl()),...ease};
  });
}
// Hald level 6 stores a 36-point RGB cube in a 216 by 216 frame.
export const HSL_HALD_SIDE=216;
export function hslHald(settings) {
  const n=36,out=new Uint8Array(HSL_HALD_SIDE*HSL_HALD_SIDE*3);let i=0;
  for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++) {
    const rgb=adjustHsl(r/(n-1),g/(n-1),b/(n-1),settings);
    // FFmpeg's planar Hald filter reads the stored channels in G, B, R order.
    out[i++]=Math.round(rgb[2]*255);out[i++]=Math.round(rgb[0]*255);out[i++]=Math.round(rgb[1]*255);
  }
  return out;
}
