import {duration} from './editing.js';
import {removedIntervals} from './ripple.js';

// Overlapping clips form a block so transitions retain their relative timing.
export function trackBlocks(clips,trackId) {
  const sorted=clips.filter(c=>c.trackId===trackId).sort((a,b)=>a.startMs-b.startMs),blocks=[];
  for(const c of sorted) {
    const end=c.startMs+duration(c),last=blocks.at(-1);
    if(last&&c.startMs<last.end){last.end=Math.max(last.end,end);last.clips.push(c);}
    else blocks.push({start:c.startMs,end,clips:[c]});
  }
  return blocks;
}
export function packTracks(project,trackIds) {
  const ids=[...new Set(trackIds)];if(!ids.length)return project;
  const shifts=new Map();
  for(const id of ids) {
    let cursor=0;
    for(const block of trackBlocks(project.clips,id)) {
      const delta=cursor-block.start;
      for(const c of block.clips)shifts.set(c.id,delta);
      cursor+=block.end-block.start;
    }
  }
  return {...project,clips:project.clips.map(c=>shifts.has(c.id)?{...c,startMs:c.startMs+shifts.get(c.id)}:c)};
}

// Keep linked clips aligned when a magnetic operation moves one of their tracks.
export function shiftLinked(project,shifts) {
  const linked=new Map();
  for(const c of project.clips)if(c.linkId&&shifts.has(c.id)) {
    const delta=shifts.get(c.id);
    if(linked.has(c.linkId)&&linked.get(c.linkId)!==delta)throw Error('Los clips vinculados requieren desplazamientos incompatibles');
    linked.set(c.linkId,delta);
  }
  const clips=project.clips.map(c=>{
    const delta=shifts.get(c.id)??linked.get(c.linkId)??0;
    if(c.startMs+delta<0)throw Error('El desplazamiento excede el inicio de la pista');
    return delta?{...c,startMs:c.startMs+delta}:c;
  });
  return {...project,clips};
}
export function canMagneticSplit(clip,at) {
  const elapsed=at-clip.startMs,len=duration(clip);
  return elapsed>0&&elapsed<len&&elapsed>=(clip.fadeInMs||0)&&
    elapsed<=len-Math.max(clip.fadeOutMs||0,clip.audioTailMs||0);
}

// Find a shared placement by opening cuts in retained clips where needed.
export function planMagneticCuts(base,moving,trackIds,desired=0) {
  const spans=[...new Set(trackIds)].map(id=>{
    const blocks=trackBlocks(moving,id),retained=trackBlocks(base.clips,id);
    return {id,blocks,length:retained.at(-1)?.end||0};
  }).filter(s=>s.blocks.length);
  if(!spans.length)return null;
  let low=-Infinity,high=Infinity;
  for(const s of spans) {
    let inserted=0;
    for(const b of s.blocks) {
      low=Math.max(low,inserted-b.start);
      high=Math.min(high,s.length+inserted-b.start);
      inserted+=b.end-b.start;
    }
  }
  if(low>high)throw Error('No hay espacio para conservar las distancias del grupo en las pistas magnéticas');
  const delta=Math.max(low,Math.min(high,desired)),events=[];
  for(const s of spans) {
    let inserted=0;
    for(const b of s.blocks) {
      const at=b.start+delta-inserted,length=b.end-b.start;
      events.push({trackId:s.id,at,length});inserted+=length;
    }
  }
  return {delta,events};
}

// Preview the same group placement used by the local service, without cutting media.
export function magneticGroupTarget(before,after,ids,anchorId) {
  const selected=new Set(ids),moving=after.clips.filter(c=>selected.has(c.id));
  const magnetic=new Set(before.tracks.filter(t=>t.magnetic).map(t=>t.id));
  const affected=new Set([...before.clips.filter(c=>selected.has(c.id)),...moving].map(c=>c.trackId).filter(id=>magnetic.has(id)));
  const anchor=moving.find(c=>c.id===anchorId);if(!anchor)return null;
  const destinations=[...new Set(moving.map(c=>c.trackId).filter(id=>magnetic.has(id)))];
  const holes=destinations.some(id=>trackBlocks(moving,id).some((b,i,blocks)=>i>0&&b.start>blocks[i-1].end));
  if(!holes) {
    try {
      const placed=magneticPlace(before,after,ids,anchorId),links=new Map();
      for(const c of placed.clips)if(c.linkId) {
        if(links.has(c.linkId)&&links.get(c.linkId)!==c.startMs)throw Error('Vínculo desplazado');
        links.set(c.linkId,c.startMs);
      }
      return placed.clips.find(c=>c.id===anchorId)?.startMs??null;
    } catch {}
  }
  const retained={...after,clips:after.clips.filter(c=>!selected.has(c.id))};
  const packed=packTracks(retained,[...affected]),original=new Map(retained.clips.map(c=>[c.id,c]));
  const shifts=new Map(packed.clips.filter(c=>affected.has(c.trackId)).map(c=>[c.id,c.startMs-original.get(c.id).startMs]));
  const base=shiftLinked(retained,shifts),old=before.clips.find(c=>c.id===anchorId);
  let desired=0;
  if(old&&old.trackId===anchor.trackId&&magnetic.has(anchor.trackId)) {
    const oldRetained={...before,clips:before.clips.filter(c=>!selected.has(c.id))};
    desired=-removedIntervals(before,oldRetained,ids,anchor.trackId)
      .reduce((n,[a,b])=>n+Math.max(0,Math.min(anchor.startMs,b)-a),0);
  }
  const plan=planMagneticCuts(base,moving,destinations,desired);
  for(const event of plan?.events||[])for(const c of base.clips.filter(c=>c.trackId===event.trackId&&c.startMs<event.at&&c.startMs+duration(c)>event.at)) {
    const group=c.linkId?base.clips.filter(x=>x.linkId===c.linkId):[c];
    if(group.some(x=>!canMagneticSplit(x,event.at)))return null;
  }
  return anchor.startMs+(plan?.delta||0);
}

// Place one clip or a group as a unit. All selected clips retain their offsets.
export function magneticPlace(before,after,ids,anchorId) {
  const magnetic=new Set(before.tracks.filter(t=>t.magnetic).map(t=>t.id));
  if(!magnetic.size)return after;
  const selected=new Set(ids),moving=after.clips.filter(c=>selected.has(c.id));
  if(!moving.length)return after;
  const oldAnchor=before.clips.find(c=>c.id===anchorId),anchor=moving.find(c=>c.id===anchorId);
  const affected=new Set([...before.clips.filter(c=>selected.has(c.id)),...moving].map(c=>c.trackId).filter(id=>magnetic.has(id)));
  if(!affected.size)return after;
  const retained={...after,clips:after.clips.filter(c=>!selected.has(c.id))};
  const base=packTracks(retained,affected);
  let correction=0;
  if(oldAnchor&&anchor&&oldAnchor.trackId===anchor.trackId&&magnetic.has(anchor.trackId)) {
    const originalRetained={...before,clips:before.clips.filter(c=>!selected.has(c.id))};
    const gaps=removedIntervals(before,originalRetained,ids,anchor.trackId);
    correction=-gaps.reduce((n,[a,b])=>n+Math.max(0,Math.min(anchor.startMs,b)-a),0);
  }
  const destinations=[...new Set(moving.map(c=>c.trackId).filter(id=>magnetic.has(id)))];
  const spans=destinations.map(id=>{
    const group=moving.filter(c=>c.trackId===id),start=Math.min(...group.map(c=>c.startMs));
    const end=Math.max(...group.map(c=>c.startMs+duration(c)));
    const blocks=trackBlocks(base.clips,id),boundaries=[0,...blocks.map(b=>b.end)];
    return {id,start,end,boundaries};
  });
  if(spans.length) {
    const candidates=spans[0].boundaries.map(b=>b-spans[0].start)
      .filter(d=>moving.every(c=>c.startMs+d>=0)&&spans.every(s=>s.boundaries.includes(s.start+d)));
    if(!candidates.length)throw Error('El grupo no tiene un borde magnético común. Mueve las pistas por separado.');
    correction=candidates.sort((a,b)=>Math.abs(a-correction)-Math.abs(b-correction)||a-b)[0];
  }
  const shifts=new Map();
  for(const s of spans)for(const c of base.clips.filter(c=>c.trackId===s.id&&c.startMs>=s.start+correction))shifts.set(c.id,s.end-s.start);
  const placed=moving.map(c=>({...c,startMs:c.startMs+correction}));
  const byId=new Map(placed.map(c=>[c.id,c]));
  const kept=new Map(base.clips.map(c=>[c.id,c]));
  return {...after,clips:after.clips.map(c=>{
    if(byId.has(c.id))return byId.get(c.id);
    const k=kept.get(c.id)||c;return shifts.has(c.id)?{...k,startMs:k.startMs+shifts.get(c.id)}:k;
  })};
}

// Keep the cut and any overlap with following clips when a clip is trimmed.
export function magneticTrim(before,after,id) {
  const old=before.clips.find(c=>c.id===id),trimmed=after.clips.find(c=>c.id===id);
  if(!old||!trimmed||!before.tracks.find(t=>t.id===old.trackId)?.magnetic)return after;
  if(old.inMs===trimmed.inMs&&old.outMs===trimmed.outMs&&old.startMs!==trimmed.startMs)
    return magneticPlace(before,after,[id],id);
  const delta=duration(trimmed)-duration(old);
  const clips=after.clips.map(c=>{
    if(c.id===id)return {...c,startMs:old.startMs};
    if(c.trackId!==old.trackId||c.startMs<=old.startMs)return c;
    if(c.startMs+delta<old.startMs)throw Error('El recorte excede el solapamiento de la pista magnética.');
    return {...c,startMs:c.startMs+delta};
  });
  return {...after,clips};
}
