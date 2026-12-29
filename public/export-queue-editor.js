export function setupExportQueue({api,fail}) {
  const $=id=>document.getElementById(id),dialog=$('export-queue-dialog'),items=$('export-queue-items');
  let timer=null,signature='';
  const post=(url,value)=>api(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
  const message=s=>{$('export-queue-status').textContent=s;};
  async function action(action,id) {
    try {const q=await post('/api/export-queue/action',{action,id});render(q);message('');}
    catch(e){message(e.message);fail(e);}
  }
  function render(q) {
    if(q.warning)message(q.warning);
    $('export-queue-toggle').textContent=q.paused?'Iniciar cola':'Pausar siguientes';
    $('export-queue-toggle').disabled=!q.paused?false:!q.items.some(i=>i.status==='queued');
    $('export-queue-toggle').dataset.action=q.paused?'resume':'pause';
    const next=JSON.stringify([q.paused,q.items.map(({id,name,format,status,error,download})=>({id,name,format,status,error,download}))]);
    if(next!==signature) {
      signature=next;items.replaceChildren();
      if(!q.items.length){const p=document.createElement('p');p.textContent='La cola está vacía.';items.append(p);}
      for(const i of q.items) {
        const row=document.createElement('section');row.className='export-queue-item';
        const title=document.createElement('strong');title.textContent=i.name+' · '+i.format.toUpperCase();row.append(title);
        const state=document.createElement('span');
        state.textContent=({queued:'En espera',running:'Exportando',complete:'Completada',failed:'Fallida',cancelled:'Cancelada',interrupted:'Interrumpida'})[i.status]+(i.error?' · '+i.error:'');
        row.append(state);
        if(i.status==='running'){const progress=document.createElement('progress');progress.max=1;progress.dataset.id=i.id;row.append(progress);}
        const controls=document.createElement('div');controls.className='export-queue-actions';
        function button(label,act){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>action(act,i.id);controls.append(b);}
        if(['queued','running'].includes(i.status))button('Cancelar','cancel');
        else {
          if(i.status==='complete'&&i.download){
            const a=document.createElement('a');a.href=i.download;a.download=i.name.replace(/[<>:"/\\|?*]/g,'_')+'.'+i.format;a.textContent='Descargar';controls.append(a);
          } else button('Reintentar','retry');
          button('Retirar','remove');
        }
        row.append(controls);items.append(row);
      }
    }
    for(const p of items.querySelectorAll('progress'))p.value=q.items.find(i=>i.id===p.dataset.id)?.progress||0;
  }
  async function refresh(){try{render(await api('/api/export-queue'));}catch(e){message(e.message);}}
  function open(){message('');if(!dialog.open)dialog.showModal();void refresh();clearInterval(timer);timer=setInterval(refresh,800);}
  dialog.addEventListener('close',()=>{clearInterval(timer);timer=null;});
  $('export-queue-open').onclick=open;
  $('export-queue-close').onclick=()=>dialog.close();
  $('export-queue-toggle').onclick=()=>action($('export-queue-toggle').dataset.action);
  async function add(name,options) {
    const q=await post('/api/export-queue',{name,options});render(q);return q;
  }
  return {open,add};
}
