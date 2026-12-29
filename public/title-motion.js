import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';

export const titleMotionTypes=['none','fade','up','down','left','right','pop','zoom','bounce'];
export const defaultTitleMotion=()=>({enter:{type:'fade',durationMs:500,easing:'linear'},exit:{type:'fade',durationMs:500,easing:'linear'}});
export function validTitleMotion(m) {
  if(m==null)return true;
  return typeof m==='object'&&Object.keys(m).every(k=>['enter','exit'].includes(k))&&['enter','exit'].every(k=>{
    const v=m[k];return v&&Object.keys(v).every(f=>['type','durationMs','easing'].includes(f))&&titleMotionTypes.includes(v.type)&&
      Number.isInteger(v.durationMs)&&v.durationMs>=100&&v.durationMs<=5000&&easings.includes(v.easing);
  });
}
const direction={up:[0,-.1],down:[0,.1],left:[-.2,0],right:[.2,0],none:[0,0],fade:[0,0],
  pop:[0,0],zoom:[0,0],bounce:[0,0]};
const scales=new Set(['pop','zoom','bounce']);
const smooth=p=>p*p*(3-2*p);
function textScale(type,p) {
  if(type==='zoom')return .65+.35*p;
  if(type==='pop')return .55+.45*(1+(p-1)**2*(3.4*(p-1)+2.4));
  if(type==='bounce')return p<.55 ? .35+.83*smooth(p/.55) :
    p<.78 ? 1.18-.25*smooth((p-.55)/.23) : .93+.07*smooth((p-.78)/.22);
  return 1;
}
function textScaleExpr(type,p) {
  if(type==='zoom')return '(.65+.35*('+p+'))';
  if(type==='pop')return '(.55+.45*(1+pow(('+p+')-1,2)*(3.4*(('+p+')-1)+2.4)))';
  if(type==='bounce') {
    const s=(a,b)=>{const q='((('+p+')-'+a+')/'+b+')';return '(pow('+q+',2)*(3-2*'+q+'))';};
    return 'if(lt('+p+',.55),.35+.83*'+s(0,.55)+',if(lt('+p+',.78),1.18-.25*'+s(.55,.23)+',.93+.07*'+s(.78,.22)+'))';
  }
  return '1';
}
function motionDuration(v,range) {return Math.min(v.durationMs,range.endMs-range.startMs);}
function independentMotion(t,ms) {
  const range=t.motionRange||t,a=t.motion.enter,b=t.motion.exit;
  const progress=(v,p)=>v.type==='none'?1:interpolationFactor({easing:v.easing},p);
  const enter=progress(a,(ms-range.startMs)/motionDuration(a,range));
  const exit=progress(b,(range.endMs-ms)/motionDuration(b,range));
  const [ax,ay]=direction[a.type],[bx,by]=direction[b.type];
  return {opacity:enter*exit,x:-ax*(1-enter)+bx*(1-exit),y:-ay*(1-enter)+by*(1-exit),
    ...((scales.has(a.type)||scales.has(b.type))?{scale:textScale(a.type,enter)*textScale(b.type,exit)}:{})};
}
function independentExpression(t,baseX='w*'+t.x+'-tw/2',baseY='h*'+t.y+'-th/2') {
  const range=t.motionRange||t,a=t.motion.enter,b=t.motion.exit;
  const progress=(v,p)=>v.type==='none'?'1':interpolationExpression({easing:v.easing},'clip('+p+',0,1)');
  const enter=progress(a,'(t-('+range.startMs/1000+'))/'+(motionDuration(a,range)/1000));
  const exit=progress(b,'(('+range.endMs/1000+')-t)/'+(motionDuration(b,range)/1000));
  const [ax,ay]=direction[a.type],[bx,by]=direction[b.type];
  const offset=(base,axis,other,unit)=>base+(axis?'+'+unit+'*('+(-axis)+')*(1-('+enter+'))':'')+
    (other?'+'+unit+'*('+other+')*(1-('+exit+'))':'');
  return {x:offset(baseX,ax,bx,'w'),y:offset(baseY,ay,by,'h'),alpha:'('+enter+')*('+exit+')',
    ...((scales.has(a.type)||scales.has(b.type))?{scale:'('+textScaleExpr(a.type,enter)+')*('+textScaleExpr(b.type,exit)+')'}:{})};
}
export function captionMotionExpr(c,bottom) {
  return c.motion?independentExpression(c,'(w-tw)/2','h-th-'+bottom):null;
}
export function textSizeFilter(size,motion) {
  return motion?.scale?":fontsize='"+Math.max(1,size)+"*("+motion.scale+")'":':fontsize='+Math.max(1,size);
}
export function titleMotion(t,ms) {
  if(t.motion)return independentMotion(t,ms);
  const mode=t.animation||'none';
  if(mode==='none')return {opacity:1,x:0,y:0};
  const range=t.motionRange||t,d=Math.min(t.animationMs??500,(range.endMs-range.startMs)/2);
  const p=Math.max(0,Math.min(1,(ms-range.startMs)/d,(range.endMs-ms)/d));
  return {opacity:p,x:mode==='slide'?-(1-p)*.2:0,y:mode==='rise'?(1-p)*.1:0};
}
export function titleMotionExpr(t) {
  if(t.motion)return independentExpression(t);
  if(!t.animation||t.animation==='none')return {x:'w*'+t.x+'-tw/2',y:'h*'+t.y+'-th/2',alpha:''};
  const range=t.motionRange||t,d=Math.min(t.animationMs??500,(range.endMs-range.startMs)/2)/1000;
  const p='clip(min((t-('+range.startMs/1000+'))/'+d+',('+range.endMs/1000+'-t)/'+d+'),0,1)';
  return {x:'w*'+t.x+'-tw/2'+(t.animation==='slide'?'-w*0.2*(1-'+p+')':''),
    y:'h*'+t.y+'-th/2'+(t.animation==='rise'?'+h*0.1*(1-'+p+')':''),alpha:p};
}
