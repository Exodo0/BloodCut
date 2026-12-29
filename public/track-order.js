// Track slots keep their kind. Higher video indices appear in front.
export function moveTrackSlot(tracks,id,targetId) {
  const item=tracks.find(t=>t.id===id),target=tracks.find(t=>t.id===targetId);
  if(!item||!target||item.kind!==target.kind)throw Error('Pistas incompatibles');
  const same=tracks.filter(t=>t.kind===item.kind),from=same.indexOf(item),to=same.indexOf(target);
  same.splice(from,1);same.splice(to,0,item);let i=0;
  return tracks.map(t=>t.kind===item.kind?same[i++]:t);
}
export function validateTrackOrder(project,ids) {
  const tracks=project.tracks;
  if(!Array.isArray(ids)||ids.length!==tracks.length||new Set(ids).size!==ids.length)throw Error('Orden de pistas inválido');
  const byId=new Map(tracks.map(t=>[t.id,t])),next=ids.map(id=>byId.get(id));
  if(next.some((t,i)=>!t||t.kind!==tracks[i].kind))throw Error('El orden debe conservar las posiciones de cada tipo de pista');
  const before=new Map(tracks.map((t,i)=>[t.id,i])),after=new Map(next.map((t,i)=>[t.id,i]));
  for(const locked of tracks.filter(t=>t.locked))for(const other of tracks.filter(t=>t.kind===locked.kind))
    if((before.get(other.id)<before.get(locked.id))!==(after.get(other.id)<after.get(locked.id)))throw Error('Desbloquea las pistas antes de cambiar su orden relativo');
  const clips=new Map(project.clips.map(c=>[c.id,c]));
  for(const c of project.clips)if(c.subjectLink) {
    const source=clips.get(c.subjectLink.sourceClipId);
    if(source&&after.get(source.trackId)>=after.get(c.trackId))throw Error('El gráfico seguido debe permanecer delante de su clip de origen');
  }
  return next;
}
