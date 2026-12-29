import {snapSourceTime,stepSourceTime,validSourceRange,sourceTimecode} from './source-range.js';

export function setupSourceEditor({getProject,getSelected,getPosition,prepare,insert,saveRange}) {
  const $=id=>document.getElementById(id),dialog=$('source-dialog'),seekBar=$('source-seek');
  let source=null,player=null,head=0,playback=null,raf=0,lastTick=0,lastSeek=0;
  const milliseconds=id=>Math.round(Number($(id).value)*1000);
  const range=()=>({inMs:milliseconds('source-in'),outMs:milliseconds('source-out')});
  function paint() {
    if(!source)return;
    seekBar.value=String(head);$('source-time').textContent=sourceTimecode(head);
    const {inMs,outMs}=range(),length=source.durationMs;
    const bar=$('source-range');
    bar.style.left=(100*Math.max(0,Math.min(length,inMs||0))/length)+'%';
    bar.style.width=(100*Math.max(0,Math.min(length,outMs||0)-Math.max(0,inMs||0))/length)+'%';
  }
  function validate() {
    const {inMs,outMs}=range(),dest=milliseconds('source-destination');
    const valid=validSourceRange({inMs,outMs},source)&&Number.isSafeInteger(dest)&&dest>=0&&!!$('source-track').value;
    $('source-insert').disabled=$('source-overwrite').disabled=!valid;
    $('source-play-range').disabled=!validSourceRange({inMs,outMs},source)||!!source?.hasImage;
    $('source-save-range').disabled=!validSourceRange({inMs,outMs},source);
    $('source-status').textContent=valid?'Duración · '+((outMs-inMs)/1000).toFixed(3)+' s':'Revisa el rango, la posición y la pista de destino.';
    paint();return valid;
  }
  function updatePatch() {
    const project=getProject(),track=project.tracks.find(t=>t.id===$('source-track').value);
    const label=$('source-audio-patch-label'),select=$('source-audio-patch'),previous=select.value;
    label.hidden=!(source?.hasAudio&&track?.kind==='video');
    select.replaceChildren();
    if(label.hidden)return;
    const integrated=document.createElement('option');integrated.value='';integrated.textContent='Integrado en el video';select.append(integrated);
    for(const t of project.tracks.filter(t=>t.kind==='audio'&&!t.locked)) {
      const option=document.createElement('option');option.value=t.id;option.textContent=t.name;select.append(option);
    }
    if([...select.options].some(o=>o.value===previous))select.value=previous;
  }
  function seek(ms) {
    if(!source)return;
    head=Math.max(0,Math.min(source.durationMs,Math.round(ms)));
    if(player&&!source.hasImage&&Number.isFinite(player.duration)) {
      try{player.currentTime=Math.min(head/1000,player.duration);}catch{}
    }
    paint();
  }
  function stop() {
    if(raf)cancelAnimationFrame(raf);raf=0;playback=null;
    player?.pause?.();$('source-play').textContent='Reproducir';
  }
  function tick(now) {
    if(!playback||!source)return;
    const bounds=playback.range?range():{inMs:0,outMs:source.durationMs};
    if(playback.direction>0&&player.readyState<2){raf=requestAnimationFrame(tick);return;}
    if(playback.direction<0) {
      if(!lastTick)lastTick=now;
      head=Math.max(0,head-(now-lastTick)*playback.rate);lastTick=now;
      if(now-lastSeek>=32){seek(head);lastSeek=now;}
    } else {
      head=Math.round((player.currentTime||0)*1000);paint();
    }
    const finished=playback.direction<0?head<=bounds.inMs:head>=bounds.outMs||player.ended;
    if(finished) {
      if($('source-loop').checked&&playback.range) {
        seek(playback.direction<0?bounds.outMs:bounds.inMs);
        if(playback.direction>0)void player.play().catch(stop);
      } else {const end=playback.direction<0?bounds.inMs:bounds.outMs;stop();seek(end);return;}
    }
    raf=requestAnimationFrame(tick);
  }
  function play(direction=1,rate=1,selection=false) {
    if(!source||source.hasImage||!player)return;
    stop();
    const bounds=selection?range():{inMs:0,outMs:source.durationMs};
    if(selection&&!validSourceRange(bounds,source))return;
    if(head<bounds.inMs||head>=bounds.outMs||(direction<0&&head<=bounds.inMs))
      seek(direction<0?bounds.outMs:bounds.inMs);
    playback={direction,rate,range:selection};lastTick=0;lastSeek=0;
    $('source-play').textContent='Pausar';
    if(direction>0){player.playbackRate=rate;void player.play().catch(()=>{if(playback)stop();});}
    raf=requestAnimationFrame(tick);
  }
  function toggle() {if(playback)stop();else play();}
  function mark(which) {
    if(!source||source.hasImage)return;
    stop();const at=snapSourceTime(head,source),r=range();
    if(which==='in') {
      r.inMs=Math.min(at,stepSourceTime(source.durationMs,-1,source));
      if(r.outMs<=r.inMs)r.outMs=Math.min(source.durationMs,stepSourceTime(r.inMs,1,source));
    } else {
      r.outMs=Math.max(at,stepSourceTime(0,1,source));
      if(r.inMs>=r.outMs)r.inMs=stepSourceTime(r.outMs,-1,source);
    }
    $('source-in').value=String(r.inMs/1000);$('source-out').value=String(r.outMs/1000);validate();
  }
  function frameStep(frames) {if(!source||source.hasImage)return;stop();seek(stepSourceTime(head,frames,source));}
  function open(m) {
    source=m;prepare();$('source-name').textContent=m.name;head=0;
    const box=$('source-preview');box.replaceChildren();
    player=document.createElement(m.hasImage?'img':m.hasVideo?'video':'audio');
    if(!m.hasImage){
      player.playsInline=true;player.preload='metadata';
      player.addEventListener('loadedmetadata',()=>{if(source?.id===m.id)seek(head);});
    }
    player.src='/api/media/'+encodeURIComponent(m.id);box.append(player);
    if(!m.hasVideo&&!m.hasImage){const label=document.createElement('span');label.textContent='Audio · '+m.name;box.append(label);}
    const ranges=getProject().sourceRanges||{};
    const saved=Object.hasOwn(ranges,m.id)&&validSourceRange(ranges[m.id],m)?ranges[m.id]:null;
    const initial=saved||{inMs:0,outMs:m.hasImage?Math.min(5000,m.durationMs):m.durationMs};
    $('source-in').value=String(initial.inMs/1000);$('source-out').value=String(initial.outMs/1000);
    $('source-destination').value=String(Math.round(getPosition())/1000);
    seekBar.max=String(m.durationMs);seekBar.disabled=!!m.hasImage;
    for(const id of ['source-mark-in','source-mark-out','source-prev','source-next','source-play'])$(id).disabled=!!m.hasImage;
    $('source-loop').checked=false;
    const tracks=getProject().tracks.filter(t=>!t.locked&&(t.kind==='video'?m.hasVideo:m.hasAudio)),select=$('source-track');select.replaceChildren();
    for(const t of tracks){const option=document.createElement('option');option.value=t.id;option.textContent=t.name;select.append(option);}
    const selected=getSelected();if(tracks.some(t=>t.id===selected?.trackId))select.value=selected.trackId;
    $('source-audio-patch').value='';updatePatch();seek(initial.inMs);validate();dialog.showModal();
  }
  $('source-mark-in').onclick=()=>mark('in');$('source-mark-out').onclick=()=>mark('out');
  $('source-prev').onclick=()=>frameStep(-1);$('source-next').onclick=()=>frameStep(1);
  $('source-play').onclick=toggle;$('source-play-range').onclick=()=>play(1,1,true);
  seekBar.oninput=()=>{stop();seek(Number(seekBar.value));};
  $('source-clear-range').onclick=()=>{if(!source)return;stop();$('source-in').value='0';$('source-out').value=String((source.hasImage?Math.min(5000,source.durationMs):source.durationMs)/1000);validate();};
  $('source-use-playhead').onclick=()=>{$('source-destination').value=String(Math.round(getPosition())/1000);validate();};
  $('source-save-range').onclick=async()=>{
    if(source&&validSourceRange(range(),source)&&await saveRange(source.id,range()))
      $('source-status').textContent='Rango guardado en el proyecto.';
  };
  for(const id of ['source-in','source-out','source-destination'])$(id).oninput=validate;
  $('source-track').onchange=()=>{updatePatch();validate();};
  dialog.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input:not(#source-seek),select,textarea'))return;
    const key=e.key.toLowerCase();
    if(!['i','o','j','k','l',' ','arrowleft','arrowright'].includes(key))return;
    if(key===' '&&e.target.closest?.('button'))return;
    e.preventDefault();e.stopPropagation();
    if(key==='i'||key==='o'){if(!e.repeat)mark(key==='i'?'in':'out');}
    else if(key==='arrowleft'||key==='arrowright')frameStep((key==='arrowleft'?-1:1)*(e.shiftKey?10:1));
    else if(!e.repeat) {
      if(key===' ')toggle();
      else if(key==='k')stop();
      else {const direction=key==='j'?-1:1,rate=playback?.direction===direction?Math.min(4,playback.rate*2):1;play(direction,rate);}
    }
  });
  for(const [id,mode] of [['source-insert','insert'],['source-overwrite','overwrite']])$(id).onclick=async()=>{
    if(!validate())return;
    stop();
    const audioTrackId=!$('source-audio-patch-label').hidden&&$('source-audio-patch').value||undefined;
    if(await insert({mediaId:source.id,trackId:$('source-track').value,audioTrackId,startMs:milliseconds('source-destination'),...range(),mode}))close();
  };
  function cleanup() {stop();player?.removeAttribute('src');player?.load?.();$('source-preview').replaceChildren();player=null;source=null;}
  function close() {cleanup();dialog.close();}
  $('source-close').onclick=close;
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('close',()=>{if(!dialog.open&&source)cleanup();});
  return open;
}
