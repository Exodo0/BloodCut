import {duration} from './editing.js';

export function validateMontageSources(project,config) {
  const {audioClipId,mediaIds,every=2,minShotMs=500}=config||{};
  const audio=project.clips.find(c=>c.id===audioClipId);
  const medium=project.media.find(m=>m.id===audio?.mediaId);
  if(!audio||!medium?.hasAudio||medium.offline||duration(audio)<=0||duration(audio)>600000)
    throw Error('Selecciona un clip de audio de hasta 10 minutos');
  if(!Array.isArray(mediaIds)||!mediaIds.length||mediaIds.length>100||new Set(mediaIds).size!==mediaIds.length)
    throw Error('Selecciona entre 1 y 100 medios visuales distintos');
  const sources=mediaIds.map(id=>project.media.find(m=>m.id===id));
  if(sources.some(m=>!m?.hasVideo||m.offline||!Number.isSafeInteger(m.durationMs)||m.durationMs<=0))
    throw Error('Hay medios visuales inválidos o desconectados');
  if(![1,2,4,8].includes(every)||!Number.isSafeInteger(minShotMs)||minShotMs<250||minShotMs>10000)
    throw Error('Intervalo de montaje inválido');
  return {audio,sources,every,minShotMs};
}
export function planBeatMontage(project,config) {
  const {audio,sources,every,minShotMs}=validateMontageSources(project,config);
  const startMs=audio.startMs,endMs=startMs+duration(audio),times=config.beatTimes;
  if(!Number.isSafeInteger(endMs)||!Array.isArray(times)||!times.length||times.length>1000||
    times.some((t,i)=>!Number.isSafeInteger(t)||t<startMs||t>=endMs||(i&&t<=times[i-1])))
    throw Error('Los pulsos deben estar ordenados dentro del clip de audio');
  const cuts=[startMs];
  for(let i=every-1;i<times.length;i+=every) {
    const t=times[i];
    if(t-cuts.at(-1)>=minShotMs&&endMs-t>=minShotMs)cuts.push(t);
  }
  if(cuts.length<2)throw Error('No hay suficientes pulsos para crear cortes con estos ajustes');
  cuts.push(endMs);
  if(cuts.length>301)throw Error('Hay demasiados cortes. Aumenta el intervalo entre pulsos.');
  const cursors=new Map(),shots=[];let sourceIndex=0;
  for(let i=0;i<cuts.length-1;i++) {
    let at=cuts[i],remaining=cuts[i+1]-at;
    while(remaining>0) {
      const m=sources[sourceIndex++%sources.length],length=m.hasImage?remaining:m.durationMs;
      let offset=m.hasImage?0:(cursors.get(m.id)||0)%length;
      if(length-offset<remaining&&length>=remaining)offset=0;
      const take=Math.min(remaining,length-offset);
      shots.push({mediaId:m.id,startMs:at,inMs:offset,outMs:offset+take,beatCut:at===cuts[i]});
      if(shots.length>600)throw Error('Los medios son demasiado cortos para este montaje');
      // Leave a gap in longer sources so repeated shots make visible cuts.
      cursors.set(m.id,offset+take+(length>=2*remaining&&take===remaining?remaining:0));
      at+=take;remaining-=take;
    }
  }
  return {startMs,endMs,cuts,shots};
}
