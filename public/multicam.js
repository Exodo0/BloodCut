import {duration} from './editing.js';
import {timeToSource} from './retiming.js';

// Plan hard cuts over the shared interval. Times are absolute timeline milliseconds.
export function planMulticam(p,clipIds,cuts=null,audioClipId=null) {
  if(!p||!Array.isArray(clipIds)||clipIds.length<2||clipIds.length>4||new Set(clipIds).size!==clipIds.length)
    throw Error('Selecciona de dos a cuatro videos sincronizados');
  const clips=clipIds.map(id=>p.clips.find(c=>c.id===id));
  const tracks=clips.map(c=>p.tracks.find(t=>t.id===c?.trackId));
  if(clips.some((c,i)=>!c||tracks[i]?.kind!=='video'||tracks[i].locked||tracks[i].hidden||tracks[i].muted||tracks[i].magnetic||
    !p.media.find(m=>m.id===c.mediaId)?.hasVideo||p.media.find(m=>m.id===c.mediaId)?.offline||c.linkId||c.subjectLink||
    c.fadeInMs||c.fadeOutMs||c.audioTailMs||p.clips.some(x=>x.subjectLink?.sourceClipId===c.id))||
    new Set(tracks.map(t=>t?.id)).size!==clips.length)
    throw Error('Usa videos sin vínculos ni fundidos, en pistas distintas, visibles y desbloqueadas');
  const start=Math.max(...clips.map(c=>c.startMs)),end=Math.min(...clips.map(c=>c.startMs+duration(c)));
  if(end<=start)throw Error('Los videos deben compartir un intervalo de tiempo');
  const target=tracks[0].id;
  const indices=tracks.map(t=>p.tracks.indexOf(t)),low=Math.min(...indices),high=Math.max(...indices);
  const between=id=>{const i=p.tracks.findIndex(t=>t.id===id);return i>=low&&i<=high&&p.tracks[i].kind==='video';};
  if(p.clips.some(c=>!clipIds.includes(c.id)&&between(c.trackId)&&c.startMs<end&&c.startMs+duration(c)>start)||
    (p.adjustments||[]).some(a=>a.enabled&&between(a.trackId)&&a.startMs<end&&a.endMs>start))
    throw Error('Hay otros clips o ajustes entre las pistas de los ángulos');
  if(audioClipId!=null) {
    const audio=clips.find(c=>c.id===audioClipId);
    if(!audio||audio.muted||!p.media.find(m=>m.id===audio.mediaId)?.hasAudio)throw Error('El audio maestro debe pertenecer a un ángulo con audio activo');
  }
  cuts??=[{timeMs:start,clipId:clipIds[0]}];
  if(!Array.isArray(cuts)||!cuts.length||cuts.length>64||cuts[0]?.timeMs!==start||
    cuts.some((x,i)=>!x||!clipIds.includes(x.clipId)||!Number.isSafeInteger(x.timeMs)||x.timeMs<start||x.timeMs>=end||
      (i>0&&(x.timeMs<=cuts[i-1].timeMs||x.clipId===cuts[i-1].clipId))))throw Error('Los cortes deben estar ordenados, comenzar al inicio y cambiar de ángulo');
  function part(c,a,b) {
    const finish=c.startMs+duration(c);
    const inMs=a===c.startMs?c.inMs:c.inMs+Math.round(timeToSource(c,a-c.startMs));
    const outMs=b===finish?c.outMs:c.inMs+Math.round(timeToSource(c,b-c.startMs));
    if(outMs<=inMs)throw Error('Un corte es demasiado corto para la velocidad del clip');
    return {clipId:c.id,startMs:a,inMs,outMs};
  }
  const outside=clips.flatMap(c=>[
    ...(c.startMs<start?[part(c,c.startMs,start)]:[]),
    ...(c.startMs+duration(c)>end?[part(c,end,c.startMs+duration(c))]:[])
  ]);
  const video=cuts.map((x,i)=>part(clips.find(c=>c.id===x.clipId),x.timeMs,cuts[i+1]?.timeMs??end));
  const audio=audioClipId==null?null:part(clips.find(c=>c.id===audioClipId),start,end);
  return {start,end,target,outside,video,audio};
}
