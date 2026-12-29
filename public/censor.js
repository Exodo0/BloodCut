import {validBoundsKeys,boundsAt,sliceBounds,boundsExpression} from './mask-bounds.js';
import {maskStyle} from './masks.js';
import {subjectPosition} from './subject-projection.js';
import {duration} from './editing.js';
import {sourceToTime,timeToSource} from './retiming.js';

export const defaultCensor=()=>({mode:'solid',shape:'rectangle',strength:85,
  keys:[{timeMs:0,x:50,y:50,width:30,height:25,feather:0,easing:'linear'}]});
export function validCensor(c,len) {
  if(c==null)return true;
  return typeof c==='object'&&Object.keys(c).every(k=>['mode','shape','strength','keys'].includes(k))&&
    ['solid','blur'].includes(c.mode)&&['rectangle','ellipse'].includes(c.shape)&&
    Number.isInteger(c.strength)&&c.strength>=1&&c.strength<=100&&Array.isArray(c.keys)&&
    c.keys.length>=1&&c.keys.length<=40&&validBoundsKeys(c.keys,len)&&
    c.keys.every(k=>k.x-k.width/2>=-1e-6&&k.x+k.width/2<=100+1e-6&&k.y-k.height/2>=-1e-6&&k.y+k.height/2<=100+1e-6);
}
export function censorMask(c,time) {
  return maskStyle({maskType:c.shape,maskBoundsKeys:c.keys},time);
}
export function censorBounds(c,time) {
  return boundsAt({maskType:c.shape,maskBoundsKeys:c.keys},time);
}
export function sliceCensor(c,from,to) {
  if(!c)return c;
  let keys=sliceBounds({maskType:c.shape,maskBoundsKeys:c.keys},from,to);
  if(keys.length>40)keys=Array.from({length:40},(_,i)=>keys[Math.round(i*(keys.length-1)/39)]);
  return {...c,keys};
}
export function censorSigma(width,height,strength) {
  return Math.max(.5,Math.min(width,height)*.045*strength/100);
}
export function censorMaskExpression(c,startSeconds=0) {
  const value=field=>c.keys.every(k=>k[field]===c.keys[0][field])?String(c.keys[0][field]):
    boundsExpression(c.keys,field,0).replace(/\bT\b/g,'(T-('+startSeconds+'))');
  const dx='abs((X/W-ld(0)/100)/(ld(2)/200))',dy='abs((Y/H-ld(1)/100)/(ld(3)/200))';
  const edge=d=>'if(gt(ld(4),0),clip((1-('+d+'))/max(0.000001,ld(4)/100),0,1),lte('+d+',1))';
  const mask=c.shape==='ellipse'?edge('sqrt('+dx+'^2+'+dy+'^2)'):'('+edge(dx)+')*('+edge(dy)+')';
  return ['x','y','width','height','feather'].map((k,i)=>'st('+i+','+value(k)+')').concat(mask).join(';');
}
// Copy a reviewed tracking path into canvas coordinates. Subsequent edits to
// the source do not alter this independent adjustment.
export function trackedCensorKeys(clip,medium,canvas,padding=15) {
  if(!clip.trackingFrames?.length)return [];
  const len=duration(clip),times=new Set([0,len]);
  const add=t=>{if(t>0&&t<len)times.add(Math.round(t));};
  for(const f of clip.trackingFrames)add(sourceToTime(clip,f.sourceMs-clip.inMs));
  for(const f of [...(clip.keyframes||[]),...(clip.cropFrames||[])])add(f.timeMs);
  // Sample animated transforms between tracking points as well.
  for(let i=1;i<16;i++)add(len*i/16);
  const sorted=[...times].sort((a,b)=>a-b);
  const sampled=sorted.length<=32?sorted:Array.from({length:32},(_,i)=>sorted[Math.round(i*(sorted.length-1)/31)]);
  return sampled.map(timeMs=>{
    // Interpolate the source box at the corresponding source timestamp.
    const sourceMs=clip.inMs+timeToSource(clip,timeMs),frames=clip.trackingFrames;
    const a=frames.filter(f=>f.sourceMs<=sourceMs).at(-1)||frames[0],b=frames.find(f=>f.sourceMs>sourceMs)||a;
    const p=a===b?0:Math.max(0,Math.min(1,(sourceMs-a.sourceMs)/(b.sourceMs-a.sourceMs)));
    const box=Object.fromEntries(['x','y','width','height'].map(k=>[k,a[k]+(b[k]-a[k])*p]));
    const pad=Math.max(0,Math.min(100,padding))/100;
    const l=Math.max(0,box.x-box.width*pad),r=Math.min(1000,box.x+box.width*(1+pad));
    const t=Math.max(0,box.y-box.height*pad),bottom=Math.min(1000,box.y+box.height*(1+pad));
    const corners=[[l,t],[r,t],[l,bottom],[r,bottom]].map(([x,y])=>
      subjectPosition({...clip,trackingFrames:[{sourceMs:0,x,y,width:0,height:0}]},medium,canvas,timeMs));
    const xs=corners.map(q=>(q.x+.5)*100),ys=corners.map(q=>(q.y+.5)*100);
    const left=Math.max(0,Math.min(99,Math.min(...xs))),right=Math.max(left+1,Math.min(100,Math.max(...xs)));
    const top=Math.max(0,Math.min(99,Math.min(...ys))),low=Math.max(top+1,Math.min(100,Math.max(...ys)));
    return {timeMs,x:(left+right)/2,y:(top+low)/2,width:right-left,height:low-top,feather:0,easing:'linear'};
  });
}
