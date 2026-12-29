import {looks,colorFilters} from './editing.js';
import {validColorCurves,colorCurveFilter,colorCurveCss} from './color-curves.js';
import {validCensor,censorSigma,censorMask} from './censor.js';
import {validVideoEffect} from './video-effects.js';
export const adjustmentDefaults=()=>({name:'Ajuste de color',enabled:true,look:'normal',brightness:0,contrast:100,saturation:100,blur:0,colorCurves:null});
export function validAdjustment(a) {
  return a&&typeof a.id==='string'&&!!a.id&&typeof a.trackId==='string'&&
    typeof a.name==='string'&&a.name.trim().length>0&&a.name.length<=80&&typeof a.enabled==='boolean'&&
    Number.isSafeInteger(a.startMs)&&Number.isSafeInteger(a.endMs)&&a.startMs>=0&&a.endMs>a.startMs&&
    Object.hasOwn(looks,a.look)&&Number.isInteger(a.brightness)&&Math.abs(a.brightness)<=100&&
    ['contrast','saturation'].every(k=>Number.isInteger(a[k])&&a[k]>=0&&a[k]<=200)&&
    Number.isInteger(a.blur)&&a.blur>=0&&a.blur<=100&&validColorCurves(a.colorCurves)&&
    validCensor(a.censor,a.endMs-a.startMs)&&validVideoEffect(a.videoEffect,a.endMs-a.startMs)&&
    (!a.videoEffect||!a.censor&&a.look==='normal'&&a.brightness===0&&a.contrast===100&&a.saturation===100&&a.blur===0&&!a.colorCurves)&&(!a.censor||
      (a.look==='normal'&&a.brightness===0&&a.contrast===100&&a.saturation===100&&a.blur===0&&!a.colorCurves));
}
export function censorOverlayStyle(a,time,width,height) {
  const c=a.censor,mask=censorMask(c,time);
  return {maskImage:mask.image,maskComposite:mask.composite,
    backdropFilter:c.mode==='blur'?'blur('+censorSigma(width,height,c.strength)+'px)':'none',
    backgroundColor:c.mode==='solid'?'black':'transparent'};
}
export function adjustmentCss(a,width,height) {
  const blur=a.blur? 'blur('+Math.min(width,height)*.012*a.blur/100+'px)':'';
  return [colorFilters(a).css,colorCurveCss(a.colorCurves),blur].filter(v=>v&&v!=='none').join(' ')||'none';
}
export function adjustmentFilters(a,width,height) {
  const color=colorFilters(a).ffmpeg,curves=colorCurveFilter(a.colorCurves);
  return [color,curves,a.blur?'gblur=sigma='+Math.max(.01,Math.min(width,height)*.012*a.blur/100)+':steps=3':''].filter(Boolean).join(',');
}
export function visualCompare(order,a,b) {
  return (order.get(a.trackId)??0)-(order.get(b.trackId)??0)||a.startMs-b.startMs||(a.suborder??0)-(b.suborder??0)||a.id.localeCompare(b.id);
}
