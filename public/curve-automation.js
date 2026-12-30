import {channels,defaultCurves,validColorCurves,curveSegments,curveValue} from './color-curves.js';
import {easings,interpolationFactor} from './interpolation.js';

export function validCurveKeys(keys,len=Infinity) {
  return keys==null||Array.isArray(keys)&&keys.length<=16&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&
    k.timeMs>=0&&k.timeMs<=len&&(!i||k.timeMs>keys[i-1].timeMs)&&k.curves!=null&&validColorCurves(k.curves)&&
    (k.easing==null||easings.includes(k.easing))&&(k.easeFrom==null||Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1)&&
    (k.easeTo==null||Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1)&&(k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo));
}
const cache=new WeakMap();
function samples(curves) {
  const signature=JSON.stringify(curves),old=cache.get(curves);if(old?.signature===signature)return old.values;
  const values=Object.fromEntries(channels.map(c=>{const seg=curveSegments(curves[c]);return [c,Array.from({length:256},(_,x)=>curveValue(seg,x))];}));
  cache.set(curves,{signature,values});return values;
}
function between(c,t) {
  const keys=c.curveKeys||[];
  if(!keys.length)return [c.colorCurves||defaultCurves(),null,0];
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  return [a.curves,b.curves,a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs))];
}
export function curveSamplesAt(c,t=0) {
  const [a,b,p]=between(c,t),left=samples(a);if(!b||p===0)return left;
  const right=samples(b);
  return Object.fromEntries(channels.map(k=>[k,left[k].map((v,i)=>v+(right[k][i]-v)*p)]));
}
// Convert an interpolated channel into editable control points, retaining the
// original points at key times. Between keys the graph approximates the samples.
export function editableCurvesAt(c,t=0) {
  const [a,b,p]=between(c,t);if(!b||p===0)return structuredClone(a);
  const values=curveSamplesAt(c,t),result={};
  for(const ch of channels) {
    const v=values[ch],xs=[0,255];
    while(xs.length<8) {
      const points=xs.map(x=>({x,y:Math.round(v[x])})),seg=curveSegments(points);
      let best=-1,error=0;
      for(let x=1;x<255;x++)if(!xs.includes(x)) {
        const e=Math.abs(curveValue(seg,x)-v[x]);if(e>error){error=e;best=x;}
      }
      if(best<0||error<1)break;xs.push(best);xs.sort((x,y)=>x-y);
    }
    result[ch]=xs.map(x=>({x,y:Math.round(v[x])}));
  }
  return result;
}
export function curveOutputLuts(c,t=0) {
  const s=curveSamplesAt(c,t);
  return Object.fromEntries(['r','g','b'].map(ch=>[ch,s[ch].map((_,i)=>{
    const x=s.master[i],lo=Math.floor(x),hi=Math.min(255,lo+1);
    return s[ch][lo]+(s[ch][hi]-s[ch][lo])*(x-lo);
  })]));
}
export function sliceCurveKeys(c,from,to) {
  const keys=c.curveKeys;if(!keys?.length)return undefined;
  const times=[...(from>=keys[0].timeMs||to<=keys[0].timeMs?[from]:[]),...keys.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs)];
  if(to>from&&keys.some(k=>k.timeMs>=to))times.push(to);
  if(!times.length)times.push(from);
  return times.map((t,i)=>{
    const next=times[i+1],a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs);
    let ease={easing:'linear'};
    if(next!=null&&a&&b&&next<=b.timeMs) {
      const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      ease={easing:a.easing||'linear',easeFrom:lo+(hi-lo)*(t-a.timeMs)/span,easeTo:lo+(hi-lo)*(next-a.timeMs)/span};
    }
    return {timeMs:Math.round(t-from),curves:editableCurvesAt(c,t),...ease};
  });
}
export function curveHald(c,t) {
  const luts=curveOutputLuts(c,t),n=36,out=new Uint8Array(216*216*3);let i=0;
  const sample=(ch,x)=>{const lo=Math.floor(x),hi=Math.min(255,lo+1);return Math.round(luts[ch][lo]+(luts[ch][hi]-luts[ch][lo])*(x-lo));};
  for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){
    out[i++]=sample('b',b*255/(n-1));out[i++]=sample('r',r*255/(n-1));out[i++]=sample('g',g*255/(n-1));
  }
  return out;
}
