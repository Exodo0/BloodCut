import {duration,clipDefaults,validSettings} from './editing.js';
import {trackAudio,hasTrackSolo,validTrackAudio} from './track-audio.js';

const end=c=>c.startMs+duration(c);
const overlap=(a,b,c,d)=>a<d&&b>c;
const neutralTrack=t=>{const a=trackAudio(t);return !a.gainDb&&!a.pan&&!a.solo;};
export function validCompoundLibrary(p) {
  const media=new Map(p.media.map(m=>[m.id,m])),tracks=new Map(p.tracks.map(t=>[t.id,t]));
  const compounds=p.media.filter(m=>m.compound!=null);
  for(const m of compounds) {
    const c=m.compound;
    if(!c||c.version!==1||!Number.isSafeInteger(c.durationMs)||c.durationMs<1||c.durationMs>m.durationMs||
      tracks.get(c.trackId)?.kind!=='video'||!Array.isArray(c.tracks)||!c.tracks.length||
      new Set(c.tracks.map(t=>t?.id)).size!==c.tracks.length||
      c.tracks.some(t=>!t||tracks.get(t.id)?.kind!==t.kind||(t.audio!=null&&!validTrackAudio(t.audio)))||
      !Array.isArray(c.clips)||!c.clips.length||c.clips.length>200||
      new Set(c.clips.map(x=>x?.id)).size!==c.clips.length)return false;
    for(const x of c.clips) {
      const src=media.get(x?.mediaId),track=tracks.get(x?.trackId);
      if(!x||typeof x.id!=='string'||!src||!track||!c.tracks.some(t=>t.id===x.trackId)||(track.kind==='video'?!src.hasVideo:!src.hasAudio)||
        ![x.startMs,x.inMs,x.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||x.outMs<=x.inMs||
        x.outMs>src.durationMs||end(x)>c.durationMs||!validSettings(clipDefaults(x),duration(x))||x.subjectLink)return false;
    }
  }
  function visit(id,seen,depth) {
    if(depth>8||seen.has(id))return false;
    const c=media.get(id)?.compound;if(!c)return true;
    const next=new Set(seen);next.add(id);
    return c.clips.every(x=>visit(x.mediaId,next,depth+1));
  }
  return compounds.every(m=>visit(m.id,new Set(),0));
}
export function planCompound(p,ids) {
  if(!Array.isArray(ids)||!ids.length||ids.length>200||new Set(ids).size!==ids.length||
    ids.some(id=>!p.clips.some(c=>c.id===id)))throw Error('Selecciona clips válidos');
  const chosen=new Set(ids),links=new Set(p.clips.filter(c=>chosen.has(c.id)&&c.linkId).map(c=>c.linkId));
  for(const c of p.clips)if(links.has(c.linkId))chosen.add(c.id);
  const clips=p.clips.filter(c=>chosen.has(c.id)),tracks=new Map(p.tracks.map((t,i)=>[t.id,{...t,index:i}]));
  if(clips.length>200||hasTrackSolo(p.tracks)||clips.some(c=>{
    const t=tracks.get(c.trackId);return !t||t.locked||t.hidden||t.muted||t.magnetic||c.subjectLink;
  })||p.clips.some(c=>c.subjectLink&&chosen.has(c.subjectLink.sourceClipId)))throw Error('Desbloquea las pistas y quita solo, magnetismo o seguimiento antes de crear el compuesto');
  const video=clips.filter(c=>tracks.get(c.trackId).kind==='video');
  if(!video.length)throw Error('Selecciona al menos un clip de video');
  if(video.some(c=>c.blendMode&&c.blendMode!=='normal'))throw Error('Restablece el modo de mezcla de los clips seleccionados antes de agrupar');
  const indices=video.map(c=>tracks.get(c.trackId).index),low=Math.min(...indices),high=Math.max(...indices);
  const target=p.tracks[high];
  if(!neutralTrack(target))throw Error('La pista de destino debe tener ganancia y panorama neutros');
  const startMs=Math.min(...clips.map(c=>c.startMs)),endMs=Math.max(...clips.map(end)),durationMs=endMs-startMs;
  const between=t=>t&&t.kind==='video'&&t.index>=low&&t.index<=high;
  if(p.clips.some(c=>!chosen.has(c.id)&&between(tracks.get(c.trackId))&&overlap(c.startMs,end(c),startMs,endMs))||
    (p.adjustments||[]).some(a=>a.enabled&&between(tracks.get(a.trackId))&&overlap(a.startMs,a.endMs,startMs,endMs)))
    throw Error('Hay clips o ajustes entre las capas seleccionadas. Inclúyelos o elige otras pistas');
  const relative=clips.map(c=>({...structuredClone(c),startMs:c.startMs-startMs}));
  const trackIds=new Set(relative.map(c=>c.trackId));
  return {startMs,durationMs,trackId:target.id,ids:[...chosen],clips:relative,tracks:p.tracks.filter(t=>trackIds.has(t.id)).map(t=>structuredClone(t))};
}
export function editCompoundDefinition(p,mediaId,changes) {
  const m=p.media.find(x=>x.id===mediaId),c=m?.compound;
  if(!c||!Array.isArray(changes)||!changes.length||changes.length>200||new Set(changes.map(x=>x?.id)).size!==changes.length)
    throw Error('Edición de compuesto inválida');
  const map=new Map();
  for(const change of changes) {
    const old=c.clips.find(x=>x.id===change?.id),s=change?.settings;
    if(!old||!s||typeof s!=='object'||Array.isArray(s)||!Object.keys(s).length||
      Object.keys(s).some(k=>!['startMs','inMs','outMs','volumePct','opacityPct'].includes(k))||
      Object.entries(s).some(([k,v])=>!Number.isSafeInteger(v)||v<0||k==='volumePct'&&v>200||k==='opacityPct'&&v>100))
      throw Error('Ajustes de compuesto inválidos');
    if((Object.hasOwn(s,'volumePct')&&old.volumeKeyframes?.length)||(Object.hasOwn(s,'opacityPct')&&old.opacityKeyframes?.length))
      throw Error('El ajuste está animado. Edítalo tras desagrupar.');
    if((Object.hasOwn(s,'inMs')||Object.hasOwn(s,'outMs'))&&
      ['keyframes','cropFrames','volumeKeyframes','duckKeyframes','opacityKeyframes','maskKeyframes','maskBoundsKeys','layerEffectKeys','audioMixKeys'].some(k=>old[k]?.length))
      throw Error('El clip tiene claves animadas. Recórtalo después de desagrupar.');
    map.set(old.id,{...old,...s});
  }
  const clips=c.clips.map(x=>map.get(x.id)||x),groups=new Map();
  for(const x of clips)if(x.linkId){if(!groups.has(x.linkId))groups.set(x.linkId,[]);groups.get(x.linkId).push(x);}
  for(const g of groups.values())if(g.length<2||g.some(x=>x.startMs!==g[0].startMs||Math.abs(end(x)-end(g[0]))>2))
    throw Error('Edita juntos los clips vinculados para mantener su sincronía');
  const compound={...c,clips};
  const next={...p,media:p.media.map(x=>x.id===mediaId?{...x,compound}:x)};
  if(!validCompoundLibrary(next))throw Error('Los clips deben quedar dentro de la duración del compuesto y del medio original');
  return compound;
}
export function unpackCompound(p,wrapper,makeId) {
  const m=p.media.find(x=>x.id===wrapper?.mediaId),c=m?.compound;
  if(c&&wrapper.trackId!==c.trackId)throw Error('Mueve el compuesto a su pista original antes de desagruparlo');
  if(!c||wrapper.trackId!==c.trackId||wrapper.inMs!==0||wrapper.outMs!==c.durationMs||
    JSON.stringify(clipDefaults(wrapper))!==JSON.stringify(clipDefaults({}))||
    ['keyframes','cropFrames','volumeKeyframes','duckKeyframes','maskKeyframes','maskBoundsKeys','layerEffectKeys'].some(k=>wrapper[k]?.length)||
    wrapper.linkId||wrapper.stabilizedId||wrapper.reverseSource||wrapper.backgroundSource||wrapper.subjectLink)
    throw Error('Restablece los ajustes y el recorte del compuesto antes de desagruparlo');
  const links=new Map(),restored=c.clips.map(x=>{
    const y={...structuredClone(x),id:makeId(),startMs:wrapper.startMs+x.startMs};
    if(x.linkId){if(!links.has(x.linkId))links.set(x.linkId,makeId());y.linkId=links.get(x.linkId);}
    return y;
  });
  for(const x of restored) {
    const t=p.tracks.find(t=>t.id===x.trackId);
    if(!t||t.locked||t.magnetic||p.clips.some(y=>y.id!==wrapper.id&&y.trackId===x.trackId&&overlap(x.startMs,end(x),y.startMs,end(y))))
      throw Error('Las pistas originales están bloqueadas u ocupadas');
    if((p.adjustments||[]).some(a=>a.trackId===x.trackId&&overlap(x.startMs,end(x),a.startMs,a.endMs)))throw Error('Una capa de ajuste ocupa la pista original');
  }
  return restored;
}
