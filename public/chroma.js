import {applyHslPixels,hasHsl} from './hsl.js';
import {processedFrameKey} from './processed-frame-cache.js';
import {keyHex,keyPixels} from './chroma-key.js';
// Process chroma and selective color together to avoid a second canvas read.
export function drawProcessed(canvas,source,color,similarity,blend,fit='contain',crop={x:50,y:50},hsl=null,cache=null,keyOptions={}) {
  const width=source.videoWidth||source.naturalWidth||(source.tagName==='CANVAS'?source.width:0),
    height=source.videoHeight||source.naturalHeight||(source.tagName==='CANVAS'?source.height:0);
  const box=canvas.parentElement;
  if(!width||!height||!box?.clientWidth||!box.clientHeight)return;
  const factor=Math.min(1,640/Math.max(box.clientWidth,box.clientHeight));
  const w=Math.max(1,Math.round(box.clientWidth*factor)),h=Math.max(1,Math.round(box.clientHeight*factor));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const key=cache&&processedFrameKey(source,[w,h,color,similarity,blend,fit,crop.x,crop.y,hsl,keyOptions]);
  const cached=key?cache.get(key):null;
  if(cached){ctx.putImageData(cached,0,0);return;}
  const scale=(fit==='cover'?Math.max:Math.min)(w/width,h/height),dw=width*scale,dh=height*scale;
  try {
    ctx.clearRect(0,0,w,h);ctx.drawImage(source,fit==='cover'?(w-dw)*crop.x/100:(w-dw)/2,fit==='cover'?(h-dh)*crop.y/100:(h-dh)/2,dw,dh);
    const image=ctx.getImageData(0,0,w,h),p=image.data;
    if(color&&color!=='none')keyPixels(p,keyHex(color,keyOptions.custom),similarity,blend,keyOptions.spill||0);
    if(hasHsl(hsl))applyHslPixels(p,hsl);
    ctx.putImageData(image,0,0);
    if(key)cache.set(key,image);
  } catch {}
}
