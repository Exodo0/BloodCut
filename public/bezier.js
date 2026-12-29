import {interpolationFactor,easings} from './interpolation.js';
const clamp=(x,a=0,b=1000)=>Math.max(a,Math.min(b,x));
export const bezierFromPoints=points=>points.map(({x,y})=>({x,y,inX:x,inY:y,outX:x,outY:y}));
export const defaultBezier=()=>bezierFromPoints([{x:150,y:150},{x:850,y:150},{x:850,y:850},{x:150,y:850}]);
const coords=['x','y','inX','inY','outX','outY'];
export function validBezier(points) {
  return Array.isArray(points)&&points.length>=3&&points.length<=16&&points.every(p=>p&&coords.every(k=>Number.isInteger(p[k])&&p[k]>=0&&p[k]<=1000))&&
    new Set(points.map(p=>p.x+','+p.y)).size===points.length;
}
export function validMaskKeys(keys,points,len=Infinity) {
  return keys==null||(Array.isArray(keys)&&keys.length<=100&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&
    (!i||k.timeMs>keys[i-1].timeMs)&&validBezier(k.points)&&k.points.length===points.length&&Number.isInteger(k.feather)&&k.feather>=0&&k.feather<=100&&
    (k.easing==null||easings.includes(k.easing))&&(k.easeFrom==null||(Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1))&&
    (k.easeTo==null||(Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1))&&
    (k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo)));
}
export function bezierAt(s,time=0) {
  const keys=s.maskKeyframes||[],base={points:s.maskBezier||defaultBezier(),feather:s.maskFeather||0};
  if(!keys.length)return base;
  const a=keys.filter(k=>k.timeMs<=time).at(-1)||keys[0],b=keys.find(k=>k.timeMs>time)||a;
  if(a===b||time<=a.timeMs)return {points:a.points,feather:a.feather};
  const t=interpolationFactor(a,(time-a.timeMs)/(b.timeMs-a.timeMs)),mix=(x,y)=>x+(y-x)*t;
  return {points:a.points.map((p,i)=>Object.fromEntries(coords.map(k=>[k,mix(p[k],b.points[i][k])]))),feather:mix(a.feather,b.feather)};
}
export function sliceMaskKeys(s,from,to) {
  const keys=s.maskKeyframes;if(!keys?.length)return undefined;
  const times=[from,...keys.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs)];
  if(to>from&&keys.some(k=>k.timeMs>=to))times.push(to);
  return times.map((t,i)=>{
    const value=bezierAt(s,t),next=times[i+1],a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs);
    let ease={easing:'linear'};
    if(next!=null&&a&&b&&next<=b.timeMs) {
      const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      ease={easing:a.easing||'linear',easeFrom:lo+(hi-lo)*(t-a.timeMs)/span,easeTo:lo+(hi-lo)*(next-a.timeMs)/span};
    }
    return {timeMs:Math.round(t-from),points:value.points.map(p=>Object.fromEntries(coords.map(k=>[k,Math.round(p[k])]))),
      feather:Math.round(value.feather),...ease};
  });
}
export function bezierPath(points) {
  let d='M '+points[0].x+' '+points[0].y;
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length];
    d+=' C '+a.outX+' '+a.outY+' '+b.inX+' '+b.inY+' '+b.x+' '+b.y;
  }
  return d+' Z';
}
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const incoming=p=>({x:p.inX,y:p.inY}),outgoing=p=>({x:p.outX,y:p.outY});
export function splitBezier(points,index,t=.5) {
  const out=points.map(p=>({...p})),a=out[index],j=(index+1)%out.length,b=out[j];
  const ab=lerp(a,outgoing(a),t),bc=lerp(outgoing(a),incoming(b),t),cd=lerp(incoming(b),b,t);
  const abc=lerp(ab,bc,t),bcd=lerp(bc,cd,t),p=lerp(abc,bcd,t);
  const round=v=>Math.round(clamp(v));
  a.outX=round(ab.x);a.outY=round(ab.y);b.inX=round(cd.x);b.inY=round(cd.y);
  out.splice(index+1,0,{x:round(p.x),y:round(p.y),inX:round(abc.x),inY:round(abc.y),outX:round(bcd.x),outY:round(bcd.y)});
  return out;
}
export function flattenBezier(points,steps=12) {
  const out=[];
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length];
    for(let j=0;j<steps;j++) {
      const t=j/steps,u=1-t;
      out.push({x:u*u*u*a.x+3*u*u*t*a.outX+3*u*t*t*b.inX+t*t*t*b.x,
        y:u*u*u*a.y+3*u*u*t*a.outY+3*u*t*t*b.inY+t*t*t*b.y});
    }
  }
  return out;
}
// Scanline fill and inward feather using a two-pass distance field.
export function rasterizeBezier(points,feather,w,h) {
  const p=flattenBezier(points),out=new Uint8Array(w*h);
  for(let y=0;y<h;y++) {
    const py=(y+.5)*1000/h,ints=[];
    for(let i=0,j=p.length-1;i<p.length;j=i++) {
      const a=p[j],b=p[i];if((a.y>py)!==(b.y>py))ints.push(a.x+(py-a.y)*(b.x-a.x)/(b.y-a.y));
    }
    ints.sort((a,b)=>a-b);
    for(let i=0;i+1<ints.length;i+=2) {
      const l=clamp(Math.ceil(ints[i]*w/1000-.5),0,w),r=clamp(Math.ceil(ints[i+1]*w/1000-.5),0,w);
      out.fill(255,y*w+l,y*w+r);
    }
  }
  if(!feather)return out;
  const d=new Float32Array(w*h),dx=1/w,dy=1/h,diag=Math.hypot(dx,dy),f=feather/100*.25;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const i=y*w+x;
    if(!out[i])continue;
    let v=Math.min(x===0?dx/2:Infinity,x===w-1?dx/2:Infinity,y===0?dy/2:Infinity,y===h-1?dy/2:Infinity,f);
    if(x>0)v=Math.min(v,d[i-1]+dx);
    if(y>0){v=Math.min(v,d[i-w]+dy);if(x>0)v=Math.min(v,d[i-w-1]+diag);if(x+1<w)v=Math.min(v,d[i-w+1]+diag);}
    d[i]=v;
  }
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--) {
    const i=y*w+x;if(!out[i])continue;let v=d[i];
    if(x+1<w)v=Math.min(v,d[i+1]+dx);
    if(y+1<h){v=Math.min(v,d[i+w]+dy);if(x>0)v=Math.min(v,d[i+w-1]+diag);if(x+1<w)v=Math.min(v,d[i+w+1]+diag);}
    d[i]=v;out[i]=Math.round(255*Math.min(1,v/f));
  }
  return out;
}
