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
const video = $('preview');
const audio = new Map();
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
  const response = await fetch(url, {...options, headers});
  const value = await response.json();
  if (!response.ok) throw Error(value.error || 'Error de conexión');
  return value;
}
const fail = e => status(e.message || String(e));
const total = () => Math.max(0, ...(project?.clips || []).map(c => c.startMs + c.outMs - c.inMs),
  ...(project?.captions || []).map(c => c.endMs));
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
    info.append(el('div','',m.name), el('small','muted',clock(m.durationMs)));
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
  const end = Math.max(0, ...project.clips.filter(c => c.trackId === track.id).map(c => c.startMs + c.outMs - c.inMs));
  const clip = {id:uid(), mediaId:id, trackId:track.id, startMs:startMs == null ? end : startMs, inMs:0, outMs:m.durationMs};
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
    const row = el('div','track'), label = el('div','track-label',t.name), lane = el('div','track-lane');
    const head = el('div','playhead'); head.style.setProperty('--playhead',position / scale * 100 + '%'); lane.append(head);
    lane.addEventListener('click', e => {
      if (e.target !== lane) return;
      seek(Math.round((e.clientX - lane.getBoundingClientRect().left) / lane.clientWidth * scale));
    });
    lane.addEventListener('dragover', e => e.preventDefault());
    lane.addEventListener('drop', e => {
      e.preventDefault();
      const at = Math.max(0,Math.round((e.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*scale));
      const mid = e.dataTransfer.getData('application/bloodcut-media');
      const cid = e.dataTransfer.getData('application/bloodcut-clip');
      if (mid) addMedia(mid,t.id,at).catch(fail);
      else if (cid) command('move',{clipId:cid,trackId:t.id,startMs:at});
    });
    for (const c of project.clips.filter(c => c.trackId === t.id)) {
      const clip = el('div','clip' + (c.id === selected ? ' selected' : ''), media(c.mediaId)?.name || 'Clip');
      clip.style.setProperty('--clip-start',c.startMs / scale * 100 + '%');
      clip.style.setProperty('--clip-width',(c.outMs-c.inMs) / scale * 100 + '%');
      clip.draggable = true; clip.tabIndex = 0; clip.setAttribute('role','button');
      clip.addEventListener('dragstart', e => e.dataTransfer.setData('application/bloodcut-clip',c.id));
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
}
function renderInspector() {
  const c = project.clips.find(c => c.id === selected);
  $('selection').hidden = !!c; $('trim-form').hidden = !c;
  $('transform-form').hidden = !c;
  $('split').disabled = !c; $('delete').disabled = !c;
  if (c) {
    $('in-ms').value = seconds(c.inMs); $('out-ms').value = seconds(c.outMs); $('start-ms').value = seconds(c.startMs);
  }
  const box = $('captions'); box.replaceChildren();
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
  const active = project.clips.filter(c => position >= c.startMs && position < c.startMs+c.outMs-c.inMs);
  const visible = active.filter(c => project.tracks.find(t => t.id === c.trackId)?.kind === 'video' && media(c.mediaId)?.hasVideo)
    .sort((a,b)=>project.tracks.findIndex(t=>t.id===a.trackId)-project.tracks.findIndex(t=>t.id===b.trackId)||a.startMs-b.startMs).at(-1);
  const src = visible ? '/api/media/' + visible.mediaId : '';
  if (src && video.getAttribute('src') !== src) {video.src = src; video.load();}
  if (!src && video.hasAttribute('src')) {video.pause();video.removeAttribute('src');video.load();}
  video.hidden = !src; $('preview-empty').hidden = !!src;
  if (visible) {
    const keys=(visible.keyframes||[]).slice().sort((a,b)=>a.timeMs-b.timeMs);
    const elapsed=position-visible.startMs;
    const before=keys.filter(k=>k.timeMs<=elapsed).at(-1) || keys[0];
    const after=keys.find(k=>k.timeMs>elapsed) || before;
    if(before && after) {
      const ratio=after.timeMs===before.timeMs?0:Math.max(0,Math.min(1,(elapsed-before.timeMs)/(after.timeMs-before.timeMs)));
      const mix=(a,b)=>a+(b-a)*ratio;
      video.style.transform='translate('+mix(before.x,after.x)*100+'%, '+mix(before.y,after.y)*100+'%) scale('+mix(before.scale,after.scale)+')';
    } else video.style.transform='';
    const target = (position - visible.startMs + visible.inMs) / 1000;
    if (Math.abs(video.currentTime-target) > .14) {try {video.currentTime=target;} catch {}}
    video.muted = true;
    if (playing && video.paused) video.play().catch(() => {});
    if (!playing && !video.paused) video.pause();
  }
  const wanted = new Set();
  for (const c of active) {
    if (!media(c.mediaId)?.hasAudio) continue;
    wanted.add(c.id);
    if (!audio.has(c.id)) audio.set(c.id,new Audio('/api/media/' + c.mediaId));
    const a = audio.get(c.id), target = (position-c.startMs+c.inMs)/1000;
    if (Math.abs(a.currentTime-target) > .15) {try {a.currentTime=target;} catch {}}
    if (playing && a.paused) a.play().catch(() => {});
    if (!playing && !a.paused) a.pause();
  }
  for (const [id,a] of audio) if (!wanted.has(id)) {a.pause();audio.delete(id);}
  const caps = (project.captions || []).filter(c => position >= c.startMs && position < c.endMs);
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
  if (position >= total()) position=0;
  playing=true; lastTick=performance.now(); $('play').textContent='Ⅱ'; syncMedia(); frame=requestAnimationFrame(tick);
};
$('seek').oninput = e => seek(+e.target.value);
$('undo').onclick = () => command('undo');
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
$('trim-form').onsubmit = async e => {
  e.preventDefault(); const c=project.clips.find(c => c.id===selected); if (!c) return;
  const inMs=Math.round(+$('in-ms').value*1000),outMs=Math.round(+$('out-ms').value*1000),startMs=Math.round(+$('start-ms').value*1000);
  if (await command('trim',{clipId:c.id,inMs,outMs})) await command('move',{clipId:c.id,trackId:c.trackId,startMs});
};
$('caption-form').onsubmit = async e => {
  e.preventDefault();
  if (await command(editingCaption ? 'updateCaption' : 'caption',{...(editingCaption ? {id:editingCaption} : {}),text:$('caption-text').value,style:$('caption-style').value,startMs:Math.round(+$('caption-start').value*1000),endMs:Math.round(+$('caption-end').value*1000)})) $('caption-reset').click();
};
$('caption-reset').onclick = () => {
  editingCaption=null; $('caption-text').value=''; $('caption-style').value='classic'; $('caption-submit').textContent='Añadir subtítulo'; $('caption-reset').hidden=true;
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
  if(timeMs>c.outMs-c.inMs) return status('El fotograma está fuera del clip.');
  const keyframes=(c.keyframes||[]).filter(k=>k.timeMs!==timeMs);
  keyframes.push({timeMs,scale:+$('key-scale').value,x:+$('key-x').value,y:+$('key-y').value});
  await command('setTransform',{clipId:c.id,keyframes:keyframes.sort((a,b)=>a.timeMs-b.timeMs)});
};
$('export').onclick = async () => {
  try {
    job=await api('/api/export',{method:'POST'}); $('cancel').hidden=false; render(); status('Exportando…');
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
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z') {e.preventDefault();$('undo').click();}
});
try {
  token=(await api('/api/session')).token; await refresh(); status('BloodCut listo');
  setInterval(async () => {
    if (playing || document.activeElement?.matches('input,textarea,select')) return;
    try {const next=await api('/api/state');if (next.revision!==project.revision) {project=next;render();status('Proyecto actualizado desde otra conexión');}} catch {}
  },2500);
} catch(e) {fail(e);}
