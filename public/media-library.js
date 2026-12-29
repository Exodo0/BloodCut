import {indexBins,validMediaTags} from './media-library-data.js';
import {usedMediaIds} from './media-usage.js';

export function setupMediaLibrary({getProject,refresh,commit,status}) {
  const $=id=>document.getElementById(id),selected=new Set();let bin='all',editingBin=null,editingIds=[],limit=100,usageOwner=null,used=new Set(),removing=[];
  function usage(){const p=getProject();if(p!==usageOwner){usageOwner=p;used=p?usedMediaIds(p):new Set();}return used;}
  const option=(select,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);};
  const bins=()=>getProject()?.mediaBins||[];
  const sortedBins=index=>[...bins()].sort((a,b)=>index.path(a.id).localeCompare(index.path(b.id),'es'));
  function binOptions(select,{all=false,keep=false,exclude=null}={}) {
    select.replaceChildren();if(all)option(select,'all','Toda la biblioteca');if(keep)option(select,'__keep__','Sin cambios');
    option(select,'root','Sin carpeta');
    const index=indexBins(bins());for(const b of sortedBins(index))if(b.id!==exclude)option(select,b.id,index.path(b.id));
  }
  function visible() {
    const p=getProject();if(!p)return [];
    const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
    const q=norm($('library-search').value.trim()),type=$('library-type').value,fav=$('library-favorites').checked,unused=$('library-unused').checked;
    const index=indexBins(bins());
    const list=p.media.filter(m=>!m.derivedFrom&&index.contains(m.binId,bin)&&(!fav||m.favorite)&&(!unused||!usage().has(m.id))&&
      (type==='all'||(type==='image'?m.hasImage:type==='video'?m.hasVideo&&!m.hasImage:m.hasAudio&&!m.hasVideo))&&
      (!q||norm([m.name,...(m.tags||[]),index.path(m.binId)].join(' ')).includes(q)));
    const sort=$('library-sort').value;
    if(sort==='name')list.sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true}));
    if(sort==='duration')list.sort((a,b)=>a.durationMs-b.durationMs||a.name.localeCompare(b.name,'es'));
    return list;
  }
  function sync() {
    const p=getProject();if(!p)return;
    if(bin!=='all'&&bin!=='root'&&!bins().some(b=>b.id===bin))bin='all';
    const roots=new Set(p.media.filter(m=>!m.derivedFrom).map(m=>m.id));
    for(const id of selected)if(!roots.has(id))selected.delete(id);
    binOptions($('library-bin'),{all:true});$('library-bin').value=bin;
    $('library-bin-edit').disabled=bin==='all'||bin==='root';
    const list=visible();$('library-count').textContent=list.length+' medios · '+selected.size+' seleccionados';
    $('library-select').disabled=!list.length;$('library-edit').disabled=!selected.size;$('library-clear').disabled=!selected.size;
    $('library-remove').disabled=!selected.size||selected.size>10000||[...selected].some(id=>usage().has(id));
  }
  function select(id,value){if(value)selected.add(id);else selected.delete(id);sync();}
  function openInfo(ids) {
    const media=getProject().media.filter(m=>ids.includes(m.id)&&!m.derivedFrom);if(!media.length)return;
    editingIds=media.map(m=>m.id);const one=media.length===1,m=media[0];
    $('library-info-name-row').hidden=!one;$('library-info-name').disabled=!one;$('library-info-name').value=one?m.name:'';
    binOptions($('library-info-bin'),{keep:!one});$('library-info-bin').value=one?(m.binId||'root'):'__keep__';
    $('library-info-favorite').value=one?(m.favorite?'yes':'no'):'keep';
    $('library-info-tags-toggle').hidden=one;$('library-info-change-tags').checked=one;
    $('library-info-tags').value=one?(m.tags||[]).join(', '):'';$('library-info-tags').disabled=!one;
    $('library-info-status').textContent='';$('library-info-dialog').showModal();
  }
  function openBin(id=null) {
    editingBin=id;const b=bins().find(x=>x.id===id);
    $('library-bin-name').value=b?.name||'';binOptions($('library-bin-parent'),{exclude:id});
    $('library-bin-parent').value=b?(b.parentId||'root'):(bin==='all'||bin==='root'?'root':bin);
    $('library-bin-delete').hidden=!b;$('library-bin-status').textContent='';$('library-bin-dialog').showModal();
  }
  for(const id of ['library-search','library-type','library-sort','library-favorites','library-unused'])$(id).addEventListener(id==='library-search'?'input':'change',()=>{limit=100;refresh();});
  $('library-bin').onchange=e=>{bin=e.target.value;limit=100;refresh();};
  $('library-select').onclick=()=>{const list=visible(),all=list.every(m=>selected.has(m.id));for(const m of list)all?selected.delete(m.id):selected.add(m.id);refresh();};
  $('library-clear').onclick=()=>{selected.clear();refresh();};
  $('library-edit').onclick=()=>openInfo([...selected]);
  $('library-remove').onclick=()=>{
    removing=[...selected];if(!removing.length||removing.some(id=>usage().has(id)))return;
    const ids=new Set(removing),names=getProject().media.filter(m=>ids.has(m.id)).map(m=>m.name);
    $('library-remove-description').textContent=names.length+' medios seleccionados. Se retirarán también sus medios derivados y rangos guardados. Los archivos locales se conservan y puedes deshacer el cambio. '+names.slice(0,8).join(', ');
    $('library-remove-dialog').showModal();
  };
  $('library-remove-close').onclick=()=>$('library-remove-dialog').close();
  $('library-remove-confirm').onclick=async()=>{
    if(await commit('removeMedia',{mediaIds:removing})){selected.clear();removing=[];$('library-remove-dialog').close();refresh();status('Medios retirados de la biblioteca');}
    else {$('library-remove-dialog').close();refresh();}
  };
  $('library-bin-add').onclick=()=>openBin();$('library-bin-edit').onclick=()=>openBin(bin);
  $('library-bin-close').onclick=()=>$('library-bin-dialog').close();
  $('library-bin-form').onsubmit=async e=>{
    e.preventDefault();const name=$('library-bin-name').value.trim(),parent=$('library-bin-parent').value,parentId=parent==='root'?null:parent;
    const id=editingBin||crypto.randomUUID();
    const ok=await commit(editingBin?'mediaBinUpdate':'mediaBinAdd',editingBin?{id,settings:{name,parentId}}:{id,name,parentId});
    if(ok){bin=id;$('library-bin-dialog').close();refresh();}else $('library-bin-status').textContent='Revisa el nombre y la carpeta superior.';
  };
  $('library-bin-delete').onclick=async()=>{
    const b=bins().find(x=>x.id===editingBin);if(!b)return;
    if(await commit('mediaBinDelete',{id:b.id})){bin=b.parentId||'root';$('library-bin-dialog').close();refresh();}
    else $('library-bin-status').textContent='Solo se pueden eliminar carpetas vacías.';
  };
  $('library-info-change-tags').onchange=e=>{$('library-info-tags').disabled=!e.target.checked;};
  $('library-info-close').onclick=()=>$('library-info-dialog').close();
  $('library-info-form').onsubmit=async e=>{
    e.preventDefault();const settings={},dest=$('library-info-bin').value,fav=$('library-info-favorite').value;
    if(editingIds.length===1)settings.name=$('library-info-name').value.trim();
    if(dest!=='__keep__')settings.binId=dest==='root'?null:dest;
    if(fav!=='keep')settings.favorite=fav==='yes';
    if($('library-info-change-tags').checked){settings.tags=$('library-info-tags').value.split(',').map(s=>s.trim()).filter(Boolean);
      if(!validMediaTags(settings.tags)){$('library-info-status').textContent='Usa hasta 12 etiquetas distintas de 32 caracteres.';return;}}
    if(!Object.keys(settings).length||await commit('setMediaInfo',{mediaIds:editingIds,settings})){
      $('library-info-dialog').close();selected.clear();refresh();status('Biblioteca actualizada');
    }else $('library-info-status').textContent='No se pudo guardar la información.';
  };
  return {visible,sync,selected,select,openInfo,isUsed:id=>usage().has(id),getLimit:()=>limit,more(){limit+=100;refresh();},getImportBin:()=>bin==='all'||bin==='root'?null:bin,
    reset(){bin='all';limit=100;selected.clear();$('library-search').value='';$('library-favorites').checked=false;$('library-unused').checked=false;$('library-type').value='all';}};
}
