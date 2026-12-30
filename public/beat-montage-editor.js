export function setupBeatMontageEditor({getProject,getSelected,api,commit,prepare}) {
  const $=id=>document.getElementById(id),dialog=$('montage-dialog'),fields=$('montage-fields');
  let audioId=null,order=[],result=null,job=null,generation=0;
  const message=s=>{$('montage-status').textContent=s;};
  const project=()=>getProject();
  const name=id=>project()?.media.find(m=>m.id===id)?.name||id;
  function invalidate(){result=null;$('montage-apply').disabled=true;$('montage-plan').replaceChildren();}
  function renderSources() {
    const search=$('montage-search').value.toLocaleLowerCase(),list=$('montage-media');
    list.replaceChildren();
    for(const m of project()?.media.filter(m=>m.hasVideo&&!m.offline&&m.name.toLocaleLowerCase().includes(search))||[]) {
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.checked=order.includes(m.id);box.disabled=!box.checked&&order.length>=100;
      box.onchange=()=>{order=box.checked?[...order,m.id]:order.filter(id=>id!==m.id);invalidate();renderSources();renderOrder();};
      label.append(box,document.createTextNode(m.name));list.append(label);
    }
  }
  function renderOrder() {
    const list=$('montage-order');list.replaceChildren();
    order.forEach((id,i)=>{
      const row=document.createElement('li');row.append(document.createTextNode(name(id)));
      for(const [label,delta] of [['↑',-1],['↓',1]]) {
        const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label','Mover '+name(id)+' '+(delta<0?'arriba':'abajo'));
        b.disabled=i+delta<0||i+delta>=order.length;
        b.onclick=()=>{[order[i],order[i+delta]]=[order[i+delta],order[i]];invalidate();renderOrder();};
        row.append(b);
      }
      list.append(row);
    });
  }
  $('montage-open').onclick=()=>{
    const c=getSelected();if(!c)return;
    prepare();audioId=c.id;order=[];result=null;$('montage-search').value='';
    invalidate();renderSources();renderOrder();message('Elige los medios visuales y analiza el ritmo.');dialog.showModal();
  };
  $('montage-search').oninput=renderSources;
  for(const id of ['montage-every','montage-min','montage-sensitivity'])$(id).oninput=invalidate;
  $('montage-analyze').onclick=async()=>{
    if(!order.length){message('Selecciona al menos un medio visual.');return;}
    if(!$('montage-min').reportValidity())return;
    const run=++generation;invalidate();fields.disabled=true;message('Analizando pulsos…');
    try {
      const started=await api('/api/montage/analyze',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({audioClipId:audioId,mediaIds:order,every:+$('montage-every').value,
          minShotMs:Math.round(+$('montage-min').value*1000),sensitivity:+$('montage-sensitivity').value,minGapMs:250})});
      if(run!==generation){await api('/api/cancel/'+started.id,{method:'POST'}).catch(()=>{});return;}
      job=started.id;
      while(run===generation) {
        await new Promise(r=>setTimeout(r,350));if(run!==generation)return;
        const j=await api('/api/jobs/'+job);
        if(j.status==='running'){message('Analizando · '+Math.round(j.progress*100)+'%');continue;}
        job=null;
        if(j.status!=='complete')throw Error(j.error||'Análisis cancelado');
        result=j.result;
        const list=$('montage-plan');
        for(const s of result.plan.shots) {
          const row=document.createElement('div');
          row.textContent=(s.startMs/1000).toFixed(3)+' s · '+name(s.mediaId)+(s.beatCut?'':' · continuación');
          list.append(row);
        }
        $('montage-apply').disabled=false;
        message(result.plan.shots.length+' segmentos'+(result.bpm?' · '+result.bpm+' BPM aprox.':'')+'. Revisa los cortes.');
        break;
      }
    }catch(e){if(run===generation){job=null;message(e.message);}}
    finally{if(run===generation)fields.disabled=false;}
  };
  $('montage-apply').onclick=async()=>{
    if(!result)return;
    $('montage-apply').disabled=true;
    if(await commit('applyBeatMontage',{config:result.config,expectedRevision:result.revision}))dialog.close();
    else {invalidate();message('El proyecto cambió o no se pudo aplicar. Vuelve a analizar.');}
  };
  $('montage-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    generation++;if(job)api('/api/cancel/'+job,{method:'POST'}).catch(()=>{});
    job=null;fields.disabled=false;invalidate();
  });
}
