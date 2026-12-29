import {splitLayouts} from './split-layouts.js';
import {resolveCanvas} from './canvas-formats.js';
export function setupSplitLayoutEditor({getProject,getSelection,commit,prepare}) {
  const $=id=>document.getElementById(id),dialog=$('layout-dialog'),select=$('layout-preset');
  let ids=[];
  for(const [id,l] of Object.entries(splitLayouts)) {
    const o=document.createElement('option');o.value=id;o.textContent=l.label;select.append(o);
  }
  function draw() {
    const p=getProject(),cells=splitLayouts[select.value].cells,board=$('layout-preview'),list=$('layout-order');
    const canvas=resolveCanvas(p);board.style.aspectRatio=canvas.width+' / '+canvas.height;
    board.replaceChildren();list.replaceChildren();
    cells.forEach(([x,y,w,h],i)=>{
      const c=p.clips.find(c=>c.id===ids[i]),name=p.media.find(m=>m.id===c?.mediaId)?.name||'Clip';
      const cell=document.createElement('div');cell.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%';
      cell.textContent=(i+1)+' · '+name;board.append(cell);
      const row=document.createElement('div');row.className='scene-cut';row.append(document.createTextNode((i+1)+' · '+name));
      for(const [delta,label] of [[-1,'Subir'],[1,'Bajar']]) {
        const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=i+delta<0||i+delta>=ids.length;
        b.onclick=()=>{[ids[i],ids[i+delta]]=[ids[i+delta],ids[i]];draw();};row.append(b);
      }
      list.append(row);
    });
  }
  $('layout-open').onclick=()=>{
    const p=getProject();ids=getSelection().filter(id=>{
      const c=p.clips.find(x=>x.id===id);return p.tracks.find(t=>t.id===c?.trackId)?.kind==='video';
    }).sort((a,b)=>p.tracks.findIndex(t=>t.id===p.clips.find(c=>c.id===a).trackId)-p.tracks.findIndex(t=>t.id===p.clips.find(c=>c.id===b).trackId));
    if(ids.length<2||ids.length>4)return;
    prepare();for(const o of select.options)o.disabled=splitLayouts[o.value].cells.length!==ids.length;
    select.value=ids.length===2?'columns':ids.length===3?'three':'grid';
    $('layout-replace').checked=false;$('layout-gap').value='0';$('layout-status').textContent='';draw();dialog.showModal();
  };
  select.onchange=draw;
  $('layout-close').onclick=()=>dialog.close();
  $('layout-form').onsubmit=async e=>{
    e.preventDefault();if(!$('layout-replace').checked)return;
    if(await commit('applySplitLayout',{layout:select.value,clipIds:ids,gap:Number($('layout-gap').value),replace:true}))dialog.close();
    else $('layout-status').textContent='Comprueba que los clips se superponen en pistas de video distintas y desbloqueadas.';
  };
}
