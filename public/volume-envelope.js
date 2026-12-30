import {duration,volumeAt} from './editing.js';
import {timeToSource} from './retiming.js';
import {sliceInterpolation,interpolationFactor} from './interpolation.js';
import {validVolumeKeys} from './volume-automation.js';

export const envelopeGraph={left:48,top:14,width:526,height:168};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function envelopePosition(timeMs,volumePct,len) {
  const g=envelopeGraph;
  return {x:g.left+g.width*clamp(timeMs/Math.max(1,len),0,1),y:g.top+g.height*(1-clamp(volumePct/200,0,1))};
}
export function envelopeCoordinate(x,y,len) {
  const g=envelopeGraph;
  return {timeMs:Math.round(clamp((x-g.left)/g.width,0,1)*len),volumePct:Math.round(clamp(1-(y-g.top)/g.height,0,1)*200)};
}
export function validEnvelope(keys,len) {
  return validVolumeKeys(keys,len)&&keys.every((k,i)=>!i||k.timeMs>keys[i-1].timeMs);
}
export function insertEnvelopePoint(keys,timeMs,volumePct,len) {
  if(keys.length>=100||!Number.isSafeInteger(timeMs)||timeMs<0||timeMs>len||keys.some(k=>k.timeMs===timeMs))return null;
  const next=structuredClone(keys),a=next.filter(k=>k.timeMs<timeMs).at(-1),b=next.find(k=>k.timeMs>timeMs);
  let curve={};
  if(a&&b){const p=(timeMs-a.timeMs)/(b.timeMs-a.timeMs);curve=sliceInterpolation(a,p,1);Object.assign(a,sliceInterpolation(a,0,p));}
  next.push({timeMs,volumePct:Math.round(clamp(volumePct,0,200)),...curve});next.sort((a,b)=>a.timeMs-b.timeMs);
  return validEnvelope(next,len)?{keys:next,index:next.findIndex(k=>k.timeMs===timeMs)}:null;
}
export function moveEnvelopePoint(keys,index,timeMs,volumePct,len) {
  if(!keys[index])return keys;
  const lo=index?keys[index-1].timeMs+1:0,hi=index+1<keys.length?keys[index+1].timeMs-1:len;
  return keys.map((k,i)=>i===index?{...k,timeMs:clamp(Math.round(timeMs),lo,hi),volumePct:Math.round(clamp(volumePct,0,200))}:k);
}
export function setEnvelopeCurve(keys,index,curve) {
  if(index<0||index>=keys.length-1)return keys;
  return keys.map((k,i)=>{if(i!==index)return k;const {easing,bezier,easeFrom,easeTo,...rest}=k;return {...rest,...curve};});
}
export function envelopePreset(kind,len,level=100,fadeMs=1000,depth=25) {
  if(!Number.isSafeInteger(len)||len<2)return [];
  level=Math.round(clamp(level,0,200));fadeMs=Math.round(clamp(fadeMs,1,len));
  let points;
  if(kind==='in')points=[[0,0],[fadeMs,level]];
  else if(kind==='out')points=[[len-fadeMs,level],[len,0]];
  else if(kind==='both') {
    const f=Math.min(fadeMs,Math.max(1,Math.floor(len/2)));
    points=[[0,0],[f,level],[len-f,level],[len,0]];
  } else if(kind==='dip') {
    const ramp=Math.min(fadeMs,Math.max(1,Math.floor(len/4))),a=Math.round(len*.35),b=Math.round(len*.65);
    const low=Math.round(level*clamp(depth/100,0,1));
    points=[[0,level],[Math.max(0,a-ramp),level],[a,low],[b,low],[Math.min(len,b+ramp),level],[len,level]];
  } else return [];
  return [...new Map(points.map(([timeMs,volumePct])=>[timeMs,{timeMs,volumePct}])).values()].sort((a,b)=>a.timeMs-b.timeMs);
}
export function envelopePath(keys,level,len) {
  const c={volumeKeyframes:keys,volumePct:level};
  const times=[...new Set([0,...keys.map(k=>k.timeMs),len])].sort((a,b)=>a-b),points=[];
  for(let i=0;i<times.length;i++){
    const t=times[i],end=times[i+1];
    points.push({timeMs:t,volumePct:volumeAt(c,t)});
    const a=keys.find(k=>k.timeMs===t),b=keys.find(k=>k.timeMs===end);
    if(a&&b&&a.easing&&a.easing!=='linear')for(let j=1;j<32;j++){
      const p=j/32;points.push({timeMs:t+(end-t)*p,volumePct:a.volumePct+(b.volumePct-a.volumePct)*interpolationFactor(a,p)});
    }
  }
  return points.map((k,i)=>{const p=envelopePosition(k.timeMs,k.volumePct,len);return (i?'L':'M')+p.x+' '+p.y;}).join(' ');
}
// Map the source waveform into clip time, including speed ramps and source trims.
export function envelopeWavePath(bins,medium,clip,columns=320) {
  if(!bins?.length||!medium?.durationMs)return '';
  const len=duration(clip),g=envelopeGraph,mid=g.top+g.height/2,amp=g.height/2*.85,top=[],bottom=[];
  const peak=Math.max(.001,...bins);
  for(let i=0;i<columns;i++) {
    const a=clip.inMs+timeToSource(clip,len*i/columns),b=clip.inMs+timeToSource(clip,len*(i+1)/columns);
    const lo=clamp(Math.floor(a/medium.durationMs*bins.length),0,bins.length-1);
    const hi=clamp(Math.floor(b/medium.durationMs*bins.length),lo,bins.length-1);
    let v=0;for(let j=lo;j<=hi;j++)v=Math.max(v,bins[j]||0);
    const x=g.left+g.width*i/(columns-1),h=Math.max(.5,v/peak*amp);
    top.push([x,mid-h]);bottom.push([x,mid+h]);
  }
  return [...top,...bottom.reverse()].map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ')+' Z';
}
