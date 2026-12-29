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
