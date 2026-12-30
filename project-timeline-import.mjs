import {randomUUID} from 'node:crypto';
import {resolveCanvas} from './public/canvas-formats.js';
import {hasTrackSolo} from './public/track-audio.js';
import {validLutLibrary} from './public/color-luts.js';
import {validCompoundLibrary} from './public/compound-clips.js';
import {validWebVttBlocks} from './public/webvtt.js';
import {validSourceRanges} from './public/source-range.js';
import {validMediaLibrary} from './public/media-library-data.js';

// Import a snapshot into independent editable tracks. Media files remain shared.
export function importProjectTimeline(target,source,{startMs,allowCanvasMismatch=false},makeId=randomUUID) {
  if(!source||source.projectId===target.projectId||!Number.isSafeInteger(startMs)||startMs<0||
    typeof allowCanvasMismatch!=='boolean')throw Error('Proyecto o posición de importación inválidos');
  if(!source.clips.length&&!source.titles?.length&&!source.captions?.length&&!source.adjustments?.length)
    throw Error('El proyecto de origen no tiene montaje');
  if(hasTrackSolo(source.tracks)||hasTrackSolo(target.tracks))throw Error('Desactiva solo en ambos proyectos antes de importar');
  const a=resolveCanvas(target),b=resolveCanvas(source);
  if(!allowCanvasMismatch&&(a.width!==b.width||a.height!==b.height))throw Error('Los lienzos son distintos. Confirma la adaptación al lienzo actual.');
  if(!validCompoundLibrary(source)||!validLutLibrary(source.colorLuts))throw Error('El proyecto de origen contiene recursos inválidos');
  const copy=x=>structuredClone(x),ids=items=>new Map(items.map(x=>[x.id,makeId()]));
  const mediaIds=ids(source.media),trackIds=ids(source.tracks),clipIds=ids(source.clips),links=new Map();
  const lutIds=new Map(),luts=copy(target.colorLuts||[]);
  for(const lut of source.colorLuts||[]) {
    let match=luts.find(x=>x.size===lut.size&&x.data===lut.data);
    if(!match){match={...copy(lut),id:makeId()};luts.push(match);}
    lutIds.set(lut.id,match.id);
  }
  if(!validLutLibrary(luts))throw Error('La importación supera el límite de ocho LUT personalizadas');
  function ref(map,id,label) {
    if(id==null)return id;
    if(!map.has(id))throw Error('Referencia de '+label+' ausente en el origen');
    return map.get(id);
  }
  const mediaRef=id=>ref(mediaIds,id,'medio');
  function remapClip(c,localIds,localLinks) {
    const n={...copy(c),id:ref(localIds,c.id,'clip'),trackId:ref(trackIds,c.trackId,'pista'),mediaId:mediaRef(c.mediaId)};
    if(c.linkId){if(!localLinks.has(c.linkId))localLinks.set(c.linkId,makeId());n.linkId=localLinks.get(c.linkId);}
    if(c.stabilizedId)n.stabilizedId=mediaRef(c.stabilizedId);
    if(c.lutId&&!c.lutId.startsWith('builtin-'))n.lutId=ref(lutIds,c.lutId,'LUT');
    if(c.smoothMotion)n.smoothMotion={...n.smoothMotion,mediaId:mediaRef(c.smoothMotion.mediaId),sourceId:mediaRef(c.smoothMotion.sourceId)};
    if(c.reverseSource)n.reverseSource={...n.reverseSource,mediaId:mediaRef(c.reverseSource.mediaId),stabilizedId:mediaRef(c.reverseSource.stabilizedId)};
    if(c.backgroundSource)n.backgroundSource={...n.backgroundSource,mediaId:mediaRef(c.backgroundSource.mediaId)};
    if(c.subjectLink)n.subjectLink={...n.subjectLink,sourceClipId:ref(localIds,c.subjectLink.sourceClipId,'clip de seguimiento')};
    return n;
  }
  const media=source.media.map(m=>{
    const n={...copy(m),id:mediaIds.get(m.id),binId:null};
    if(m.derivedFrom&&m.derivedFrom!=='builtin')n.derivedFrom=mediaRef(m.derivedFrom);
    if(m.backgroundRemoval?.sourceId)n.backgroundRemoval={...n.backgroundRemoval,sourceId:mediaRef(m.backgroundRemoval.sourceId)};
    if(m.compound) {
      const c=m.compound,innerIds=ids(c.clips),innerLinks=new Map();
      n.compound={...n.compound,trackId:ref(trackIds,c.trackId,'pista'),
        tracks:c.tracks.map(t=>({...copy(t),id:ref(trackIds,t.id,'pista')})),
        clips:c.clips.map(x=>remapClip(x,innerIds,innerLinks))};
    }
    return n;
  });
  const shift=n=>{const v=n+startMs;if(!Number.isSafeInteger(v)||v<0)throw Error('Tiempo fuera de rango');return v;};
  const tracks=source.tracks.map(t=>({...copy(t),id:trackIds.get(t.id)}));
  const clips=source.clips.map(c=>({...remapClip(c,clipIds,links),startMs:shift(c.startMs)}));
  const timed=items=>(items||[]).map(x=>{
    const n={...copy(x),id:makeId(),startMs:shift(x.startMs),endMs:shift(x.endMs)};
    for(const key of ['motionRange','revealRange'])if(x[key])n[key]={startMs:shift(x[key].startMs),endMs:shift(x[key].endMs)};
    return n;
  });
  const adjustments=timed(source.adjustments).map(x=>({...x,trackId:ref(trackIds,x.trackId,'pista')}));
  const markers=(source.markers||[]).map(m=>({...copy(m),id:makeId(),timeMs:shift(m.timeMs)}));
  const blocks=[...new Set([...(target.webvttBlocks||[]),...(source.webvttBlocks||[])])];
  if(!validWebVttBlocks(blocks))throw Error('Demasiados bloques WebVTT');
  const ranges={...target.sourceRanges};
  for(const [id,r] of Object.entries(source.sourceRanges||{}))ranges[mediaRef(id)]=copy(r);
  const next={...target,media:[...target.media,...media],tracks:[...target.tracks,...tracks],clips:[...target.clips,...clips],
    titles:[...(target.titles||[]),...timed(source.titles)],captions:[...(target.captions||[]),...timed(source.captions)],
    adjustments:[...(target.adjustments||[]),...adjustments],markers:[...(target.markers||[]),...markers].sort((x,y)=>x.timeMs-y.timeMs),
    colorLuts:luts,sourceRanges:ranges,webvttBlocks:blocks};
  if(!validCompoundLibrary(next)||!validMediaLibrary(next)||!validSourceRanges(ranges,next.media))throw Error('Los recursos importados no son válidos');
  return next;
}
