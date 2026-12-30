export const transitionTypes=['dissolve','wipeLeft','wipeRight','slideLeft','slideRight','slideUp','slideDown','zoomIn','zoomOut',
  'iris','centerX','centerY','diagonal','spin','dipBlack','dipWhite'];
export const isSlide=t=>['slideLeft','slideRight','slideUp','slideDown'].includes(t);
export const isZoom=t=>['zoomIn','zoomOut'].includes(t);
export const isDip=t=>['dipBlack','dipWhite'].includes(t);
export const hasScaleMotion=t=>isZoom(t)||t==='spin';
export const transitionFactor=(s,elapsed)=>s.fadeInMs?interpolationFactor({easing:s.transitionEasing||'linear'},elapsed/s.fadeInMs):1;
export function transitionExpression(s,variable='t',start=0) {
  if(!s.fadeInMs)return '1';
  const p='clip(('+variable+'-('+start+'))/'+(s.fadeInMs/1000)+',0,1)';
  return interpolationExpression({easing:s.transitionEasing||'linear'},p);
}
const progress=transitionFactor;
export function transitionMotion(s,elapsed) {
  const p=progress(s,elapsed),q=1-p;
  return {x:s.transitionType==='slideLeft'?-q:s.transitionType==='slideRight'?q:0,
    y:s.transitionType==='slideUp'?-q:s.transitionType==='slideDown'?q:0,
    scale:s.transitionType==='zoomIn'?.65+.35*p:s.transitionType==='zoomOut'?1.4-.4*p:s.transitionType==='spin'?.7+.3*p:1,
    rotation:s.transitionType==='spin'?-90*q:0,enter:isDip(s.transitionType)?Math.max(0,2*p-1):1,
    dip:isDip(s.transitionType)&&p<1?{color:s.transitionType==='dipBlack'?'black':'white',opacity:Math.min(1,2*p)}:null};
}
export function transitionProgress(s,start) {return transitionExpression(s,'t',start);}
export function transitionScale(s,start) {
  if(!s.fadeInMs||!hasScaleMotion(s.transitionType))return null;
  const p=transitionProgress(s,start);return s.transitionType==='spin'?'(0.7+0.3*'+p+')':s.transitionType==='zoomIn'?'(0.65+0.35*'+p+')':'(1.4-0.4*'+p+')';
}
export function spinFilter(s) {
  if(!s.fadeInMs||s.transitionType!=='spin')return '';
  return "format=yuva420p,rotate=angle='-PI/2*(1-("+transitionExpression(s)+"))':ow=iw:oh=ih:c=black@0";
}
export function shapeFilter(s) {
  if(!s.fadeInMs)return '';
  const p=transitionExpression(s,'T');
  const distance=s.transitionType==='iris'?'sqrt((X/W-0.5)^2+(Y/H-0.5)^2)/sqrt(0.5)':
    s.transitionType==='centerX'?'2*abs(X/W-0.5)':s.transitionType==='centerY'?'2*abs(Y/H-0.5)':
    s.transitionType==='diagonal'?'(X/W+Y/H)/2':null;
  if(!distance)return '';
  const edge=s.transitionType==='centerX'||s.transitionType==='centerY'?2:1;
  return "geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='alpha(X,Y)*clip(("+p+"-("+distance+"))*100/"+edge+",0,1)'";
}
// Nonlinear alpha is evaluated on the clip's local clock before timeline offset.
export function transitionAlphaFilter(s,dip=false) {
  if(!s.fadeInMs)return '';
  const p=transitionExpression(s,'T'),a=dip?'max(0,2*('+p+')-1)':p;
  return "format=yuva444p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='alpha(X,Y)*("+a+")',format=yuva420p";
}
export function shapePreview(s,elapsed) {
  const p=progress(s,elapsed),type=s.transitionType;
  if(!['iris','centerX','centerY','diagonal'].includes(type)||p>=1)return null;
  if(p<=0)return 'linear-gradient(transparent,transparent)';
  let gradient;
  if(type==='iris')gradient='<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="500" cy="500" r="707.1068">'+
    '<stop offset="'+Math.max(0,p-.01)+'" stop-color="white" stop-opacity="'+Math.min(1,p*100)+'"/><stop offset="'+p+'" stop-color="white" stop-opacity="0"/></radialGradient>';
  else if(type==='diagonal')gradient='<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1000" y2="1000">'+
    '<stop offset="'+Math.max(0,p-.01)+'" stop-color="white" stop-opacity="'+Math.min(1,p*100)+'"/><stop offset="'+p+'" stop-color="white" stop-opacity="0"/></linearGradient>';
  else {
    const a=.5-p/2,b=.5+p/2,inner=Math.min(.01,(b-a)/2),alpha=Math.min(1,p*50);
    gradient='<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="'+(type==='centerX'?1000:0)+'" y2="'+(type==='centerY'?1000:0)+'">'+
      '<stop offset="'+a+'" stop-color="white" stop-opacity="0"/><stop offset="'+(a+inner)+'" stop-color="white" stop-opacity="'+alpha+'"/>'+
      '<stop offset="'+(b-inner)+'" stop-color="white" stop-opacity="'+alpha+'"/><stop offset="'+b+'" stop-color="white" stop-opacity="0"/></linearGradient>';
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none"><defs>'+gradient+'</defs><rect width="1000" height="1000" fill="url(#g)"/></svg>';
  return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
export function slideOffset(s,start) {
  if(!s.fadeInMs||!isSlide(s.transitionType))return {x:'0',y:'0'};
  const q='(1-'+transitionProgress(s,start)+')';
  return {x:s.transitionType==='slideLeft'?'-'+q:s.transitionType==='slideRight'?q:'0',
    y:s.transitionType==='slideUp'?'-'+q:s.transitionType==='slideDown'?q:'0'};
}
import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';
export const transitionEasings=easings;
