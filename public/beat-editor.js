export function setupBeatEditor({getSelected,api,commit,seek,prepare}) {
  const $=id=>document.getElementById(id),dialog=$('beat-dialog'),list=$('beat-list');
  let job=null,result=null,generation=0;
  const message=s=>$('beat-status').textContent=s;
  const boxes=()=>[...list.querySelectorAll('input[type=checkbox]')];
  function update() {
    $('beat-apply').disabled=!!job||!boxes().some(b=>b.checked);
    $('beat-all').disabled=$('beat-none').disabled=!boxes().length||!!job;
  }
  function reset(){result=null;list.replaceChildren();update();}
  function show(r) {
    result=r;list.replaceChildren();
    for(const at of r.times) {
      const row=document.createElement('div'),box=document.createElement('input'),button=document.createElement('button');
      row.className='scene-cut';box.type='checkbox';box.checked=true;box.onchange=update;
      box.setAttribute('aria-label','Marcar ritmo en '+(at/1000).toFixed(3)+' s');
      button.type='button';button.textContent=(at/1000).toFixed(3)+' s';button.onclick=()=>seek(at);
      row.append(box,button);list.append(row);
    }
    message(r.times.length+' pulsos detectados'+(r.bpm?' · Tempo aproximado '+r.bpm+' BPM':'')+(r.truncated?' · Límite de 1000':''));
    update();
  }
  $('beat-open').onclick=()=>{if(!getSelected())return;prepare();reset();message('Selecciona la sensibilidad y pulsa Analizar.');dialog.showModal();};
  $('beat-analyze').onclick=async()=>{
    const clip=getSelected(),sensitivity=Number($('beat-sensitivity').value),gap=$('beat-gap');
    if(!clip||!gap.checkValidity())return;
    const run=++generation;reset();$('beat-analyze').disabled=true;message('Analizando…');
    try {
      const started=await api('/api/beats',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({clipId:clip.id,sensitivity,minGapMs:Math.round(Number(gap.value)*1000)})});
      if(run!==generation){await api('/api/cancel/'+started.id,{method:'POST'}).catch(()=>{});return;}
      job=started.id;
      while(run===generation) {
        await new Promise(r=>setTimeout(r,400));if(run!==generation)return;
        const j=await api('/api/jobs/'+job);
        if(j.status==='running'){message('Analizando · '+Math.round(j.progress*100)+'%');continue;}
        job=null;if(j.status==='complete')show(j.result);else message(j.error||'Análisis cancelado.');break;
      }
    } catch(e){if(run===generation){job=null;message(e.message);}}
    finally{if(run===generation){$('beat-analyze').disabled=false;update();}}
  };
  $('beat-all').onclick=()=>{boxes().forEach(b=>b.checked=true);update();};
  $('beat-none').onclick=()=>{boxes().forEach(b=>b.checked=false);update();};
  $('beat-apply').onclick=async()=>{
    if(!result)return;
    const times=result.times.filter((t,i)=>boxes()[i].checked);
    if(!times.length)return;
    if(await commit('addBeatMarkers',{times,expectedRevision:result.revision}))dialog.close();
    else {message('El proyecto cambió. Vuelve a analizar.');reset();}
  };
  $('beat-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    generation++;if(job)api('/api/cancel/'+job,{method:'POST'}).catch(()=>{});
    job=null;$('beat-analyze').disabled=false;reset();
  });
}
