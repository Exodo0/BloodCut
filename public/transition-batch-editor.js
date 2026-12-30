import {transitionTypes} from './transitions.js';
import {transitionCuts,planTransitionBatch} from './transition-batch.js';

const labels={dissolve:'Disolución',wipeLeft:'Barrido izquierdo',wipeRight:'Barrido derecho',
  slideLeft:'Deslizar a izquierda',slideRight:'Deslizar a derecha',slideUp:'Deslizar hacia arriba',slideDown:'Deslizar hacia abajo',
  zoomIn:'Acercar',zoomOut:'Alejar',iris:'Iris',centerX:'Abrir horizontal',centerY:'Abrir vertical',
  diagonal:'Barrido diagonal',spin:'Giro',dipBlack:'Paso a negro',dipWhite:'Paso a blanco'};
export function setupTransitionBatch({getProject,getSelected,commit}) {
  const $=id=>document.getElementById(id),f=k=>$('transition-batch-'+k),dialog=f('dialog');
  let selected=new Set(),cuts=[],page=0;
  const pageSize=100;
  const ms=()=>Math.round(Number(f('duration').value)*1000);
  const options=()=>({trackId:f('track').value,clipIds:cuts.filter(c=>!c.reason&&selected.has(c.clipId)).map(c=>c.clipId),
    durationMs:ms(),transitionType:f('type').value,transitionEasing:f('easing').value});
  for(const type of transitionTypes) {
    const o=document.createElement('option');o.value=type;o.textContent=labels[type];f('type').append(o);
  }
  function status() {
    const o=options(),plan=planTransitionBatch(getProject(),o);
    f('apply').disabled=!!plan.error;
    f('status').textContent=plan.error||(o.clipIds.length+' cortes · adelanto acumulado '+
      (plan.shiftMs/1000).toFixed(3)+' s · '+plan.linkedShiftCount+' clips vinculados desplazados.');
    return plan;
  }
  function render(reset=false) {
    const project=getProject();
    cuts=transitionCuts(project,f('track').value,ms());
    if(reset){selected=new Set(cuts.filter(c=>!c.reason).slice(0,200).map(c=>c.clipId));page=0;}
    const pages=Math.max(1,Math.ceil(cuts.length/pageSize));page=Math.min(page,pages-1);
    f('pages').hidden=pages===1;f('page').textContent=(page+1)+' / '+pages;
    f('prev').disabled=page===0;f('next').disabled=page===pages-1;
    const list=f('cuts');list.replaceChildren();
    if(!cuts.length){const p=document.createElement('p');p.className='muted';p.textContent='No hay cortes consecutivos en esta pista.';list.append(p);}
    const clips=new Map(project.clips.map(c=>[c.id,c])),media=new Map(project.media.map(m=>[m.id,m]));
    for(const cut of cuts.slice(page*pageSize,(page+1)*pageSize)) {
      const row=document.createElement('label'),box=document.createElement('input'),text=document.createElement('span');
      row.className='check-label transition-batch-cut';box.type='checkbox';box.disabled=!!cut.reason;
      box.checked=!cut.reason&&selected.has(cut.clipId);
      const clip=clips.get(cut.clipId),medium=media.get(clip?.mediaId);
      text.textContent=(cut.atMs/1000).toFixed(3)+' s · '+(clip?.label||medium?.name||'Clip')+(cut.reason?' · '+cut.reason:'');
      box.onchange=()=>{
        if(box.checked&&options().clipIds.length>=200&&!selected.has(cut.clipId)){box.checked=false;return;}
        if(box.checked)selected.add(cut.clipId);else selected.delete(cut.clipId);
        status();
      };
      row.append(box,text);list.append(row);
    }
    status();
  }
  f('open').onclick=()=>{
    const p=getProject();if(!p)return;
    f('track').replaceChildren();
    for(const t of p.tracks.filter(t=>t.kind==='video')) {
      const o=document.createElement('option');o.value=t.id;o.textContent=t.name+(t.locked?' · Bloqueada':'');o.disabled=!!t.locked;f('track').append(o);
    }
    const clip=p.clips.find(c=>c.id===getSelected());
    const preferred=[clip?.trackId,...p.tracks.filter(t=>t.kind==='video'&&!t.locked).map(t=>t.id)].find(id=>
      p.tracks.some(t=>t.id===id&&t.kind==='video'&&!t.locked));
    if(preferred)f('track').value=preferred;
    render(true);dialog.showModal();
  };
  f('track').onchange=()=>render(true);
  f('duration').oninput=()=>render();
  f('type').onchange=status;
  f('all').onclick=()=>render(true);
  f('none').onclick=()=>{selected.clear();render();};
  f('prev').onclick=()=>{page=Math.max(0,page-1);render();};
  f('next').onclick=()=>{page++;render();};
  f('close').onclick=()=>dialog.close();
  f('apply').onclick=async()=>{
    const plan=status();if(plan.error)return;
    f('apply').disabled=true;
    try {
      if(await commit('applyTransitionBatch',options()))dialog.close();
      else f('status').textContent='No se pudo aplicar. Revisa el proyecto y vuelve a abrir el panel.';
    } finally {f('apply').disabled=false;}
  };
}
