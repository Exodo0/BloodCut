import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';

export const clipMotionTypes=['none','fade','left','right','up','down','zoomIn','zoomOut'];
export const defaultClipMotion=()=>({enter:{type:'none',durationMs:500,easing:'easeInOut'},exit:{type:'none',durationMs:500,easing:'easeInOut'}});
export function validClipMotion(m,len) {
  if(m==null)return true;
  if(typeof m!=='object'||!Object.keys(m).every(k=>['enter','exit','window'].includes(k)))return false;
  if(!['enter','exit'].every(k=>{
    const v=m[k];return v&&typeof v==='object'&&Object.keys(v).every(f=>['type','durationMs','easing'].includes(f))&&
      clipMotionTypes.includes(v.type)&&Number.isSafeInteger(v.durationMs)&&v.durationMs>=100&&v.durationMs<=5000&&easings.includes(v.easing);
  }))return false;
  const w=m.window;
  return w==null||typeof w==='object'&&Object.keys(w).every(k=>['offsetMs','totalMs'].includes(k))&&
    Number.isSafeInteger(w.offsetMs)&&w.offsetMs>=0&&Number.isSafeInteger(w.totalMs)&&w.totalMs>0&&w.offsetMs+len<=w.totalMs+1;
}
export function sliceClipMotion(m,len,offset,newLen) {
  if(!m)return m;
  const w=m.window||{offsetMs:0,totalMs:len},next={offsetMs:w.offsetMs+Math.round(offset),totalMs:w.totalMs};
  if(next.offsetMs<0||next.offsetMs+newLen>next.totalMs+1) {
    const {window,...rest}=m;return rest;
  }
  return {...m,window:next};
}
export function resetClipMotionWindow(m) {
  if(!m)return m;
  const {window,...rest}=m;return rest;
}
const vectors={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
const zoom={zoomIn:.65,zoomOut:1.35};
function range(m,len) {return m.window||{offsetMs:0,totalMs:len};}
function duration(v,w) {return Math.min(v.durationMs,w.totalMs);}
export function clipMotionAt(m,elapsed,len) {
  if(!m)return {x:0,y:0,scale:1,opacity:1};
  const w=range(m,len),time=elapsed+w.offsetMs;
  const out={x:0,y:0,scale:1,opacity:1};
  for(const [v,raw] of [[m.enter,time],[m.exit,w.totalMs-time]]) {
    const p=interpolationFactor(v,raw/duration(v,w)),q=1-p;
    if(v.type==='fade')out.opacity*=p;
    const [x,y]=vectors[v.type]||[0,0];out.x+=x*.25*q;out.y+=y*.25*q;
    if(zoom[v.type])out.scale*=1+(zoom[v.type]-1)*q;
  }
  return out;
}
// Expressions use local seconds for alpha and timeline seconds for placement.
export function clipMotionExpressions(m,len,start=0,variable='t') {
  if(!m)return {x:'0',y:'0',scale:'1',opacity:'1'};
  const w=range(m,len),parts={x:[],y:[],scale:[],opacity:[]};
  const time='('+variable+'-('+start+')+('+w.offsetMs/1000+'))';
  for(const [v,raw] of [[m.enter,time],[m.exit,'('+w.totalMs/1000+'-'+time+')']]) {
    if(v.type==='none')continue;
    const p=interpolationExpression(v,'clip('+raw+'/'+(duration(v,w)/1000)+',0,1)'),q='(1-('+p+'))';
    if(v.type==='fade')parts.opacity.push('('+p+')');
    const [x,y]=vectors[v.type]||[0,0];
    if(x)parts.x.push('('+x*.25+'*'+q+')');
    if(y)parts.y.push('('+y*.25+'*'+q+')');
    if(zoom[v.type])parts.scale.push('(1+('+ (zoom[v.type]-1)+')*'+q+')');
  }
  return {x:parts.x.join('+')||'0',y:parts.y.join('+')||'0',scale:parts.scale.join('*')||'1',opacity:parts.opacity.join('*')||'1'};
}
