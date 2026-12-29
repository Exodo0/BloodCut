import {canvases,looks,speed,duration,clipDefaults,fadeLevel} from './editing.js';
import {drawKeyed} from './chroma.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
let token = '', project = null, selected = null, position = 0, playing = false;
let lastTick = 0, frame = 0, job = null, poll = null;
let editingCaption = null;
let editingTitle = null, titleSignature = '';
let editingKeyClip = null, editingKeyTime = null;
let audioContext = null;
const videos = new Map();
const audio = new Map();
const waveforms = new Map();
const uid = () => crypto.randomUUID();
const status = message => { $('status').textContent = message; };
const seconds = ms => (ms / 1000).toFixed(3);
function clock(ms) {
  ms = Math.max(0, Math.round(ms));
  return String(Math.floor(ms / 60000)).padStart(2,'0') + ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2,'0') + '.' + String(ms % 1000).padStart(3,'0');
}
async function api(url, options = {}) {
  const headers = {'x-bloodcut-token':token, ...(options.headers || {})};
  let response = await fetch(url, {...options, headers});
  if(response.status===403&&url!=='/api/session') {
    token=(await (await fetch('/api/session')).json()).token;
    headers['x-bloodcut-token']=token;response=await fetch(url,{...options,headers});
  }
  const value = await response.json();
  if (!response.ok) throw Error(value.error || 'Error de conexión');
  return value;
}
const fail = e => status(e.message || String(e));
const total = () => Math.max(0, ...(project?.clips || []).map(c => c.startMs + duration(c)),
  ...(project?.captions || []).map(c => c.endMs), ...(project?.titles || []).map(c=>c.endMs));
function snapTime(at,ignore,disabled=false) {
  if(disabled||!$('snap').checked)return Math.max(0,at);
  const points=[0,position,...project.clips.filter(c=>c.id!==ignore).flatMap(c=>[c.startMs,c.startMs+duration(c)])];
  const nearest=points.reduce((a,b)=>Math.abs(b-at)<Math.abs(a-at)?b:a);
  return Math.max(0,Math.round(Math.abs(nearest-at)<=100?nearest:at));
}
function trimHandle(clip,c,lane,scale,side) {
  const handle=el('span','trim-handle trim-'+side);
  handle.title=side==='left'?'Recortar inicio':'Recortar final';
  handle.addEventListener('click',e=>e.stopPropagation());
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();handle.setPointerCapture(e.pointerId);
    let edit=null;
    const move=ev=>{
      const rect=lane.getBoundingClientRect();
      const at=snapTime(Math.round((ev.clientX-rect.left)/rect.width*scale),c.id,ev.altKey);
      const rate=speed(c),max=media(c.mediaId).durationMs;
      if(side==='left') {
        const min=Math.max(0,c.inMs-Math.floor(c.startMs*rate));
        const inMs=Math.max(min,Math.min(c.outMs-1,c.inMs+Math.round((at-c.startMs)*rate)));
        const startMs=Math.max(0,c.startMs+Math.round((inMs-c.inMs)/rate));
        edit={inMs,outMs:c.outMs,startMs};
      } else {
        const outMs=Math.max(c.inMs+1,Math.min(max,c.inMs+Math.round((at-c.startMs)*rate)));
        edit={inMs:c.inMs,outMs,startMs:c.startMs};
      }
      clip.style.setProperty('--clip-start',edit.startMs/scale*100+'%');
      clip.style.setProperty('--clip-width',duration({...c,...edit})/scale*100+'%');
    };
    const finish=ev=>{
      handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);
      if(edit&&(edit.inMs!==c.inMs||edit.outMs!==c.outMs||edit.startMs!==c.startMs))
        command('trim',{clipId:c.id,...edit});
      else renderTracks();
    };
    const cancel=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);renderTracks();};
    handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',cancel);
  });
  return handle;
}
const media = id => project.media.find(m => m.id === id);
async function refresh() {
  project = await api('/api/state');
  if (selected && !project.clips.some(c => c.id === selected)) selected = null;
  position = Math.min(position, total());
  render();
}
async function command(type, args = {}) {
  try {
    project = await api('/api/command', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({type, expectedRevision:project.revision, ...args})});
    if (selected && !project.clips.some(c => c.id === selected)) selected = null;
    render(); status('Cambios guardados');
    return true;
  } catch (e) { fail(e); await refresh().catch(fail); return false; }
}
function renderMedia() {
  const list = $('media-list'); list.replaceChildren();
  if (!project.media.length) { list.append(el('div','empty','Tu biblioteca está vacía. Importa un archivo de video o audio.')); return; }
  for (const m of project.media) {
    const item = el('div','media-item'); item.draggable = true;
    item.addEventListener('dragstart', e => e.dataTransfer.setData('application/bloodcut-media', m.id));
    const icon = m.hasVideo ? el('img') : el('span','muted','♫');
    if(m.hasVideo){icon.src='/api/thumbnail/'+encodeURIComponent(m.id);icon.alt='';icon.loading='lazy';}
    const info = el('div'); info.style.flex = '1';
    info.append(el('div','',m.name), el('small','muted',m.hasImage?'Imagen':clock(m.durationMs)));
    const add = el('button','','＋'); add.title = 'Añadir a la línea de tiempo';
    add.addEventListener('click', () => addMedia(m.id).catch(fail));
    item.append(icon, info, add); list.append(item);
  }
}
async function addMedia(id, trackId, startMs) {
  const m = media(id); if (!m) return;
  const track = project.tracks.find(t => t.id === trackId) ||
    project.tracks.find(t => t.kind === (m.hasVideo ? 'video' : 'audio'));
  if (!track) throw Error('No hay una pista compatible');
  if ((track.kind === 'video' && !m.hasVideo) || (track.kind === 'audio' && !m.hasAudio))
    throw Error('El medio no es compatible con esta pista');
  const end = Math.max(0, ...project.clips.filter(c => c.trackId === track.id).map(c => c.startMs + duration(c)));
  const clip = {id:uid(), mediaId:id, trackId:track.id, startMs:startMs == null ? end : startMs, inMs:0, outMs:m.hasImage?5000:m.durationMs};
  if (await command('addClip',{clip})) { selected = clip.id; position = clip.startMs; render(); }
}
function renderTracks() {
  const container = $('tracks'); container.replaceChildren();
  const scale = Math.max(10000,total() * 1.08);
  const ruler=$('ruler');ruler.replaceChildren();
  for(let i=0;i<=5;i++) {
    const tick=el('span','ruler-tick',clock(scale*i/5).slice(0,5));
    tick.style.left=(i*20)+'%';ruler.append(tick);
  }
  ruler.onclick=e=>seek(Math.round((e.clientX-ruler.getBoundingClientRect().left)/ruler.clientWidth*scale));
  for (const t of project.tracks) {
    const row = el('div','track'), label = el('div','track-label'), lane = el('div','track-lane');
    const controls=el('div','track-controls');
    const mute=el('button','track-toggle',t.muted?'M●':'M');
    mute.title=t.muted?'Activar audio de pista':'Silenciar pista';
    mute.setAttribute('aria-pressed',String(!!t.muted));
    mute.onclick=()=>command('setTrack',{trackId:t.id,muted:!t.muted,hidden:!!t.hidden});
    const hide=el('button','track-toggle',t.hidden?'○':'◉');
    hide.title=t.hidden?'Mostrar pista':'Ocultar pista';
    hide.setAttribute('aria-pressed',String(!!t.hidden));
    hide.onclick=()=>command('setTrack',{trackId:t.id,muted:!!t.muted,hidden:!t.hidden});
    controls.append(mute,hide);label.append(el('span','',t.name),controls);
    const head = el('div','playhead'); head.style.setProperty('--playhead',position / scale * 100 + '%'); lane.append(head);
    lane.addEventListener('click', e => {
      if (e.target !== lane) return;
      seek(Math.round((e.clientX - lane.getBoundingClientRect().left) / lane.clientWidth * scale));
    });
    lane.addEventListener('dragover', e => e.preventDefault());
    lane.addEventListener('drop', e => {
      e.preventDefault();
      const raw = Math.round((e.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*scale);
      const mid = e.dataTransfer.getData('application/bloodcut-media');
      const cid = e.dataTransfer.getData('application/bloodcut-clip');
      const offset=Number(e.dataTransfer.getData('application/bloodcut-offset')||0);
      const at=snapTime(raw-offset,cid,e.altKey);
      if (mid) addMedia(mid,t.id,at).catch(fail);
      else if (cid) command('move',{clipId:cid,trackId:t.id,startMs:at});
    });
    for (const c of project.clips.filter(c => c.trackId === t.id)) {
      const clip = el('div','clip' + (c.id === selected ? ' selected' : ''));
      const medium=media(c.mediaId);
      if(medium?.hasAudio) {
        const canvas=el('canvas','clip-wave');canvas.width=512;canvas.height=30;clip.append(canvas);
        if(!waveforms.has(medium.id))waveforms.set(medium.id,api('/api/waveform/'+medium.id).catch(()=>null));
        waveforms.get(medium.id).then(bins=>{
          if(!bins||!canvas.isConnected)return;
          const ctx=canvas.getContext('2d'),peak=Math.max(.001,...bins);
          ctx.clearRect(0,0,512,30);ctx.fillStyle='#ffffff70';
          for(let i=0;i<512;i++) {
            const at=c.inMs+(c.outMs-c.inMs)*i/512;
            const value=bins[Math.min(bins.length-1,Math.floor(at/medium.durationMs*bins.length))]||0;
            const h=Math.max(1,value/peak*28);ctx.fillRect(i,(30-h)/2,1,h);
          }
        });
      }
      clip.append(el('span','clip-name',medium?.name||'Clip'));
      clip.append(trimHandle(clip,c,lane,scale,'left'),trimHandle(clip,c,lane,scale,'right'));
      clip.style.setProperty('--clip-start',c.startMs / scale * 100 + '%');
      clip.style.setProperty('--clip-width',duration(c) / scale * 100 + '%');
      if(speed(c)!==1)clip.title='Velocidad '+(c.speedPct||100)+'%';
      clip.draggable = true; clip.tabIndex = 0; clip.setAttribute('role','button');
      clip.addEventListener('dragstart', e => {
        e.dataTransfer.setData('application/bloodcut-clip',c.id);
        e.dataTransfer.setData('application/bloodcut-offset',String(Math.round((e.clientX-clip.getBoundingClientRect().left)/lane.clientWidth*scale)));
      });
      const select = e => { e.stopPropagation(); selected = c.id; seek(c.startMs); render(); };
      clip.addEventListener('click',select);
      clip.addEventListener('keydown',e => {if (e.key === 'Enter') select(e);});
      lane.append(clip);
    }
    row.append(label,lane); container.append(row);
  }
  $('caption-track').replaceChildren();
  if (project.captions?.length) {
    const row = el('div','track'), label = el('div','track-label','Texto'), lane = el('div','track-lane');
    for (const c of project.captions) {
      const clip = el('div','clip',c.text);
      clip.style.setProperty('--clip-start',c.startMs / scale * 100 + '%');
      clip.style.setProperty('--clip-width',(c.endMs-c.startMs) / scale * 100 + '%');
      clip.addEventListener('click',() => seek(c.startMs)); lane.append(clip);
    }
    row.append(label,lane); $('caption-track').append(row);
  }
  const titleTrack=$('title-track');titleTrack.replaceChildren();
  if(project.titles?.length) {
    const row=el('div','track'),label=el('div','track-label','Títulos'),lane=el('div','track-lane');
    for(const t of project.titles) {
      const block=el('div','clip title-clip',t.text);
      block.style.setProperty('--clip-start',t.startMs/scale*100+'%');
      block.style.setProperty('--clip-width',(t.endMs-t.startMs)/scale*100+'%');
      block.onclick=()=>{seek(t.startMs);editTitle(t);};lane.append(block);
    }
    row.append(label,lane);titleTrack.append(row);
  }
}
function editTitle(t) {
  editingTitle=t.id;$('title-details').open=true;
  for(const [id,value] of Object.entries({'title-text':t.text,'title-start':seconds(t.startMs),'title-end':seconds(t.endMs),
    'title-size':t.size,'title-x':t.x,'title-y':t.y,'title-color':t.color}))$(id).value=value;
  $('title-box').checked=t.box;$('title-submit').textContent='Guardar título';$('title-reset').hidden=false;
  $('title-text').focus();
}
function fillKeyframe(k) {
  $('key-time').value=seconds(k.timeMs);$('key-scale').value=k.scale;$('key-x').value=k.x;$('key-y').value=k.y;
}
function renderInspector() {
  const c = project.clips.find(c => c.id === selected);
  $('selection').hidden = !!c; $('trim-form').hidden = !c;
  $('transform-form').hidden = !c;
  $('effects-form').hidden = !c;
  $('transition-form').hidden = !c || project.tracks.find(t=>t.id===c.trackId)?.kind!=='video';
  $('split').disabled = !c; $('delete').disabled = !c;
  $('duplicate').disabled = !c;
  $('ripple-delete').disabled = !c;
  if (c) {
    $('in-ms').value = seconds(c.inMs); $('out-ms').value = seconds(c.outMs); $('start-ms').value = seconds(c.startMs);
    const s=clipDefaults(c);
    $('speed-pct').value=s.speedPct;$('volume-pct').value=s.volumePct;$('clip-muted').checked=s.muted;
    $('clip-look').value=s.look;$('fade-in').value=seconds(s.fadeInMs);$('fade-out').value=seconds(s.fadeOutMs);
    $('audio-tail').value=seconds(s.audioTailMs);
    $('key-color').value=s.keyColor;$('key-similarity').value=s.keySimilarity;$('key-blend').value=s.keyBlend;
    $('clip-fit').value=s.fit;
  }
  if(editingKeyClip!==c?.id){editingKeyClip=c?.id||null;editingKeyTime=null;}
  const keyList=$('keyframe-list');keyList.replaceChildren();
  for(const k of [...(c?.keyframes||[])].sort((a,b)=>a.timeMs-b.timeMs)) {
    const row=el('div','media-item'),label=el('span','',seconds(k.timeMs)+' s · '+k.scale.toFixed(2)+'×');
    const edit=el('button','','✎');edit.type='button';edit.title='Editar fotograma';
    edit.onclick=()=>{editingKeyTime=k.timeMs;fillKeyframe(k);};
    const del=el('button','','×');del.type='button';del.title='Eliminar fotograma';
    del.onclick=()=>{editingKeyTime=null;command('setTransform',{clipId:c.id,keyframes:c.keyframes.filter(x=>x.timeMs!==k.timeMs)});};
    row.append(label,edit,del);keyList.append(row);
  }
  const box = $('captions'); box.replaceChildren();
  const titleList=$('title-list');titleList.replaceChildren();
  for(const t of project.titles||[]) {
    const row=el('div','media-item'),label=el('div','',clock(t.startMs)+' · '+t.text);
    const edit=el('button','','✎');edit.title='Editar título';edit.onclick=()=>editTitle(t);
    const del=el('button','','×');del.title='Eliminar título';del.onclick=()=>command('deleteTitle',{id:t.id});
    row.append(label,edit,del);titleList.append(row);
  }
  for (const cap of project.captions || []) {
    const row = el('div','media-item'); const label = el('div','',clock(cap.startMs) + ' · ' + cap.text);
    const del = el('button','','×'); del.title = 'Eliminar subtítulo';
    del.addEventListener('click',() => command('deleteCaption',{id:cap.id}));
    const edit = el('button','','✎'); edit.title = 'Editar subtítulo';
    edit.addEventListener('click',() => {
      editingCaption = cap.id; $('caption-text').value = cap.text;
      $('caption-style').value = cap.style || 'classic';
      $('caption-start').value = seconds(cap.startMs); $('caption-end').value = seconds(cap.endMs);
      $('caption-submit').textContent = 'Guardar subtítulo'; $('caption-reset').hidden = false;
    });
    row.append(label,edit,del); box.append(row);
  }
}
function syncMedia() {
  if (!project) return;
  const track = c => project.tracks.find(t => t.id === c.trackId);
  const active = project.clips.filter(c => !track(c)?.hidden && position >= c.startMs && position < c.startMs+duration(c));
  const visible = active.filter(c => track(c)?.kind === 'video' && media(c.mediaId)?.hasVideo)
    .sort((a,b)=>project.tracks.findIndex(t=>t.id===a.trackId)-project.tracks.findIndex(t=>t.id===b.trackId)||a.startMs-b.startMs);
  const wantedVideos=new Set();
  for(const [index,c] of visible.entries()) {
    wantedVideos.add(c.id);
    if(!videos.has(c.id)) {
      const layer=el('div','preview-layer'),video=el(media(c.mediaId)?.hasImage?'img':'video');
      if(video.tagName==='VIDEO'){video.playsInline=true;video.muted=true;video.preload='auto';}
      video.src='/api/media/'+c.mediaId;
      const entry={layer,video,mediaId:c.mediaId,canvas:null};
      const repaint=()=>{const clip=project?.clips.find(x=>x.id===c.id);if(entry.canvas&&clip)drawKeyed(entry.canvas,video,clip.keyColor,clip.keySimilarity??20,clip.keyBlend??10,clip.fit);};
      video.addEventListener('loadeddata',repaint);video.addEventListener('seeked',repaint);video.addEventListener('load',repaint);
      layer.append(video);$('preview-layers').append(layer);videos.set(c.id,entry);
    }
    const entry=videos.get(c.id),{layer,video}=entry;
    if(entry.mediaId!==c.mediaId){entry.mediaId=c.mediaId;video.src='/api/media/'+c.mediaId;}
    layer.style.zIndex=String(index);
    const keys=(c.keyframes||[]).slice().sort((a,b)=>a.timeMs-b.timeMs);
    const elapsed=position-c.startMs;
    const before=keys.filter(k=>k.timeMs<=elapsed).at(-1) || keys[0];
    const after=keys.find(k=>k.timeMs>elapsed) || before;
    if(before && after) {
      const ratio=after.timeMs===before.timeMs?0:Math.max(0,Math.min(1,(elapsed-before.timeMs)/(after.timeMs-before.timeMs)));
      const mix=(a,b)=>a+(b-a)*ratio;
      layer.style.transform='translate('+mix(before.x,after.x)*100+'%, '+mix(before.y,after.y)*100+'%) scale('+mix(before.scale,after.scale)+')';
    } else layer.style.transform='';
    layer.style.opacity=String(fadeLevel(c,elapsed));
    const look=looks[c.look||'normal']?.css||'none';
    video.style.objectFit=c.fit||'contain';
    if(c.keyColor&&c.keyColor!=='none') {
      if(!entry.canvas){entry.canvas=el('canvas','keyed-preview');layer.append(entry.canvas);}
      video.style.visibility='hidden';entry.canvas.style.filter=look;
      drawKeyed(entry.canvas,video,c.keyColor,c.keySimilarity??20,c.keyBlend??10,c.fit);
    } else {
      entry.canvas?.remove();entry.canvas=null;video.style.visibility='';video.style.filter=look;
    }
    if(video.tagName==='VIDEO') {
      video.playbackRate=speed(c);
      const target = (elapsed*speed(c) + c.inMs) / 1000;
      if (Math.abs(video.currentTime-target) > .14) {try {video.currentTime=target;} catch {}}
      if (playing && video.paused) video.play().catch(() => {});
      if (!playing && !video.paused) video.pause();
    }
  }
  for(const [id,{layer,video}] of videos)if(!wantedVideos.has(id)){if(video.tagName==='VIDEO')video.pause();layer.remove();videos.delete(id);}
  $('preview-empty').hidden=!!visible.length;
  const wanted = new Set();
  for (const c of active) {
    if (!media(c.mediaId)?.hasAudio || c.muted || track(c)?.muted || c.volumePct===0) continue;
    wanted.add(c.id);
    if (!audio.has(c.id)) {
      const element=new Audio('/api/media/'+c.mediaId);
      let gain=null;
      if(audioContext){try {gain=audioContext.createGain();audioContext.createMediaElementSource(element).connect(gain);gain.connect(audioContext.destination);} catch {}}
      audio.set(c.id,{element,gain});
    }
    const {element:a,gain} = audio.get(c.id), elapsed=position-c.startMs;
    const target = (elapsed*speed(c)+c.inMs)/1000;
    const level=(c.volumePct??100)/100*fadeLevel(c,elapsed,true);
    if(gain)gain.gain.value=level;else a.volume=Math.min(1,level);
    a.playbackRate=speed(c);
    if (Math.abs(a.currentTime-target) > .15) {try {a.currentTime=target;} catch {}}
    if (playing && a.paused) a.play().catch(() => {});
    if (!playing && !a.paused) a.pause();
  }
  for (const [id,{element:a,gain}] of audio) if (!wanted.has(id)) {a.pause();gain?.disconnect();audio.delete(id);}
  const caps = (project.captions || []).filter(c => position >= c.startMs && position < c.endMs);
  const titles=(project.titles||[]).filter(t=>position>=t.startMs&&position<t.endMs);
  const signature=JSON.stringify([titles,project.canvas]);
  if(signature!==titleSignature) {
    titleSignature=signature;$('preview-titles').replaceChildren();
    for(const t of titles) {
      const node=el('div','preview-title',t.text);
      node.style.left=t.x*100+'%';node.style.top=t.y*100+'%';
      node.style.fontSize=t.size/10.8+'cqw';
      node.style.color=({coral:'#ff806e'})[t.color]||t.color;
      if(t.box)node.classList.add('title-box');
      $('preview-titles').append(node);
    }
  }
  $('preview-caption').textContent = caps.map(c => c.text).join('\n');
  $('preview-caption').style.color = caps[0]?.style === 'highlight' ? 'yellow' : 'white';
  $('preview-caption').style.fontSize = caps[0]?.style === 'bold' ? 'clamp(20px,2.4vw,38px)' : 'clamp(16px,2vw,32px)';
  $('preview-caption').style.whiteSpace = 'pre-line';
  $('preview-caption').hidden = !caps.length;
  $('seek').max = Math.max(1,total()); $('seek').value = position; $('time').textContent = clock(position);
  const scale = Math.max(10000,total()*1.08);
  document.querySelectorAll('.playhead').forEach(h => h.style.setProperty('--playhead',position/scale*100+'%'));
}
function seek(ms) {position = Math.max(0,Math.min(total(),ms)); syncMedia();}
function stop() {playing=false; cancelAnimationFrame(frame); $('play').textContent='▶'; syncMedia();}
function tick(now) {
  if (!playing) return;
  position += Math.min(100,now-lastTick); lastTick=now;
  if (position >= total()) {position=total(); stop(); return;}
  syncMedia(); frame=requestAnimationFrame(tick);
}
function render() {
  if (!project) return;
  const canvas=canvases[project.canvas]||canvases.vertical;
  $('canvas-select').value=project.canvas||'vertical';
  document.querySelector('.preview-frame').style.aspectRatio=canvas.width+' / '+canvas.height;
  $('revision').textContent = 'Proyecto local · r' + project.revision;
  $('export').disabled = !project.clips.length || !!job;
  renderMedia();renderTracks();renderInspector();syncMedia();
}
$('import').onclick = () => $('files').click();
$('files').onchange = async e => {
  try {
    for (const file of e.target.files) {
      status('Importando ' + file.name + '…');
      await api('/api/import?name='+encodeURIComponent(file.name),{method:'POST',body:file});
    }
    await refresh(); status('Medios importados');
  } catch(e) {fail(e); await refresh().catch(fail);}
  $('files').value='';
};
$('play').onclick = () => {
  if (playing) return stop();
  if (!total()) return;
  if(!audioContext && window.AudioContext) {
    try {
      audioContext=new AudioContext();
      for(const {element,gain} of audio.values()){element.pause();gain?.disconnect();}
      audio.clear();
    } catch {}
  }
  audioContext?.resume().catch(()=>{});
  if (position >= total()) position=0;
  playing=true; lastTick=performance.now(); $('play').textContent='Ⅱ'; syncMedia(); frame=requestAnimationFrame(tick);
};
$('seek').oninput = e => seek(+e.target.value);
$('undo').onclick = () => command('undo');
$('redo').onclick = () => command('redo');
$('canvas-select').onchange = e => command('setCanvas',{canvas:e.target.value});
$('new-project').onclick = () => {if(confirm('¿Crear un proyecto vacío? Puedes deshacer este cambio.')) command('newProject');};
$('open-project').onclick = () => $('project-file').click();
$('project-file').onchange = async e => {
  try {const file=e.target.files[0];if(file&&confirm('¿Abrir este proyecto local?')) await command('openProject',{project:JSON.parse(await file.text())});}
  catch(err){fail(err);} e.target.value='';
};
$('save-project').onclick = () => {
  if(!project)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));
  const a=el('a');a.href=url;a.download='BloodCut.bloodcut';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('split').onclick = () => {const c=project.clips.find(c => c.id===selected); if (!c) return;
  if (position<=c.startMs || position>=c.startMs+c.outMs-c.inMs) return status('Coloca el cursor dentro del clip seleccionado.');
  command('split',{clipId:c.id,atMs:Math.round(position),newId:uid()});
};
$('delete').onclick = () => selected && command('delete',{clipId:selected});
$('ripple-delete').onclick = () => selected && command('rippleDelete',{clipId:selected});
$('timeline-zoom').oninput = e => {
  $('timeline-content').style.width=(+e.target.value*100)+'%';
};
$('duplicate').onclick = async () => {
  if(!selected)return;
  const newId=uid();
  if(await command('duplicate',{clipId:selected,newId})){selected=newId;render();}
};
$('effects-form').onsubmit = async e => {
  e.preventDefault();if(!selected)return;
  await command('setClipSettings',{clipId:selected,settings:{
    speedPct:+$('speed-pct').value,volumePct:+$('volume-pct').value,muted:$('clip-muted').checked,
    look:$('clip-look').value,fadeInMs:Math.round(+$('fade-in').value*1000),fadeOutMs:Math.round(+$('fade-out').value*1000),
    audioTailMs:Math.round(+$('audio-tail').value*1000),keyColor:$('key-color').value,
    keySimilarity:+$('key-similarity').value,keyBlend:+$('key-blend').value,fit:$('clip-fit').value
  }});
};
$('transition-form').onsubmit = e => {
  e.preventDefault();if(selected)command('crossfade',{clipId:selected,durationMs:Math.round(+$('transition-ms').value*1000)});
};
$('trim-form').onsubmit = async e => {
  e.preventDefault(); const c=project.clips.find(c => c.id===selected); if (!c) return;
  const inMs=Math.round(+$('in-ms').value*1000),outMs=Math.round(+$('out-ms').value*1000),startMs=Math.round(+$('start-ms').value*1000);
  await command('trim',{clipId:c.id,inMs,outMs,startMs});
};
$('caption-form').onsubmit = async e => {
  e.preventDefault();
  if (await command(editingCaption ? 'updateCaption' : 'caption',{...(editingCaption ? {id:editingCaption} : {}),text:$('caption-text').value,style:$('caption-style').value,startMs:Math.round(+$('caption-start').value*1000),endMs:Math.round(+$('caption-end').value*1000)})) $('caption-reset').click();
};
$('caption-reset').onclick = () => {
  editingCaption=null; $('caption-text').value=''; $('caption-style').value='classic'; $('caption-submit').textContent='Añadir subtítulo'; $('caption-reset').hidden=true;
};
$('title-form').onsubmit = async e => {
  e.preventDefault();
  const value={text:$('title-text').value,startMs:Math.round(+$('title-start').value*1000),
    endMs:Math.round(+$('title-end').value*1000),size:+$('title-size').value,x:+$('title-x').value,
    y:+$('title-y').value,color:$('title-color').value,box:$('title-box').checked};
  if(await command(editingTitle?'updateTitle':'title',{...value,...(editingTitle?{id:editingTitle}:{})}))$('title-reset').click();
};
$('title-reset').onclick = () => {
  editingTitle=null;$('title-text').value='';$('title-submit').textContent='Añadir título';$('title-reset').hidden=true;
};
$('srt-import').onclick = () => $('srt-file').click();
$('srt-file').onchange = async e => {
  try {const f=e.target.files[0]; if(f) await command('importSrt',{text:await f.text()});} catch(err) {fail(err);}
  e.target.value='';
};
function srtTime(ms) {
  const pad=(n,k=2)=>String(n).padStart(k,'0');
  return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+','+pad(ms%1000,3);
}
$('srt-export').onclick = () => {
  const text=(project.captions||[]).slice().sort((a,b)=>a.startMs-b.startMs)
    .map((c,i)=>(i+1)+'\n'+srtTime(c.startMs)+' --> '+srtTime(c.endMs)+'\n'+c.text+'\n').join('\n');
  const url=URL.createObjectURL(new Blob([text],{type:'application/x-subrip'}));
  const a=el('a');a.href=url;a.download='BloodCut.srt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('add-video-track').onclick = () => command('addTrack',{kind:'video',name:'Video '+(project.tracks.filter(t=>t.kind==='video').length+1)});
$('add-audio-track').onclick = () => command('addTrack',{kind:'audio',name:'Audio '+(project.tracks.filter(t=>t.kind==='audio').length+1)});
$('transform-form').onsubmit = async e => {
  e.preventDefault(); const c=project.clips.find(c=>c.id===selected); if(!c) return;
  const timeMs=Math.round(+$('key-time').value*1000);
  if(timeMs>duration(c)) return status('El fotograma está fuera del clip.');
  const keyframes=(c.keyframes||[]).filter(k=>k.timeMs!==timeMs&&k.timeMs!==editingKeyTime);
  keyframes.push({timeMs,scale:+$('key-scale').value,x:+$('key-x').value,y:+$('key-y').value});
  if(await command('setTransform',{clipId:c.id,keyframes:keyframes.sort((a,b)=>a.timeMs-b.timeMs)}))editingKeyTime=null;
};
$('key-playhead').onclick = () => {
  const c=project.clips.find(x=>x.id===selected);if(!c)return;
  const timeMs=Math.max(0,Math.min(duration(c),Math.round(position-c.startMs)));
  const keys=[...(c.keyframes||[])].sort((a,b)=>a.timeMs-b.timeMs);
  const a=keys.filter(k=>k.timeMs<=timeMs).at(-1)||keys[0]||{scale:1,x:0,y:0,timeMs};
  const b=keys.find(k=>k.timeMs>timeMs)||a;
  const f=b.timeMs===a.timeMs?0:Math.max(0,Math.min(1,(timeMs-a.timeMs)/(b.timeMs-a.timeMs)));
  editingKeyTime=null;fillKeyframe({timeMs,scale:a.scale+(b.scale-a.scale)*f,x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f});
};
$('export').onclick = () => $('export-dialog').showModal();
$('export-close').onclick = () => $('export-dialog').close();
$('export-form').onsubmit = async e => {
  e.preventDefault();$('export-dialog').close();
  try {
    job=await api('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      resolution:+$('export-resolution').value,fps:+$('export-fps').value,quality:$('export-quality').value
    })}); $('cancel').hidden=false; render(); status('Exportando…');
    clearInterval(poll);
    poll=setInterval(async () => {
      try {
        const j=await api('/api/jobs/'+job.id);
        status('Exportación: '+Math.round((j.progress||0)*100)+'%');
        if (j.status !== 'running') {
          clearInterval(poll);job=null;$('cancel').hidden=true;render();
          if (j.status==='complete' && j.download) {status('Exportación completada'); const a=el('a');a.href=j.download;a.download='BloodCut.mp4';a.click();}
          else status(j.error || 'Exportación cancelada o fallida');
        }
      } catch(e) {clearInterval(poll);job=null;$('cancel').hidden=true;render();fail(e);}
    },700);
  } catch(e) {job=null;render();fail(e);}
};
$('cancel').hidden=true;
$('cancel').onclick = () => job && api('/api/cancel/'+job.id,{method:'POST'}).catch(fail);
document.addEventListener('keydown',e => {
  if (['INPUT','TEXTAREA','SELECT','BUTTON'].includes(e.target.tagName)) return;
  if (e.code==='Space') {e.preventDefault();$('play').click();}
  if (e.key==='Delete') $('delete').click();
  if (e.key.toLowerCase()==='s' && !e.ctrlKey && !e.metaKey) $('split').click();
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z') {e.preventDefault();$(e.shiftKey?'redo':'undo').click();}
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='y') {e.preventDefault();$('redo').click();}
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='d') {e.preventDefault();$('duplicate').click();}
});
try {
  token=(await api('/api/session')).token; await refresh(); status('BloodCut listo');
  setInterval(async () => {
    if (playing || document.activeElement?.matches('input,textarea,select')) return;
    try {const next=await api('/api/state');if (next.revision!==project.revision) {project=next;render();status('Proyecto actualizado desde otra conexión');}} catch {}
  },2500);
} catch(e) {fail(e);}
