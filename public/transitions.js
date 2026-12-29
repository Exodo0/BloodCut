export const transitionTypes=['dissolve','wipeLeft','wipeRight','slideLeft','slideRight','slideUp','slideDown','zoomIn','zoomOut'];
export const isSlide=t=>['slideLeft','slideRight','slideUp','slideDown'].includes(t);
export const isZoom=t=>['zoomIn','zoomOut'].includes(t);
export function transitionMotion(s,elapsed) {
  const p=s.fadeInMs?Math.max(0,Math.min(1,elapsed/s.fadeInMs)):1,q=1-p;
  return {x:s.transitionType==='slideLeft'?-q:s.transitionType==='slideRight'?q:0,
    y:s.transitionType==='slideUp'?-q:s.transitionType==='slideDown'?q:0,
    scale:s.transitionType==='zoomIn'?.65+.35*p:s.transitionType==='zoomOut'?1.4-.4*p:1};
}
export function transitionProgress(s,start) {return 'clip((t-'+start+')/'+(s.fadeInMs/1000)+',0,1)';}
export function transitionScale(s,start) {
  if(!s.fadeInMs||!isZoom(s.transitionType))return null;
  const p=transitionProgress(s,start);return s.transitionType==='zoomIn'?'(0.65+0.35*'+p+')':'(1.4-0.4*'+p+')';
}
export function slideOffset(s,start) {
  if(!s.fadeInMs||!isSlide(s.transitionType))return {x:'0',y:'0'};
  const q='(1-'+transitionProgress(s,start)+')';
  return {x:s.transitionType==='slideLeft'?'-'+q:s.transitionType==='slideRight'?q:'0',
    y:s.transitionType==='slideUp'?'-'+q:s.transitionType==='slideDown'?q:'0'};
}
