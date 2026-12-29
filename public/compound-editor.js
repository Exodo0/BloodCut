import {planCompound} from './compound-clips.js';

export function setupCompoundEditor({getProject,getSelection,api,commit,refresh,select,prepare,status}) {
  const $=id=>document.getElementById('compound-'+id),dialog=$('dialog');
  let job=null,poll=null,busy=false,editing=null,editingClip=null,rows=[];
  function update() {
    const p=getProject(),ids=getSelection(),wrapper=p?.clips.find(c=>c.id===ids[0]);
    $('open').disabled=!p||!ids.length||!ids.some(id=>p.tracks.find(t=>t.id===p.clips.find(c=>c.id===id)?.trackId)?.kind==='video');
    $('unpack').disabled=ids.length!==1||!p?.media.find(m=>m.id===wrapper?.mediaId)?.compound;
    $('edit').disabled=$('unpack').disabled;
  }
  function setBusy(value) {
    busy=value;$('create').disabled=value;$('name').disabled=value;$('fields').disabled=value;$('progress').hidden=!value;
    $('close').textContent=value?'Cancelar render':'Cerrar';
  }
  async function check() {
    if(!job)return;
    try {
      const j=await api('/api/jobs/'+job);
      $('progress').value=j.progress||0;$('status').textContent='Componiendo · '+Math.round((j.progress||0)*100)+'%';
      if(j.status==='running')return;
      clearInterval(poll);poll=null;job=null;setBusy(false);
      if(j.status==='complete') {
        await refresh();select(j.result.clipId||editingClip);dialog.close();status(editing?'Compuesto actualizado':'Compuesto creado');
      } else $('status').textContent=j.error||'Creación cancelada';
    } catch(e){$('status').textContent=e.message+' · Reintentando';}
  }
  $('open').onclick=()=>{
    try{planCompound(getProject(),getSelection());}catch(e){status(e.message);return;}
    editing=null;editingClip=null;prepare();$('name').value='Compuesto';$('name-row').hidden=false;$('name').required=true;
    $('fields').hidden=true;$('heading').textContent='Crear clip compuesto';$('create').textContent='Crear compuesto';
    $('status').textContent='';$('progress').value=0;setBusy(false);dialog.showModal();
  };
  $('edit').onclick=()=>{
    const p=getProject(),wrapper=p?.clips.find(c=>c.id===getSelection()[0]),m=p?.media.find(x=>x.id===wrapper?.mediaId);
    if(!m?.compound)return;
    editing=m.id;editingClip=wrapper.id;prepare();rows=[];$('rows').replaceChildren();
    for(const c of m.compound.clips) {
      const row=document.createElement('div');row.className='compound-row';
      const name=document.createElement('strong');name.textContent=p.media.find(x=>x.id===c.mediaId)?.name||c.id;row.append(name);
      const fields={};
      const animatedTrim=['keyframes','cropFrames','volumeKeyframes','duckKeyframes','opacityKeyframes','maskKeyframes','maskBoundsKeys','layerEffectKeys','audioMixKeys'].some(k=>c[k]?.length);
      const specs=[['startMs','Inicio (s)',0,m.compound.durationMs/1000,.001,false],
        ['inMs','Entrada (s)',0,null,.001,animatedTrim],['outMs','Salida (s)',.001,null,.001,animatedTrim],
        ['volumePct','Volumen (%)',0,200,1,!!c.volumeKeyframes?.length],
        ['opacityPct','Opacidad (%)',0,100,1,!!c.opacityKeyframes?.length]];
      for(const [key,label,min,max,step,disabled] of specs) {
        const l=document.createElement('label');l.textContent=label;
        const input=document.createElement('input');input.type='number';input.min=String(min);if(max!=null)input.max=String(max);
        input.step=String(step);input.required=true;input.disabled=disabled;
        const value=c[key]??100;input.value=String(key.endsWith('Ms')?value/1000:value);
        fields[key]={input,original:value};l.append(input);row.append(l);
      }
      rows.push({id:c.id,fields});$('rows').append(row);
    }
    $('name-row').hidden=true;$('name').required=false;$('fields').hidden=false;
    $('heading').textContent='Editar contenido del compuesto';$('create').textContent='Guardar y renderizar';
    $('status').textContent='Los cambios se aplican a todas las instancias del compuesto.';$('progress').value=0;setBusy(false);dialog.showModal();
  };
  $('form').onsubmit=async e=>{
    e.preventDefault();if(busy)return;
    setBusy(true);$('status').textContent='Preparando…';
    try {
      const p=getProject(),changes=rows.map(({id,fields})=>{
        const settings={};for(const [key,{input,original}] of Object.entries(fields)) {
          const value=key.endsWith('Ms')?Math.round(+input.value*1000):+input.value;
          if(value!==original)settings[key]=value;
        }
        return {id,settings};
      }).filter(c=>Object.keys(c.settings).length);
      if(editing&&!changes.length){setBusy(false);$('status').textContent='No hay cambios para guardar.';return;}
      const result=await api('/api/compound',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(editing?{mediaId:editing,changes,expectedRevision:p.revision}:{clipIds:getSelection(),name:$('name').value,expectedRevision:p.revision})});
      job=result.id;poll=setInterval(()=>void check(),700);void check();
    } catch(err){setBusy(false);$('status').textContent=err.message;}
  };
  async function close() {
    if(!busy){dialog.close();return;}
    if(job)try{await api('/api/cancel/'+job,{method:'POST'});}catch(e){$('status').textContent=e.message;}
  }
  $('close').onclick=()=>void close();
  dialog.addEventListener('cancel',e=>{e.preventDefault();void close();});
  $('unpack').onclick=async()=>{
    const [id]=getSelection();if(!id)return;
    if(await commit('unpackCompound',{clipId:id}))status('Clips originales restaurados');
  };
  return {update};
}
