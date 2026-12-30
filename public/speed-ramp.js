import {validCurve,rateAtSource,sourceToTime} from './retiming.js';

export const rampPresets=[
  {id:'slow',name:'Cámara lenta central',points:[{at:0,rate:100},{at:300,rate:100},{at:500,rate:50},{at:700,rate:100},{at:1000,rate:100}]},
  {id:'fast',name:'Aceleración central',points:[{at:0,rate:100},{at:250,rate:100},{at:500,rate:250},{at:750,rate:100},{at:1000,rate:100}]},
  {id:'rise',name:'De lento a rápido',points:[{at:0,rate:50},{at:1000,rate:200}]},
  {id:'fall',name:'De rápido a lento',points:[{at:0,rate:200},{at:1000,rate:50}]},
  {id:'double',name:'Dos acentos',points:[{at:0,rate:100},{at:220,rate:200},{at:450,rate:100},{at:700,rate:200},{at:1000,rate:100}]}
];
export function presetRamp(id,strength=100) {
  const p=rampPresets.find(p=>p.id===id);
  if(!p||!Number.isInteger(strength)||strength<0||strength>100)return null;
  return p.points.map(({at,rate})=>({at,rate:Math.round(100+(rate-100)*strength/100)}));
}
// The graph uses a logarithmic scale, while the engine interpolates rates linearly.
export const rampGraph={left:48,top:16,width:448,height:192};
export function rampPosition(at,rate) {
  const g=rampGraph;
  return {x:g.left+at/1000*g.width,y:g.top+(2-Math.log2(rate/100))/4*g.height};
}
export function rampCoordinate(x,y) {
  const g=rampGraph,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  return {at:Math.round(clamp((x-g.left)/g.width,0,1)*1000),
    rate:Math.round(100*2**(2-4*clamp((y-g.top)/g.height,0,1)))};
}
export function moveRampPoint(points,index,{at,rate}) {
  if(!Array.isArray(points)||!validCurve(points)||!points[index]||!Number.isFinite(at)||!Number.isFinite(rate))return points;
  return points.map((p,i)=>i!==index?{...p}:{...p,at:i===0?0:i===points.length-1?1000:
    Math.max(points[i-1].at+1,Math.min(points[i+1].at-1,Math.round(at))),
    rate:Math.max(25,Math.min(400,Math.round(rate)))});
}
export function insertRampPoint(points,at,rate) {
  at=Math.round(at);rate=Math.round(rate);
  if(!Array.isArray(points)||!validCurve(points)||points.length>=12||at<=0||at>=1000||points.some(p=>p.at===at)||
    !Number.isFinite(at)||!Number.isFinite(rate)||rate<25||rate>400)return null;
  const next=points.map(p=>({...p})),index=next.findIndex(p=>p.at>at),a=next[index-1],b=next[index],added={at,rate};
  if(a.easing==='smooth') {
    const lo=a.easeFrom??0,hi=a.easeTo??1,mid=lo+(hi-lo)*(at-a.at)/(b.at-a.at);
    a.easeFrom=lo;a.easeTo=mid;Object.assign(added,{easing:'smooth',easeFrom:mid,easeTo:hi});
  }
  next.splice(index,0,added);
  return {points:next,index:next.findIndex(p=>p.at===at)};
}
export function setRampEasing(points,index,mode,all=false) {
  if(!validCurve(points)||!['linear','smooth'].includes(mode)||index<0||index>=points.length-1)return points;
  return points.map((p,i)=>{
    if(i===points.length-1||(!all&&i!==index))return {...p};
    const {easing,easeFrom,easeTo,...rest}=p;
    return mode==='smooth'?{...rest,easing:'smooth'}:rest;
  });
}
export function rampDuration(clip,points) {
  const c={...clip,speedCurve:points};
  return Math.round(sourceToTime(c,c.outMs-c.inMs));
}
export function rampPath(points) {
  const c={inMs:0,outMs:1000,speedCurve:points};
  const samples=[...new Set([...Array.from({length:201},(_,i)=>i*5),...points.map(p=>p.at)])].sort((a,b)=>a-b);
  return samples.map((at,i)=>{const p=rampPosition(at,rateAtSource(c,at)*100);return (i?'L':'M')+p.x+' '+p.y;}).join(' ');
}
