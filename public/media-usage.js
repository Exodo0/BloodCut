// Follow both the media currently shown and the originals needed to restore effects.
function dependencies(media) {
  return [media.derivedFrom,media.backgroundRemoval?.sourceId,...(media.compound?.clips||[]).flatMap(c=>
    [c.mediaId,c.stabilizedId,c.smoothMotion?.mediaId,c.reverseSource?.mediaId,c.reverseSource?.stabilizedId,c.backgroundSource?.mediaId])]
    .filter(id=>typeof id==='string');
}
export function usedMediaIds(project) {
  const media=new Map(project.media.map(m=>[m.id,m])),used=new Set(),pending=[];
  for(const c of project.clips)pending.push(c.mediaId,c.stabilizedId,c.smoothMotion?.mediaId,c.reverseSource?.mediaId,
    c.reverseSource?.stabilizedId,c.backgroundSource?.mediaId);
  while(pending.length) {
    const id=pending.pop(),m=media.get(id);if(!m||used.has(id))continue;
    used.add(id);pending.push(...dependencies(m));
  }
  return used;
}
export function mediaRemovalSet(project,roots) {
  if(!Array.isArray(roots)||!roots.length||roots.length>10000||new Set(roots).size!==roots.length)throw Error('Selección de medios inválida');
  const media=new Map(project.media.map(m=>[m.id,m]));
  if(roots.some(id=>!media.has(id)||media.get(id).derivedFrom))throw Error('Selecciona medios originales de la biblioteca');
  const children=new Map();
  for(const m of project.media)for(const parent of dependencies(m)){
    if(!children.has(parent))children.set(parent,[]);children.get(parent).push(m.id);
  }
  const removed=new Set(),pending=[...roots];
  while(pending.length){const id=pending.pop();if(removed.has(id))continue;removed.add(id);pending.push(...(children.get(id)||[]));}
  const used=usedMediaIds(project);
  if([...removed].some(id=>used.has(id)))throw Error('Hay medios usados en la línea de tiempo');
  return removed;
}
