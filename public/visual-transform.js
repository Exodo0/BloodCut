import {interpolationFactor,curveFor,transformChannels,sliceInterpolation} from './interpolation.js';
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const round=n=>Math.round(n*10000)/10000;
export function sampleTransform(frames,timeMs,baseRotation=0) {
  const keys=[...(frames||[])].sort((a,b)=>a.timeMs-b.timeMs);
  const a=keys.filter(k=>k.timeMs<=timeMs).at(-1)||keys[0],b=keys.find(k=>k.timeMs>timeMs)||a;
  if(!a)return {timeMs,scale:1,x:0,y:0,rotation:baseRotation};
  const mix=(key,x,y)=>{const f=a.timeMs===b.timeMs?0:interpolationFactor(curveFor(a,key),(timeMs-a.timeMs)/(b.timeMs-a.timeMs));return x+(y-x)*f;};
  const ar=a.rotation??baseRotation,br=b.rotation??baseRotation;
  return {timeMs,scale:mix('scale',a.scale,b.scale),x:mix('x',a.x,b.x),y:mix('y',a.y,b.y),rotation:mix('rotation',ar,br)};
}
export function editTransformFrames(frames,timeMs,value,animate,baseRotation=0) {
  let keys=[...(frames||[])].sort((a,b)=>a.timeMs-b.timeMs).map(k=>({...k}));
  const old=sampleTransform(keys,timeMs,baseRotation),clean=v=>({scale:round(clamp(v.scale,.1,4)),x:round(clamp(v.x,-2,2)),y:round(clamp(v.y,-2,2))});
  if(!animate) {
    if(!keys.length)return [{timeMs:0,...clean(value)}];
    return keys.map(k=>({...k,...clean({scale:k.scale*value.scale/old.scale,x:k.x+value.x-old.x,y:k.y+value.y-old.y})}));
  }
  const found=keys.find(k=>k.timeMs===timeMs);
  if(found)return keys.map(k=>k===found?{...k,...clean(value)}:k);
  if(keys.length>=100)throw Error('El clip ya tiene 100 fotogramas clave');
  if(!keys.length&&timeMs>0)keys.push({timeMs:0,scale:1,x:0,y:0,easing:'linear'});
  const a=keys.filter(k=>k.timeMs<timeMs).at(-1),b=keys.find(k=>k.timeMs>timeMs);
  let easing={easing:'linear'};
  if(a&&b) {
    const p=(timeMs-a.timeMs)/(b.timeMs-a.timeMs),right=sliceInterpolation(a,p,1),left=sliceInterpolation(a,0,p);
    const channels=a.channelEasings&&Object.fromEntries(Object.entries(a.channelEasings).map(([k,v])=>[k,sliceInterpolation(v,p,1)]));
    if(a.channelEasings)a.channelEasings=Object.fromEntries(Object.entries(a.channelEasings).map(([k,v])=>[k,sliceInterpolation(v,0,p)]));
    Object.assign(a,left);easing={...right,...(channels?{channelEasings:channels}:{})};
  }
  const rotation=keys.some(k=>k.rotation!=null)?{rotation:round(old.rotation)}:{};
  keys.push({timeMs,...clean(value),...rotation,...easing});return keys.sort((a,b)=>a.timeMs-b.timeMs);
}
export function editRotation(frames,timeMs,desired,animate,baseRotation=0) {
  const keys=frames||[],old=sampleTransform(keys,timeMs,baseRotation);
  const angle=n=>round(clamp(n,-3600,3600));
  if(!animate&&!keys.some(k=>k.rotation!=null))return {rotation:((Math.round(desired)%360)+360)%360,keyframes:keys};
  if(!animate){
    const delta=desired-old.rotation;
    return {rotation:baseRotation,keyframes:keys.map(k=>({...k,rotation:angle((k.rotation??baseRotation)+delta)}))};
  }
  const updated=editTransformFrames(keys,timeMs,old,true,baseRotation);
  return {rotation:baseRotation,keyframes:updated.map(k=>k.timeMs===timeMs?{...k,rotation:angle(desired)}:k)};
}
export function visualBounds({width,height,mediaWidth,mediaHeight,fit='contain',crop={x:50,y:50},transform,rotation=0,motion={x:0,y:0,scale:1,rotation:0}}) {
  if(!width||!height||!mediaWidth||!mediaHeight)return null;
  const factor=Math.min(width/mediaWidth,height/mediaHeight);
  const w=fit==='cover'?width:mediaWidth*factor,h=fit==='cover'?height:mediaHeight*factor;
  const ox=0,oy=0;
  const angle=(rotation+motion.rotation)*Math.PI/180,s=transform.scale*motion.scale;
  const pivotX=width*(.5+transform.x+motion.x),pivotY=height*(.5+transform.y+motion.y);
  return {pivotX,pivotY,cx:pivotX+s*(ox*Math.cos(angle)-oy*Math.sin(angle)),
    cy:pivotY+s*(ox*Math.sin(angle)+oy*Math.cos(angle)),
    width:w*s,height:h*s,angle:rotation+motion.rotation};
}
export function gestureTransform(action,start,point,bounds,transform,rotation,frame) {
  if(action==='move')return {...transform,x:clamp(transform.x+(point.x-start.x)/frame.width,-2,2),y:clamp(transform.y+(point.y-start.y)/frame.height,-2,2),rotation};
  const a=Math.atan2(start.y-bounds.cy,start.x-bounds.cx),b=Math.atan2(point.y-bounds.cy,point.x-bounds.cx);
  if(action==='rotate'){
    const delta=b-a,ox=bounds.cx-bounds.pivotX,oy=bounds.cy-bounds.pivotY;
    return {...transform,x:clamp(transform.x+(ox-ox*Math.cos(delta)+oy*Math.sin(delta))/frame.width,-2,2),
      y:clamp(transform.y+(oy-ox*Math.sin(delta)-oy*Math.cos(delta))/frame.height,-2,2),
      rotation:clamp(rotation+delta*180/Math.PI,-3600,3600)};
  }
  const d=Math.hypot(start.x-bounds.cx,start.y-bounds.cy)||1;
  const scale=clamp(transform.scale*Math.hypot(point.x-bounds.cx,point.y-bounds.cy)/d,.1,4),ratio=scale/transform.scale;
  return {...transform,scale,x:clamp(transform.x-(bounds.cx-bounds.pivotX)*(ratio-1)/frame.width,-2,2),
    y:clamp(transform.y-(bounds.cy-bounds.pivotY)*(ratio-1)/frame.height,-2,2),rotation};
}
export function insideVisualBounds(point,b) {
  if(!b)return false;
  const a=-b.angle*Math.PI/180,x=point.x-b.cx,y=point.y-b.cy;
  return Math.abs(x*Math.cos(a)-y*Math.sin(a))<=b.width/2&&Math.abs(x*Math.sin(a)+y*Math.cos(a))<=b.height/2;
}
