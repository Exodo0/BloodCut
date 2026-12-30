import {duration} from './editing.js';
import {sourceToTime,timeToSource,sliceCurve,validCurve} from './retiming.js';

const end=c=>c.startMs+duration(c);
const group=(p,c)=>c.linkId?p.clips.filter(x=>x.linkId===c.linkId):[c];
export function rollBounds(project,leftId,rightId) {
  const left=project.clips.find(c=>c.id===leftId),right=project.clips.find(c=>c.id===rightId);
  if(!left||!right||left.id===right.id||left.trackId!==right.trackId||end(left)!==right.startMs)
    throw Error('Selecciona dos clips contiguos de la misma pista');
  const l=group(project,left),r=group(project,right),ids=new Set([...l,...r].map(c=>c.id)),boundary=right.startMs;
  if(ids.size!==l.length+r.length||l.some(c=>end(c)!==boundary)||r.some(c=>c.startMs!==boundary))
    throw Error('Los clips vinculados deben compartir el corte');
  let min=-Infinity,max=Infinity;
  for(const c of [...l,...r]){
    const track=project.tracks.find(t=>t.id===c.trackId),media=project.media.find(m=>m.id===c.mediaId);
    if(!track||track.locked||!media||c.subjectLink)throw Error('La pista o el origen no permite editar este corte');
    const len=c.outMs-c.inMs,dt=sourceToTime(c,len);
    if(l.includes(c)){
      min=Math.max(min,1-duration(c));
      max=Math.min(max,Math.floor(sourceToTime(c,media.durationMs-c.inMs)-dt+1e-7));
    }else{
      min=Math.max(min,Math.ceil(sourceToTime(c,-c.inMs)-1e-7));
      max=Math.min(max,duration(c)-1);
    }
  }
  return {min,max,boundary,left:l,right:r};
}
export function planRoll(project,leftId,rightId,offsetMs) {
  if(!Number.isSafeInteger(offsetMs))throw Error('Desplazamiento inválido');
  const bounds=rollBounds(project,leftId,rightId);
  if(offsetMs<bounds.min||offsetMs>bounds.max)throw Error('El corte excede los fotogramas disponibles');
  const edits=[];
  function fit(c,side,guess,target,startMs) {
    const media=project.media.find(m=>m.id===c.mediaId);
    for(const d of [0,-1,1,-2,2,-3,3,-4,4,-5,5,-6,6]) {
      const inMs=side==='right'?guess+d:c.inMs,outMs=side==='left'?guess+d:c.outMs;
      if(inMs<0||outMs>media.durationMs||outMs<=inMs)continue;
      const speedCurve=c.speedCurve?sliceCurve(c,inMs-c.inMs,outMs-c.inMs):null;
      if(c.speedCurve&&!validCurve(speedCurve))continue;
      if(duration({...c,inMs,outMs,speedCurve})===target)return {clipId:c.id,inMs,outMs,startMs};
    }
    throw Error('No hay fotogramas de origen suficientes para ese corte');
  }
  for(const c of bounds.left){
    const len=c.outMs-c.inMs,dt=sourceToTime(c,len);
    const outMs=c.inMs+Math.round(timeToSource(c,dt+offsetMs));
    edits.push(fit(c,'left',outMs,duration(c)+offsetMs,c.startMs));
  }
  for(const c of bounds.right){
    const inMs=c.inMs+Math.round(timeToSource(c,offsetMs));
    edits.push(fit(c,'right',inMs,duration(c)-offsetMs,c.startMs+offsetMs));
  }
  for(const e of edits){
    const c=project.clips.find(x=>x.id===e.clipId),m=project.media.find(x=>x.id===c.mediaId);
    if(e.inMs<0||e.outMs>m.durationMs||e.outMs<=e.inMs)throw Error('El origen no tiene suficiente margen');
    if(c.speedCurve&&!validCurve(sliceCurve(c,e.inMs-c.inMs,e.outMs-c.inMs)))throw Error('La rampa excede el límite de puntos al extender el corte');
  }
  // Reject new overlaps with other clips on affected tracks.
  const byId=new Map(edits.map(e=>[e.clipId,e]));
  const updated=project.clips.map(c=>{const e=byId.get(c.id);return e?{...c,...e,speedCurve:c.speedCurve?sliceCurve(c,e.inMs-c.inMs,e.outMs-c.inMs):null}:c;});
  for(const a of updated.filter(c=>byId.has(c.id)))for(const b of updated){
    if(a.id===b.id||a.trackId!==b.trackId)continue;
    const overlap=(x,y)=>Math.max(0,Math.min(end(x),end(y))-Math.max(x.startMs,y.startMs));
    const oldA=project.clips.find(c=>c.id===a.id),oldB=project.clips.find(c=>c.id===b.id);
    if(overlap(a,b)>overlap(oldA,oldB)+1)throw Error('El corte se solapa con otro clip');
  }
  return {...bounds,edits};
}
export function rollCandidates(project,clipId) {
  const c=project.clips.find(x=>x.id===clipId);if(!c)return [];
  const pairs=[];
  for(const other of project.clips.filter(x=>x.id!==c.id&&x.trackId===c.trackId)){
    const pair=end(other)===c.startMs?[other,c]:end(c)===other.startMs?[c,other]:null;
    if(pair)try{const bounds=rollBounds(project,pair[0].id,pair[1].id);pairs.push({leftId:pair[0].id,rightId:pair[1].id,...bounds});}catch{}
  }
  return pairs.sort((a,b)=>a.boundary-b.boundary);
}
