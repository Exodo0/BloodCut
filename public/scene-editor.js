export function setupSceneEditor({getProject,getSelected,api,commit,prepare}) {
  const $=id=>document.getElementById(id),dialog=$('scene-dialog'),video=$('scene-video'),list=$('scene-cuts');
  let job=null,result=null,generation=0;
  const stamp=ms=>{const s=Math.floor(ms/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');};
  const message=s=>{$('scene-status').textContent=s;};
  const boxes=()=>[...list.querySelectorAll('input[type=checkbox]')].filter(x=>!x.disabled);
  function update() {
    const available=boxes(),count=available.filter(x=>x.checked).length;
    $('scene-apply').disabled=!count||!!job;
    $('scene-all').disabled=$('scene-none').disabled=!available.length||!!job;
  }
  function reset() {result=null;list.replaceChildren();update();}
  function open() {
    const p=getProject(),c=getSelected(),m=p?.media.find(x=>x.id===(c?.stabilizedId||c?.mediaId));
    if(!c||!m||m.offline)return;
    prepare();reset();video.src='/api/media/'+encodeURIComponent(m.id);message('Ajusta la sensibilidad y pulsa Analizar.');
    dialog.showModal();
  }
  function show(r) {
    result=r;list.replaceChildren();
    for(const cut of r.cuts) {
      const row=document.createElement('div'),box=document.createElement('input'),button=document.createElement('button');
      row.className='scene-cut';box.type='checkbox';box.checked=!!cut.selectable;box.disabled=!cut.selectable;
      box.setAttribute('aria-label','Seleccionar corte '+stamp(cut.atMs));box.onchange=update;
      button.type='button';button.textContent=stamp(cut.atMs)+(cut.selectable?'':' · No disponible');
      button.onclick=()=>{video.pause();video.currentTime=cut.sourceMs/1000;};
      row.append(box,button);list.append(row);
    }
    message(r.cuts.length+' cortes detectados.'+(r.truncated?' Se alcanzó el límite de 200.':'')+' Pulsa un tiempo para revisar el fotograma.');
    update();
  }
  $('scene-open').onclick=open;
  $('scene-analyze').onclick=async()=>{
    const c=getSelected(),threshold=Number($('scene-threshold').value),gap=Number($('scene-gap').value)*1000;
    if(!c||!$('scene-threshold').checkValidity()||!$('scene-gap').checkValidity()||!Number.isSafeInteger(Math.round(gap)))return;
    const run=++generation;reset();$('scene-analyze').disabled=true;message('Analizando…');
    try {
      const started=await api('/api/scenes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clipId:c.id,threshold,minGapMs:Math.round(gap)})});
      if(run!==generation){await api('/api/cancel/'+started.id,{method:'POST'}).catch(()=>{});return;}
      job=started.id;
      while(run===generation) {
        await new Promise(r=>setTimeout(r,400));if(run!==generation)return;
        const j=await api('/api/jobs/'+job);
        if(j.status==='running'){message('Analizando · '+Math.round(j.progress*100)+'%');continue;}
        job=null;
        if(j.status==='complete')show(j.result);else message(j.error||'Análisis cancelado.');
        break;
      }
    } catch(e){if(run===generation){job=null;message(e.message);}}
    finally{if(run===generation){$('scene-analyze').disabled=false;update();}}
  };
  $('scene-all').onclick=()=>{boxes().forEach(x=>x.checked=true);update();};
  $('scene-none').onclick=()=>{boxes().forEach(x=>x.checked=false);update();};
  $('scene-apply').onclick=async()=>{
    if(!result)return;
    const times=result.cuts.filter((c,i)=>list.children[i].querySelector('input').checked).map(c=>c.atMs);
    if(!times.length)return;
    $('scene-apply').disabled=true;
    if(await commit('splitScenes',{clipId:result.clipId,times,expectedRevision:result.revision}))dialog.close();
    else {message('El proyecto cambió o el corte no es válido. Vuelve a analizar.');reset();}
  };
  $('scene-cancel').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    generation++;if(job)api('/api/cancel/'+job,{method:'POST'}).catch(()=>{});
    job=null;video.pause();video.removeAttribute('src');video.load();$('scene-analyze').disabled=false;reset();
  });
}
