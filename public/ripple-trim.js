import {duration} from './editing.js';
import {sourceToTime,timeToSource,sliceCurve,validCurve} from './retiming.js';
import {shiftLinked} from './magnetic.js';

const end=c=>c.startMs+duration(c);
const overlap=(a,b)=>Math.max(0,Math.min(end(a),end(b))-Math.max(a.startMs,b.startMs));
export function rippleTrimBounds(p,id,side) {
  const anchor=p.clips.find(c=>c.id===id);
  if(!anchor||!['head','tail'].includes(side))throw Error('Clip o borde inválido');
  const group=anchor.linkId?p.clips.filter(c=>c.linkId===anchor.linkId):[anchor];
  if(group.some(c=>c.startMs!==anchor.startMs||end(c)!==end(anchor)||c.subjectLink))
    throw Error('Los clips vinculados deben estar alineados');
  let min=-Infinity,max=Infinity;
  for(const c of group){
    const track=p.tracks.find(t=>t.id===c.trackId),m=p.media.find(m=>m.id===c.mediaId);
    if(!track||track.locked||!m)throw Error('La pista o el origen está bloqueado');
    const len=c.outMs-c.inMs;
    if(side==='head'){
      min=Math.max(min,Math.ceil(sourceToTime(c,-c.inMs)-1e-7));max=Math.min(max,duration(c)-1);
    }else{
      min=Math.max(min,1-duration(c));
      max=Math.min(max,Math.floor(sourceToTime(c,m.durationMs-c.inMs)-sourceToTime(c,len)+1e-7));
    }
  }
  return {min,max,boundary:end(anchor),group};
}
export function planRippleTrim(p,id,side,offsetMs,scope='track') {
  if(!Number.isSafeInteger(offsetMs)||!['track','all'].includes(scope))throw Error('Recorte inválido');
  const bounds=rippleTrimBounds(p,id,side),{min,max,boundary,group}=bounds;
  if(offsetMs<min||offsetMs>max)throw Error('El recorte excede los márgenes del origen');
  const delta=side==='head'?-offsetMs:offsetMs,ids=new Set(group.map(c=>c.id)),tracks=new Set(group.map(c=>c.trackId));
  const locked=new Set(p.tracks.filter(t=>t.locked).map(t=>t.id));
  const inScope=c=>scope==='all'||tracks.has(c.trackId);
  if(delta&&scope==='all'&&p.clips.some(c=>locked.has(c.trackId)&&end(c)>boundary))
    throw Error('Desbloquea las pistas posteriores para desplazar todo');
  if(delta&&p.clips.some(c=>!ids.has(c.id)&&inScope(c)&&!locked.has(c.trackId)&&c.startMs<boundary&&end(c)>boundary))
    throw Error('Hay clips que cruzan el corte. Divídelos antes de desplazar esas pistas');
  const edits=group.map(c=>{
    const m=p.media.find(m=>m.id===c.mediaId),len=c.outMs-c.inMs,dt=sourceToTime(c,len);
    const guess=c.inMs+Math.round(timeToSource(c,side==='head'?offsetMs:dt+offsetMs));
    for(const d of [0,-1,1,-2,2,-3,3,-4,4,-5,5,-6,6]){
      const inMs=side==='head'?guess+d:c.inMs,outMs=side==='tail'?guess+d:c.outMs;
      if(inMs<0||outMs>m.durationMs||outMs<=inMs)continue;
      const speedCurve=c.speedCurve?sliceCurve(c,inMs-c.inMs,outMs-c.inMs):null;
      if(c.speedCurve&&!validCurve(speedCurve))continue;
      if(duration({...c,inMs,outMs,speedCurve})===duration(c)+delta)return {clipId:c.id,inMs,outMs,startMs:c.startMs,speedCurve};
    }
    throw Error('No hay tiempo de origen suficiente para ese recorte');
  });
  const shifts=new Map();
  if(delta)for(const c of p.clips)if(!ids.has(c.id)&&inScope(c)&&c.startMs>=boundary){
    if(locked.has(c.trackId)){
      if(scope==='all')throw Error('Desbloquea las pistas posteriores para desplazar todo');
      continue;
    }
    shifts.set(c.id,delta);
  }
  const shifted=shiftLinked(p,shifts),moved=new Map();
  shifted.clips.forEach((c,i)=>{
    const old=p.clips[i],d=c.startMs-old.startMs;
    if(d){if(locked.has(c.trackId)||ids.has(c.id))throw Error('Un vínculo impide desplazar las pistas');moved.set(c.id,d);}
  });
  const byId=new Map(edits.map(e=>[e.clipId,e]));
  const after=shifted.clips.map(c=>byId.has(c.id)?{...c,...byId.get(c.id)}:c);
  const original=new Map(p.clips.map(c=>[c.id,c]));
  for(const track of p.tracks){
    const clips=after.filter(c=>c.trackId===track.id).sort((a,b)=>a.startMs-b.startMs),active=[];
    for(const c of clips){
      for(let i=active.length-1;i>=0;i--)if(end(active[i])<=c.startMs)active.splice(i,1);
      for(const a of active)if(overlap(a,c)>overlap(original.get(a.id),original.get(c.id))+1)
        throw Error('El desplazamiento crearía un solapamiento en otra pista');
      active.push(c);
    }
  }
  if(scope==='all'&&delta){
    if((p.adjustments||[]).some(a=>locked.has(a.trackId)&&a.endMs>boundary))throw Error('Desbloquea las capas de ajuste posteriores');
    if((p.adjustments||[]).some(a=>a.startMs<boundary&&a.endMs>boundary))throw Error('Divide las capas de ajuste que cruzan el corte');
    if([...(p.titles||[]),...(p.captions||[])].some(t=>t.startMs<boundary&&t.endMs>boundary&&t.endMs+delta<=t.startMs))
      throw Error('El desplazamiento dejaría un texto sin duración');
  }
  return {...bounds,delta,edits,moved};
}
export function rippleTime(time,boundary,delta) {
  return time>=boundary?time+delta:delta<0&&time>boundary+delta?boundary+delta:time;
}
