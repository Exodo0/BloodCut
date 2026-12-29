export function setupProjectRecovery({getProject,api,command,afterRestore}) {
  const $=id=>document.getElementById(id),field=k=>$('recovery-'+k),dialog=field('dialog');
  let snapshots=[],startup=null;
  const selected=()=>snapshots.find(m=>m.id===field('list').value);
  const date=n=>new Date(n).toLocaleString('es',{dateStyle:'short',timeStyle:'medium'});
  function details() {
    const m=selected();
    field('details').textContent=m?((m.pinned?'Protegido':'Automático')+' · revisión '+m.revision+' · '+m.clipCount+' clips · '+
      (m.durationMs/1000).toFixed(1)+' s · proyecto '+m.projectId.slice(0,8)):'No hay versiones en esta selección.';
    field('restore').disabled=!m;field('delete').disabled=!m;
  }
  function render() {
    const list=field('list'),old=list.value,p=getProject();list.replaceChildren();
    for(const m of snapshots.filter(m=>field('scope').value==='all'||m.projectId===p?.projectId)) {
      const o=document.createElement('option');o.value=m.id;o.textContent=(m.pinned?'★ ':'')+date(m.createdAt)+' · '+m.label+
        (field('scope').value==='all'?' · '+m.projectId.slice(0,8):'');list.append(o);
    }
    if([...list.options].some(o=>o.value===old))list.value=old;
    else if(list.options.length)list.selectedIndex=0;
    details();
  }
  async function refresh() {
    const data=await api('/api/recovery');snapshots=data.snapshots;startup=data.startupRecovered;render();
  }
  async function notify() {
    try {
      const data=await api('/api/recovery');startup=data.startupRecovered;
      if(startup) {
        const key='bloodcut-recovered-'+startup.id;
        if(!sessionStorage.getItem(key)){field('open').textContent='Historial · recuperado';field('open').classList.add('recovery-attention');}
      }
    }catch{}
  }
  field('open').onclick=async()=>{
    field('status').textContent='';field('scope').value='current';dialog.showModal();
    try {await refresh();if(startup){field('status').textContent='Se recuperó una versión al iniciar: '+date(startup.createdAt)+'.';sessionStorage.setItem('bloodcut-recovered-'+startup.id,'1');}
      field('open').textContent='Historial';field('open').classList.remove('recovery-attention');}
    catch(e){field('status').textContent=e.message;}
  };
  field('scope').onchange=render;field('list').onchange=details;
  field('close').onclick=()=>dialog.close();
  field('create').onclick=async()=>{
    const p=getProject(),label=field('name').value.trim();if(!p||!label){field('status').textContent='Escribe un nombre.';return;}
    if(await command('recoveryCheckpoint',{label,expectedRevision:p.revision})) {
      field('scope').value='current';await refresh();field('list').selectedIndex=0;details();field('status').textContent='Punto protegido creado.';
    }
  };
  field('restore').onclick=async()=>{
    const m=selected(),p=getProject();if(!m||!p||!confirm('¿Restaurar esta versión? El estado actual se conservará en el historial.'))return;
    if(await command('restoreRecovery',{id:m.id,expectedRevision:p.revision})) {
      dialog.close();afterRestore();field('open').textContent='Historial';
    }else field('status').textContent='No se pudo restaurar la versión.';
  };
  field('delete').onclick=async()=>{
    const m=selected(),p=getProject();if(!m||!p||!confirm('¿Eliminar este punto de recuperación?'))return;
    if(await command('deleteRecovery',{id:m.id,expectedRevision:p.revision})) {
      await refresh();field('status').textContent='Punto eliminado.';
    }
  };
  return {notify};
}
