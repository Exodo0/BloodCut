const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const cropMinimum=20;
export const fullSourceCrop=()=>({x:0,y:0,width:1000,height:1000});
export function validSourceCrop(c) {
  return c==null||(typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length===4&&
    ['x','y','width','height'].every(k=>Number.isInteger(c[k]))&&c.x>=0&&c.y>=0&&
    c.width>=cropMinimum&&c.height>=cropMinimum&&c.x+c.width<=1000&&c.y+c.height<=1000);
}
export function sourceCropPixels(c,width,height) {
  const r=c||fullSourceCrop();
  const w=clamp(Math.round(width*r.width/1000),1,width),h=clamp(Math.round(height*r.height/1000),1,height);
  return {x:clamp(Math.round(width*r.x/1000),0,width-w),y:clamp(Math.round(height*r.y/1000),0,height-h),width:w,height:h};
}
export function cropAspect(c,aspect,width,height) {
  if(!validSourceCrop(c)||!Number.isFinite(aspect)||aspect<=0||!width||!height)return c;
  const r=c||fullSourceCrop(),normalized=aspect*height/width;
  let w=r.width,h=r.height;
  if(w/h>normalized)w=Math.round(h*normalized);else h=Math.round(w/normalized);
  if(w<cropMinimum||h<cropMinimum)return r;
  return {x:clamp(Math.round(r.x+(r.width-w)/2),0,1000-w),y:clamp(Math.round(r.y+(r.height-h)/2),0,1000-h),width:w,height:h};
}
export function dragSourceCrop(c,handle,dx,dy,aspect=null,width=1,height=1) {
  if(!validSourceCrop(c)||!Number.isFinite(dx)||!Number.isFinite(dy))return c;
  const r=c||fullSourceCrop();dx=Math.round(dx);dy=Math.round(dy);
  if(handle==='move')return {...r,x:clamp(r.x+dx,0,1000-r.width),y:clamp(r.y+dy,0,1000-r.height)};
  if(!['tl','tr','bl','br'].includes(handle))return r;
  const left=handle.includes('l'),top=handle.includes('t'),ax=left?r.x+r.width:r.x,ay=top?r.y+r.height:r.y;
  const maxW=left?ax:1000-ax,maxH=top?ay:1000-ay;
  let w=clamp(r.width+(left?-dx:dx),cropMinimum,maxW),h=clamp(r.height+(top?-dy:dy),cropMinimum,maxH);
  if(aspect&&width&&height) {
    const ratio=aspect*height/width;
    if(Math.abs(dx)*width>=Math.abs(dy)*height)h=Math.round(w/ratio);else w=Math.round(h*ratio);
    const maxWidth=Math.min(maxW,Math.floor(maxH*ratio)),minWidth=Math.max(cropMinimum,Math.ceil(cropMinimum*ratio));
    if(maxWidth<minWidth)return r;
    w=clamp(w,minWidth,maxWidth);h=clamp(Math.round(w/ratio),cropMinimum,maxH);
  }
  return {x:left?ax-w:ax,y:top?ay-h:ay,width:w,height:h};
}
export function compactSourceCrop(c) {
  return c&&c.x===0&&c.y===0&&c.width===1000&&c.height===1000?null:c;
}
export function sourceCropFilter(c) {
  if(!c||!validSourceCrop(c)||!compactSourceCrop(c))return '';
  return "crop=w='max(1,round(iw*"+c.width+"/1000))':h='max(1,round(ih*"+c.height+
    "/1000))':x='min(iw-ow,round(iw*"+c.x+"/1000))':y='min(ih-oh,round(ih*"+c.y+"/1000))':exact=1";
}
