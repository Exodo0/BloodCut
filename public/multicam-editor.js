import {planMulticam} from './multicam.js';
import {timeToSource,rateAtSource} from './retiming.js';

export function setupMulticam({getProject,getSelection,commit,prepare,status}) {
  const $=id=>document.getElementById('multicam-'+id),dialog=$('dialog');
  let ids=[],plan=null,cuts=[],players=[],pos=0,playing=false,frame=0,origin=0,originPos=0,syncBusy=false;
  const fmt=ms=>String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
  function update() {
    try {planMulticam(getProject(),getSelection());$('open').disabled=false;$('open').title='Montar ángulos sincronizados';}
    catch(e){$('open').disabled=true;$('open').title=e.message;}
    const p=getProject(),clips=getSelection().map(id=>p?.clips.find(c=>c.id===id));
    const tracks=clips.map(c=>p?.tracks.find(t=>t.id===c?.trackId));
    $('sync').disabled=syncBusy||clips.length<2||clips.length>4||new Set(tracks.map(t=>t?.id)).size!==clips.length||
      clips.some((c,i)=>!c||tracks[i]?.kind!=='video'||tracks[i].locked||tracks[i].hidden||tracks[i].magnetic||c.linkId||c.subjectLink||
        c.speedCurve?.length||(c.speedPct??100)!==100||!p.media.find(m=>m.id===c.mediaId)?.hasAudio);
  }
  function active() {return cuts.filter(c=>c.timeMs<=plan.start+pos).at(-1)?.clipId;}
  function stop() {
    playing=false;cancelAnimationFrame(frame);$('play').textContent='Reproducir';
    players.forEach(p=>p.video?.pause());
  }
  function sync(force=false) {
    $('position').value=String(pos);$('time').textContent=fmt(pos);
    for(const p of players) {
      p.button.setAttribute('aria-pressed',String(p.clip.id===active()));
      if(!p.video||p.video.readyState<1)continue;
      const source=timeToSource(p.clip,plan.start+pos-p.clip.startMs),at=(p.clip.inMs+source)/1000;
      if(force||Math.abs(p.video.currentTime-at)>.18)try{p.video.currentTime=at;}catch{}
      p.video.playbackRate=Math.max(.25,Math.min(4,rateAtSource(p.clip,source)));
      p.video.muted=p.clip.id!==$('audio').value;
      p.video.volume=Math.min(1,Math.max(0,(p.clip.volumePct??100)/100*Math.pow(10,(p.clip.gainDb??0)/20)));
    }
  }
  function tick(now) {
    if(!playing)return;
    pos=Math.min(plan.end-plan.start-1,Math.round(originPos+now-origin));sync();
    if(pos>=plan.end-plan.start-1){stop();return;}
    frame=requestAnimationFrame(tick);
  }
  function seek(value) {
    pos=Math.max(0,Math.min(plan.end-plan.start-1,Math.round(value)));
    if(playing){origin=performance.now();originPos=pos;}sync(true);
  }
  function list() {
    $('list').replaceChildren();
    cuts.forEach((c,i)=>{
      const row=document.createElement('div'),go=document.createElement('button');
      go.type='button';go.textContent=fmt(c.timeMs-plan.start)+' · Cámara '+(ids.indexOf(c.clipId)+1);
      go.onclick=()=>seek(c.timeMs-plan.start);row.append(go);
      if(i){const del=document.createElement('button');del.type='button';del.textContent='Quitar';
        del.onclick=()=>{cuts.splice(i,1);normalize();list();sync();};row.append(del);}
      $('list').append(row);
    });
  }
  function normalize() {cuts=cuts.filter((c,i)=>!i||c.clipId!==cuts[i-1].clipId);}
  function cut(id) {
    const timeMs=plan.start+pos;
    const next=cuts.filter(c=>c.timeMs!==timeMs);next.push({timeMs,clipId:id});next.sort((a,b)=>a.timeMs-b.timeMs);
    const previous=cuts;cuts=next;normalize();
    if(cuts.length>64){cuts=previous;$('error').textContent='Se admiten hasta 64 cortes.';return;}
    $('error').textContent='';list();sync();
  }
  $('open').onclick=()=>{
    const p=getProject();ids=getSelection();
    try{plan=planMulticam(p,ids);}catch(e){status(e.message);return;}
    prepare();pos=0;cuts=[{timeMs:plan.start,clipId:ids[0]}];players=[];
    $('angles').replaceChildren();$('audio').replaceChildren(new Option('Sin audio',''));
    ids.forEach((id,i)=>{
      const clip=p.clips.find(c=>c.id===id),media=p.media.find(m=>m.id===clip.mediaId);
      const button=document.createElement('button');button.type='button';button.className='multicam-angle';
      let video=null;
      if(media.hasImage){const img=document.createElement('img');img.src='/api/media/'+encodeURIComponent(media.id);img.alt='';button.append(img);}
      else {
        video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
        video.src='/api/media/'+encodeURIComponent(media.id);video.addEventListener('loadedmetadata',()=>{if(dialog.open)sync(true);});button.append(video);
      }
      const label=document.createElement('span');label.textContent=(i+1)+' · '+media.name;button.append(label);
      button.onclick=()=>cut(id);$('angles').append(button);players.push({clip,button,video});
      if(media.hasAudio&&!clip.muted&&video)$('audio').append(new Option('Cámara '+(i+1)+' · '+media.name,id));
    });
    if($('audio').options.length>1)$('audio').selectedIndex=1;
    $('position').max=String(plan.end-plan.start-1);$('error').textContent='';list();dialog.showModal();sync(true);
  };
  $('sync').onclick=async()=>{
    syncBusy=true;update();prepare();status('Analizando el audio de origen…');
    try {if(await commit('syncAudio',{clipIds:getSelection()}))status('Videos sincronizados por audio');}
    finally {syncBusy=false;update();}
  };
  $('position').oninput=()=>seek(+$('position').value);
  $('audio').onchange=()=>sync(true);
  $('play').onclick=()=>{
    if(playing){stop();return;}
    if(pos>=plan.end-plan.start-1)seek(0);
    playing=true;origin=performance.now();originPos=pos;$('play').textContent='Pausar';sync(true);
    players.forEach(p=>{if(p.video)void p.video.play().catch(()=>{});});frame=requestAnimationFrame(tick);
  };
  dialog.addEventListener('keydown',e=>{
    if(e.target.matches('input,select,textarea'))return;
    const n=Number(e.key);if(n>=1&&n<=ids.length&&Number.isInteger(n)){e.preventDefault();cut(ids[n-1]);}
  });
  $('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{stop();players.forEach(p=>{if(p.video){p.video.removeAttribute('src');p.video.load();}});players=[];$('angles').replaceChildren();});
  $('save').onclick=async()=>{
    stop();$('save').disabled=true;
    try {if(await commit('multicamCut',{clipIds:ids,cuts,audioClipId:$('audio').value||null}))dialog.close();
      else $('error').textContent='No se pudo aplicar el montaje. Revisa el estado del proyecto.';}
    finally {$('save').disabled=false;}
  };
  return {update};
}
