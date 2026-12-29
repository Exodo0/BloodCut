import {boundsAt,sliceBounds,validBoundsKeys} from './mask-bounds.js';
import {bezierAt,rasterizeBezier} from './bezier.js';
import {defaultPolygon,rasterizePolygon} from './masks.js';

export const defaultExtraMask=()=>({type:'ellipse',operation:'subtract',x:50,y:50,width:35,height:35,feather:0,inverted:false});
export function validExtraMasks(masks,len=Infinity) {
  return masks==null||Array.isArray(masks)&&masks.length<=3&&masks.every(m=>m&&
    Object.keys(m).every(k=>['type','operation','x','y','width','height','feather','inverted','keys'].includes(k))&&
    ['rectangle','ellipse'].includes(m.type)&&['intersect','subtract','add'].includes(m.operation)&&
    [m.x,m.y,m.feather].every(v=>Number.isInteger(v)&&v>=0&&v<=100)&&
    [m.width,m.height].every(v=>Number.isInteger(v)&&v>=1&&v<=100)&&typeof m.inverted==='boolean'&&
    (m.keys==null||validBoundsKeys(m.keys,len)));
}
const asBounds=m=>({maskType:m.type,maskX:m.x,maskY:m.y,maskWidth:m.width,maskHeight:m.height,maskFeather:m.feather,maskBoundsKeys:m.keys});
export const extraMaskAt=(m,time=0)=>boundsAt(asBounds(m),time);
export function sliceExtraMasks(masks,from,to) {
  return (masks||[]).map(m=>m.keys?.length?{...m,keys:sliceBounds(asBounds(m),from,to)}:{...m});
}
export function retimeExtraMasks(masks,mapTime) {
  return (masks||[]).map(m=>m.keys?.length?{...m,keys:[...new Map(m.keys.map(k=>{
    const timeMs=mapTime(k.timeMs);return [timeMs,{...k,timeMs}];
  })).values()].sort((a,b)=>a.timeMs-b.timeMs)}:{...m});
}
function boundsAlpha(b,type,w,h) {
  const out=new Uint8Array(w*h),rx=b.width/200,ry=b.height/200,f=b.feather/100;
  const edge=d=>f?Math.max(0,Math.min(1,(1-d)/f)):+(d<=1);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const dx=Math.abs(((x+.5)/w-b.x/100)/rx),dy=Math.abs(((y+.5)/h-b.y/100)/ry);
    out[y*w+x]=Math.round(255*(type==='ellipse'?edge(Math.hypot(dx,dy)):edge(dx)*edge(dy)));
  }
  return out;
}
export function hasAnimatedMultiMask(s) {
  return !!s.extraMasks?.some(m=>m.keys?.length>1)||(s.maskType==='bezier'?!!(s.maskKeyframes?.length>1):
    ['rectangle','ellipse'].includes(s.maskType)&&s.maskBoundsKeys?.length>1);
}
export function rasterizeMultiMask(s,time,w,h) {
  let out;
  if(s.maskType==='polygon')out=rasterizePolygon(s.maskPoints||defaultPolygon(),s.maskFeather||0,w,h);
  else if(s.maskType==='bezier') {const b=bezierAt(s,time);out=rasterizeBezier(b.points,b.feather,w,h);}
  else if(['rectangle','ellipse'].includes(s.maskType))out=boundsAlpha(boundsAt(s,time),s.maskType,w,h);
  else out=new Uint8Array(w*h).fill(255);
  if(s.maskInverted&&s.maskType!=='none')for(let i=0;i<out.length;i++)out[i]=255-out[i];
  for(const m of s.extraMasks||[]) {
    const b=boundsAlpha(extraMaskAt(m,time),m.type,w,h);
    for(let i=0;i<out.length;i++) {
      const a=out[i]/255,v=(m.inverted?255-b[i]:b[i])/255;
      out[i]=Math.round(255*(m.operation==='subtract'?a*(1-v):m.operation==='add'?a+v-a*v:a*v));
    }
  }
  return out;
}
const previewCache=new Map();
export function multiMaskStyle(s,time=0) {
  // Preview at 20 samples per second while keeping export at the requested frame rate.
  if(hasAnimatedMultiMask(s))time=Math.floor(time/50)*50;
  const key=JSON.stringify([s.maskType,s.maskX,s.maskY,s.maskWidth,s.maskHeight,s.maskFeather,s.maskInverted,
    s.maskPoints,s.maskBezier,s.maskKeyframes,s.maskBoundsKeys,s.extraMasks,hasAnimatedMultiMask(s)?time:0]);
  if(!previewCache.has(key)) {
    const size=hasAnimatedMultiMask(s)?256:384,alpha=rasterizeMultiMask(s,time,size,size),canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size);
    for(let i=0;i<alpha.length;i++)img.data[i*4+3]=alpha[i];ctx.putImageData(img,0,0);
    if(previewCache.size>=12)previewCache.delete(previewCache.keys().next().value);
    previewCache.set(key,canvas.toDataURL());
  }
  return {image:'url("'+previewCache.get(key)+'")',composite:'add'};
}
