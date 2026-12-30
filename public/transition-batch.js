import {duration,clipDefaults,validSettings} from './editing.js';
import {transitionTypes,transitionEasings} from './transitions.js';

const end=c=>c.startMs+duration(c);
const overlap=(a,b)=>Math.max(0,Math.min(end(a),end(b))-Math.max(a.startMs,b.startMs));
const pair=(a,b)=>[a,b].sort().join('|');
function trackClips(project,id) {
  return project.clips.filter(c=>c.trackId===id).sort((a,b)=>a.startMs-b.startMs||a.id.localeCompare(b.id));
}
function cutProblem(a,b,ms) {
  if(end(a)!==b.startMs)return 'Los clips no son consecutivos.';
  if(b.fadeInMs||a.fadeOutMs||a.audioTailMs)return 'El corte ya tiene un fundido.';
  if(ms>=duration(a)||ms>=duration(b)||(a.fadeInMs||0)+ms>duration(a)||
    ms+Math.max(b.fadeOutMs||0,b.audioTailMs||0)>duration(b))return 'La transición no cabe en los clips.';
  return null;
}
export function transitionCuts(project,trackId,ms) {
  const track=project.tracks.find(t=>t.id===trackId);
  if(track?.kind!=='video'||!Number.isSafeInteger(ms)||ms<100)return [];
  const clips=trackClips(project,trackId),cuts=[];
  for(let i=1;i<clips.length;i++) {
    const a=clips[i-1],b=clips[i];if(end(a)!==b.startMs)continue;
    cuts.push({previousId:a.id,clipId:b.id,atMs:b.startMs,reason:track.locked?'La pista está bloqueada.':cutProblem(a,b,ms)});
  }
  return cuts;
}
// Ripple the chosen video track and its linked clips together. Reject new
// collisions on other tracks so unrelated material is never overwritten.
export function planTransitionBatch(project,{trackId,clipIds,durationMs:ms,transitionType='dissolve',transitionEasing='linear'}={}) {
  const fail=error=>({error});
  if(!Number.isSafeInteger(ms)||ms<100||ms>10000||!transitionTypes.includes(transitionType)||!transitionEasings.includes(transitionEasing))
    return fail('Duración o tipo de transición inválido.');
  if(!Array.isArray(clipIds)||!clipIds.length||clipIds.length>200||new Set(clipIds).size!==clipIds.length)
    return fail('Selecciona entre 1 y 200 cortes.');
  const track=project.tracks.find(t=>t.id===trackId);
  if(track?.kind!=='video'||track.locked)return fail('La pista de video no está disponible.');
  const cuts=transitionCuts(project,trackId,ms),wanted=new Set(clipIds);
  const selected=cuts.filter(c=>wanted.has(c.clipId));
  if(selected.length!==clipIds.length)return fail('Algún corte ya no existe.');
  if(selected.some(c=>c.reason))return fail(selected.find(c=>c.reason).reason);
  const original=new Map(project.clips.map(c=>[c.id,c])),clips=project.clips.map(c=>({...c}));
  const byId=new Map(clips.map(c=>[c.id,c])),tracks=new Map(project.tracks.map(t=>[t.id,t]));
  const links=new Map();
  for(const c of clips)if(c.linkId){if(!links.has(c.linkId))links.set(c.linkId,[]);links.get(c.linkId).push(c);}
  const group=c=>c.linkId?links.get(c.linkId):[c];
  const touched=new Set(),allowed=new Set();
  const touch=c=>{touched.add(c.id);return !tracks.get(c.trackId)?.locked;};
  for(const cut of selected) {
    const a=byId.get(cut.previousId),b=byId.get(cut.clipId),problem=cutProblem(a,b,ms);
    if(problem)return fail(problem);
    const outAudio=group(a).filter(c=>tracks.get(c.trackId)?.kind==='audio');
    const inAudio=group(b).filter(c=>tracks.get(c.trackId)?.kind==='audio');
    for(const c of outAudio)if(c.audioTailMs||c.fadeOutMs||(c.fadeInMs||0)+ms>duration(c))
      return fail('Un audio vinculado tiene un fundido incompatible.');
    for(const c of inAudio)if(c.fadeInMs||ms+Math.max(c.fadeOutMs||0,c.audioTailMs||0)>duration(c))
      return fail('Un audio vinculado tiene un fundido incompatible.');
    if(!touch(a)||!touch(b)||[...outAudio,...inAudio].some(c=>!touch(c)))return fail('Una pista vinculada está bloqueada.');
    allowed.add(pair(a.id,b.id));
    for(const x of outAudio)for(const y of inAudio)if(x.trackId===y.trackId)allowed.add(pair(x.id,y.id));
    const at=b.startMs,moving=clips.filter(c=>c.trackId===trackId&&c.startMs>=at);
    const shift=new Map();
    for(const c of moving)for(const member of group(c))shift.set(member.id,member);
    for(const c of shift.values()) {
      if(!touch(c))return fail('Una pista vinculada está bloqueada.');
      c.startMs-=ms;
    }
    a.fadeOutMs=0;a.audioTailMs=ms;
    b.fadeInMs=ms;b.transitionType=transitionType;b.transitionEasing=transitionEasing;
    for(const c of outAudio){c.fadeOutMs=0;c.audioTailMs=ms;}
    for(const c of inAudio)c.fadeInMs=ms;
  }
  for(const id of touched) {
    const c=byId.get(id);
    if(c.startMs<0||!validSettings(clipDefaults(c),duration(c)))return fail('Los ajustes de un clip no admiten la transición.');
  }
  const affectedTracks=new Set([...touched].map(id=>byId.get(id).trackId));
  for(const trackId of affectedTracks) {
    const row=trackClips({clips,tracks:project.tracks},trackId);
    for(let i=0;i<row.length;i++)for(let j=i+1;j<row.length&&row[j].startMs<end(row[i]);j++) {
      const a=row[i],b=row[j];
      if(!allowed.has(pair(a.id,b.id))&&overlap(a,b)>overlap(original.get(a.id),original.get(b.id))+2)
        return fail('El desplazamiento superpondría clips ajenos en otra pista.');
    }
  }
  const shifted=clips.filter(c=>c.startMs!==original.get(c.id).startMs);
  return {clips,cutIds:selected.map(c=>c.clipId),shiftedIds:shifted.map(c=>c.id),
    linkedShiftCount:shifted.filter(c=>c.trackId!==trackId).length,shiftMs:ms*selected.length};
}
