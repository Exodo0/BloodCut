export function setupMediaRelink({getProject,check,relink,status}) {
  const $=id=>document.getElementById(id),dialog=$('media-relink-dialog'),select=$('media-relink-select'),file=$('media-relink-file');
  const selected=()=>getProject()?.media.find(m=>m.id===select.value);
  function update() {
    const m=selected(),unverified=!!(m?.offline&&!m.sha256);
    $('media-relink-confirm-row').hidden=!unverified;$('media-relink-confirm').checked=false;
    file.value='';$('media-relink-status').textContent=m?(m.offline?'Medio sin conexión.':'Medio disponible.')+(unverified?' Se requiere confirmar el archivo.':' Se comprobará su huella.') : 'No hay medios para reenlazar.';
    $('media-relink-submit').disabled=!m;
  }
  function open(id) {
    const media=[...(getProject()?.media||[])].sort((a,b)=>Number(!!b.offline)-Number(!!a.offline));
    if(!media.length){status('No hay medios para reenlazar');return;}
    select.replaceChildren();
    for(const m of media){const o=document.createElement('option');o.value=m.id;o.textContent=m.name+(m.offline?' · Sin conexión':'')+(m.derivedFrom?' · Derivado':'');select.append(o);}
    if(id&&media.some(m=>m.id===id))select.value=id;
    update();dialog.showModal();
  }
  $('media-check').onclick=async()=>{if(await check())status('Estado de los archivos actualizado');};
  $('media-relink').onclick=()=>open();select.onchange=update;
  $('media-relink-close').onclick=()=>dialog.close();
  $('media-relink-form').onsubmit=async e=>{
    e.preventDefault();const m=selected(),f=file.files[0],confirmed=$('media-relink-confirm').checked;
    if(!m||!f)return;
    if(m.offline&&!m.sha256&&!confirmed){$('media-relink-status').textContent='Confirma que elegiste el archivo correcto.';return;}
    $('media-relink-submit').disabled=true;select.disabled=true;file.disabled=true;$('media-relink-close').disabled=true;
    $('media-relink-status').textContent='Comprobando archivo…';
    try{await relink(m.id,f,confirmed);dialog.close();status('Medio reenlazado');}
    catch(e){$('media-relink-status').textContent=e.message;}
    finally{$('media-relink-submit').disabled=false;select.disabled=false;file.disabled=false;$('media-relink-close').disabled=false;}
  };
  return open;
}
