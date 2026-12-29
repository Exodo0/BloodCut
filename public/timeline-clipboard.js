// Keep the anchor and track offsets stable when a selection is pasted elsewhere.
export function planClipPaste(project, snapshot, {startMs,trackId,newIds}, makeId) {
  if(!Number.isSafeInteger(startMs)||startMs<0)throw Error('Posición de pegado inválida');
  const {clips,anchorId}=snapshot,anchor=clips.find(c=>c.id===anchorId);
  if(!anchor)throw Error('Origen del portapapeles inválido');
  const tracks=project.tracks,from=tracks.findIndex(t=>t.id===anchor.trackId);
  const to=trackId==null?from:tracks.findIndex(t=>t.id===trackId);
  if(from<0||to<0)throw Error('Pista de destino no encontrada');
  const ids=newIds??clips.map(()=>makeId());
  if(!Array.isArray(ids)||ids.length!==clips.length||ids.some(id=>typeof id!=='string'||!id||project.clips.some(c=>c.id===id))||new Set(ids).size!==ids.length)
    throw Error('Identificadores de pegado inválidos');
  const idMap=new Map(clips.map((c,i)=>[c.id,ids[i]])),links=new Map();
  return clips.map(c=>{
    const oldTrack=tracks.findIndex(t=>t.id===c.trackId);
    const target=anchor.linkId&&c.linkId===anchor.linkId&&c.id!==anchor.id?tracks[oldTrack]:tracks[oldTrack+to-from];
    const original=tracks[oldTrack],at=startMs+c.startMs-anchor.startMs;
    if(!original||!target||target.kind!==original.kind||target.locked||!Number.isSafeInteger(at)||at<0)
      throw Error('El destino requiere pistas compatibles y desbloqueadas');
    const copy={...structuredClone(c),id:idMap.get(c.id),trackId:target.id,startMs:at};
    if(c.linkId){if(!links.has(c.linkId))links.set(c.linkId,makeId());copy.linkId=links.get(c.linkId);}
    if(c.subjectLink){const sourceClipId=idMap.get(c.subjectLink.sourceClipId);copy.subjectLink=sourceClipId?{...c.subjectLink,sourceClipId}:null;}
    return copy;
  });
}
