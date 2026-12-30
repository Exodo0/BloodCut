import {curveFor,interpolationFactor,sliceInterpolation,transformChannels} from './interpolation.js';
import {sampleTransform,editTransformFrames} from './visual-transform.js';
import {opacityAt} from './opacity.js';
import {duration} from './editing.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const graphChannels={scale:'Escala',x:'Posición X',y:'Posición Y',rotation:'Giro',opacityPct:'Opacidad'};
export const graphRanges={scale:[.1,4],x:[-2,2],y:[-2,2],rotation:[-3600,3600],opacityPct:[0,100]};
export function graphCurve(keys,index,channel) {return channel==='opacityPct'?keys[index]:curveFor(keys[index],channel);}
export function setGraphCurve(keys,index,channel,curve) {
  return keys.map((k,i)=>{
    if(i!==index)return k;
    if(channel!=='opacityPct')return {...k,channelEasings:{...k.channelEasings,[channel]:curve}};
    const {easing,bezier,easeFrom,easeTo,...rest}=k;return {...rest,...curve};
  });
}
export function graphBezier(curve) {
  // A sliced easing is still cubic. Its endpoint derivatives determine its handles.
  const e=1e-5,a=interpolationFactor(curve,e)/e,b=(1-interpolationFactor(curve,1-e))/e;
  return [clamp(a/3,0,1),clamp(1-b/3,0,1)];
}
export function insertGraphKey(clip,channel,timeMs) {
  const len=duration(clip);timeMs=clamp(Math.round(timeMs),0,len);
  if(channel==='opacityPct') {
    let keys=structuredClone(clip.opacityKeyframes||[]);
    if(!keys.length)keys=[{timeMs:0,opacityPct:clip.opacityPct??100,easing:'linear'}];
    if(keys.some(k=>k.timeMs===timeMs))return keys;
    if(keys.length>=100)throw Error('El clip ya tiene 100 claves');
    const value=opacityAt({...clip,opacityKeyframes:keys},timeMs),a=keys.filter(k=>k.timeMs<timeMs).at(-1),b=keys.find(k=>k.timeMs>timeMs);
    let curve={easing:'linear'};
    if(a&&b){const p=(timeMs-a.timeMs)/(b.timeMs-a.timeMs);curve=sliceInterpolation(a,p,1);Object.assign(a,sliceInterpolation(a,0,p));}
    return [...keys,{timeMs,opacityPct:value,...curve}].sort((a,b)=>a.timeMs-b.timeMs);
  }
  let keys=clip.keyframes||[];
  if(!keys.length)keys=[{timeMs:0,scale:1,x:0,y:0,rotation:clip.rotation||0,easing:'linear'}];
  const value=sampleTransform(keys,timeMs,clip.rotation||0);
  const next=editTransformFrames(keys,timeMs,value,true,clip.rotation||0);
  if(keys.some(k=>k.timeMs===timeMs))return next;
  return next.map(k=>k.timeMs===timeMs?{...k,scale:value.scale,x:value.x,y:value.y,
    ...(keys.some(x=>x.rotation!=null)?{rotation:value.rotation}:{})}:k);
}
export function moveGraphKey(keys,index,channel,timeMs,value,len) {
  if(!keys[index])return keys;
  const [min,max]=graphRanges[channel],lo=index?keys[index-1].timeMs+1:0,hi=index+1<keys.length?keys[index+1].timeMs-1:len;
  return keys.map((k,i)=>i===index?{...k,timeMs:clamp(Math.round(timeMs),lo,hi),[channel]:clamp(value,min,max)}:k);
}
export function graphValue(key,channel,rotation=0) {return key[channel]??(channel==='rotation'?rotation:0);}
export function graphSegmentValue(a,b,channel,p,rotation=0) {
  const x=graphValue(a,channel,rotation),y=graphValue(b,channel,rotation);
  return x+(y-x)*interpolationFactor(channel==='opacityPct'?a:curveFor(a,channel),p);
}
