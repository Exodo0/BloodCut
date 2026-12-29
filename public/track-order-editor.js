import {moveTrackSlot,validateTrackOrder} from './track-order.js';

export function setupTrackOrderEditor({getProject,commit}) {
  const $=id=>document.getElementById(id),dialog=$('track-order-dialog'),list=$('track-order-list');
  let draft=[],revision=0,drag=null;
  function move(id,target,focus) {
    try {
      const next=moveTrackSlot(draft,id,target);
      draft=validateTrackOrder(getProject(),next.map(t=>t.id));$('track-order-status').textContent='';render(focus);
    } catch(e){$('track-order-status').textContent=e.message;}
  }
  function render(focus) {
    list.replaceChildren();
    for(const kind of ['video','audio']) {
      const tracks=draft.filter(t=>t.kind===kind),section=document.createElement('section'),heading=document.createElement('h3');
      heading.textContent=kind==='video'?'Video · fondo a frente':'Audio';section.append(heading);
      for(const [i,t] of tracks.entries()) {
        const row=document.createElement('div');row.className='track-order-row';row.draggable=!t.locked;
        const name=document.createElement('span');name.textContent=t.name+(t.locked?' · bloqueada':'');row.append(name);
        for(const [delta,label] of [[-1,'Subir'],[1,'Bajar']]) {
          const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=t.locked||!tracks[i+delta];
          b.onclick=()=>move(t.id,tracks[i+delta].id,{id:t.id,delta});row.append(b);
          if(focus?.id===t.id&&focus.delta===delta)requestAnimationFrame(()=>b.focus());
        }
        row.ondragstart=e=>{drag={id:t.id,kind};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',t.id);};
        row.ondragend=()=>{drag=null;};
        row.ondragover=e=>{if(drag?.kind===kind&&!t.locked)e.preventDefault();};
        row.ondrop=e=>{e.preventDefault();if(drag?.kind===kind&&!t.locked)move(drag.id,t.id);drag=null;};
        section.append(row);
      }
      list.append(section);
    }
  }
  $('track-order-open').onclick=()=>{const p=getProject();if(!p)return;draft=[...p.tracks];revision=p.revision;$('track-order-status').textContent='';render();dialog.showModal();};
  $('track-order-close').onclick=()=>dialog.close();
  $('track-order-save').onclick=async()=>{
    if(await commit(draft.map(t=>t.id),revision))dialog.close();
    else $('track-order-status').textContent='No se pudo guardar el orden. Revisa el proyecto y vuelve a abrir el diálogo.';
  };
}
