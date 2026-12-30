import {duration} from './editing.js';
import {sourceToTime,timeToSource,sliceCurve,validCurve} from './retiming.js';

const end=c=>c.startMs+duration(c);
const group=(p,c)=>c.linkId?p.clips.filter(x=>x.linkId===c.linkId):[c];
const overlap=(a,b)=>Math.max(0,Math.min(end(a),end(b))-Math.max(a.startMs,b.startMs));
export function slideBounds(p,leftId,middleId,rightId) {
  const anchors=[leftId,middleId,rightId].map(id=>p.clips.find(c=>c.id===id));
  if(anchors.some(c=>!c)||new Set(anchors.map(c=>c.trackId)).size!==1||
    end(anchors[0])!==anchors[1].startMs||end(anchors[1])!==anchors[2].startMs)
    throw Error('Selecciona tres clips contiguos de la misma pista');
  const groups=anchors.map(c=>group(p,c)),ids=new Set(groups.flat().map(c=>c.id));
  if(ids.size!==groups.flat().length)throw Error('Los tres clips deben tener vínculos independientes');
  const tracks=new Set(groups[1].map(c=>c.trackId));
  if(tracks.size!==groups[1].length)throw Error('Los vínculos deben usar pistas distintas');
  for(let i=0;i<3;i++){
    const g=groups[i],a=anchors[i];
    if(g.length!==tracks.size||g.some(c=>!tracks.has(c.trackId)||c.startMs!==a.startMs||end(c)!==end(a)))
      throw Error('Los vínculos deben compartir los mismos cortes y pistas');
    if(g.some(c=>c.subjectLink||!p.media.some(m=>m.id===c.mediaId)||!p.tracks.some(t=>t.id===c.trackId&&!t.locked)))
      throw Error('Una pista o un origen está bloqueado');
  }
  let min=-Infinity,max=Infinity;
  for(const c of groups[0]){
    const m=p.media.find(m=>m.id===c.mediaId);
    min=Math.max(min,1-duration(c));
    max=Math.min(max,Math.floor(sourceToTime(c,m.durationMs-c.inMs)-sourceToTime(c,c.outMs-c.inMs)+1e-7));
  }
  for(const c of groups[2]){
    min=Math.max(min,Math.ceil(sourceToTime(c,-c.inMs)-1e-7));max=Math.min(max,duration(c)-1);
  }
  return {min,max,left:groups[0],middle:groups[1],right:groups[2]};
}
export function planSlide(p,leftId,middleId,rightId,offsetMs) {
  if(!Number.isSafeInteger(offsetMs))throw Error('Desplazamiento inválido');
  const b=slideBounds(p,leftId,middleId,rightId);
  if(offsetMs<b.min||offsetMs>b.max)throw Error('El desplazamiento excede los márgenes del origen');
  function edge(c,side){
    const m=p.media.find(m=>m.id===c.mediaId),dt=sourceToTime(c,c.outMs-c.inMs);
    const guess=c.inMs+Math.round(timeToSource(c,side==='tail'?dt+offsetMs:offsetMs));
    const target=duration(c)+(side==='tail'?offsetMs:-offsetMs);
    for(const d of [0,-1,1,-2,2,-3,3,-4,4,-5,5,-6,6]){
      const inMs=side==='head'?guess+d:c.inMs,outMs=side==='tail'?guess+d:c.outMs;
      if(inMs<0||outMs>m.durationMs||outMs<=inMs)continue;
      const speedCurve=c.speedCurve?sliceCurve(c,inMs-c.inMs,outMs-c.inMs):null;
      if(c.speedCurve&&!validCurve(speedCurve))continue;
      if(duration({...c,inMs,outMs,speedCurve})===target)
        return {clipId:c.id,inMs,outMs,startMs:c.startMs+(side==='head'?offsetMs:0)};
    }
    throw Error('No hay tiempo de origen suficiente para deslizar');
  }
  const edits=[...b.left.map(c=>edge(c,'tail')),...b.right.map(c=>edge(c,'head'))];
  const moves=new Map(b.middle.map(c=>[c.id,offsetMs])),byId=new Map(edits.map(e=>[e.clipId,e]));
  const before=new Map(p.clips.map(c=>[c.id,c]));
  const after=p.clips.map(c=>{
    const e=byId.get(c.id);
    if(e)return {...c,...e,speedCurve:c.speedCurve?sliceCurve(c,e.inMs-c.inMs,e.outMs-c.inMs):null};
    return moves.has(c.id)?{...c,startMs:c.startMs+offsetMs}:c;
  });
  for(const track of p.tracks){
    const active=[];
    for(const c of after.filter(c=>c.trackId===track.id).sort((a,b)=>a.startMs-b.startMs)){
      for(let i=active.length-1;i>=0;i--)if(end(active[i])<=c.startMs)active.splice(i,1);
      for(const a of active)if(overlap(a,c)>overlap(before.get(a.id),before.get(c.id))+1)
        throw Error('El deslizamiento crearía un solapamiento');
      active.push(c);
    }
  }
  return {...b,edits,moves};
}
export function slideCandidates(p,id) {
  const c=p.clips.find(c=>c.id===id);if(!c)return [];
  const left=p.clips.filter(x=>x.trackId===c.trackId&&end(x)===c.startMs);
  const right=p.clips.filter(x=>x.trackId===c.trackId&&x.startMs===end(c));
  const result=[];
  for(const l of left)for(const r of right)try{result.push({leftId:l.id,middleId:c.id,rightId:r.id,...slideBounds(p,l.id,c.id,r.id)});}catch{}
  return result;
}
