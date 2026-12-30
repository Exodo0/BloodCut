export function setupProjectLibrary({api,command,getProject,getPosition=()=>0,prepare,afterSwitch}) {
  const $=id=>document.getElementById('projects-'+id),dialog=$('dialog');let rows=[],busy=false;
  const selected=()=>rows.find(p=>p.id===$('list').value);
  function details() {
    const p=selected();$('details').textContent=p?p.clips+' clips · '+p.media+' medios · '+(p.durationMs/1000).toFixed(1)+' s'+(p.active?' · Abierto':''):'Sin proyectos';
    for(const k of ['open','rename','duplicate','delete'])$(k).disabled=busy||!p||(p.damaged&&k!=='delete')||(p.active&&['open','delete'].includes(k));
    $('import').disabled=busy||!p||p.active||p.damaged||!(p.clips||p.durationMs);
    $('new').disabled=busy;$('name').value=p?.name||'';
  }
  async function refresh(preferred) {
    rows=(await api('/api/projects')).projects;const list=$('list');list.replaceChildren();
    for(const p of rows){const o=document.createElement('option');o.value=p.id;o.textContent=p.name+(p.active?' · Abierto':'');list.append(o);}
    if(rows.some(p=>p.id===preferred))list.value=preferred;else if(rows.length)list.selectedIndex=0;details();
  }
  async function run(type,args,switching=false) {
    if(busy)return;busy=true;details();$('status').textContent='';
    try {
      if(switching){prepare();$('status').textContent='Preparando proyecto…';}
      if(!await command(type,args))throw Error('No se pudo completar la operación. Recarga la lista.');
      if(switching){afterSwitch();dialog.close();return;}
      await refresh(args.id);$('status').textContent='Operación completada.';
    } catch(e){$('status').textContent=e.message;}
    finally{busy=false;details();}
  }
  $('open-dialog').onclick=async()=>{
    $('import-time').value=String(Math.round(getPosition())/1000);$('import-mismatch').checked=false;
    $('status').textContent='';rows=[];$('list').replaceChildren();busy=true;details();dialog.showModal();
    try{await refresh(getProject()?.projectId);}catch(e){$('status').textContent=e.message;}
    finally{busy=false;details();}
  };
  $('list').onchange=details;$('close').onclick=()=>dialog.close();
  $('open').onclick=()=>{const p=selected();if(p&&!p.active)void run('openLibraryProject',{id:p.id},true);};
  $('new').onclick=()=>{const name=$('name').value.trim();if(!name){$('status').textContent='Escribe un nombre para el proyecto.';return;}void run('newProject',{name},true);};
  $('rename').onclick=()=>{const p=selected();if(p)void run('renameLibraryProject',{id:p.id,name:$('name').value.trim()});};
  $('duplicate').onclick=()=>{const p=selected();if(p)void run('duplicateLibraryProject',{id:p.id,name:$('name').value.trim()});};
  $('delete').onclick=()=>{const p=selected();if(p&&!p.active&&confirm('¿Eliminar «'+p.name+'» de la biblioteca local? Los medios se conservarán.'))void run('deleteLibraryProject',{id:p.id});};
  $('import').onclick=async()=>{
    const p=selected(),seconds=Number($('import-time').value),startMs=Math.round(seconds*1000);
    if(!p||p.active||busy)return;
    if(!$('import-time').value||!Number.isSafeInteger(startMs)||startMs<0){$('status').textContent='Introduce un tiempo válido.';return;}
    busy=true;details();prepare();$('status').textContent='Importando montaje…';
    try {
      if(!await command('importLibraryTimeline',{id:p.id,startMs,allowCanvasMismatch:$('import-mismatch').checked}))
        throw Error('No se pudo importar. Revisa el lienzo y el estado de solo de las pistas.');
      dialog.close();
    } catch(e){$('status').textContent=e.message;}
    finally{busy=false;details();}
  };
  return {refresh};
}
