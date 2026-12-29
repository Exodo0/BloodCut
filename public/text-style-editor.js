import {builtinTextStyles} from './text-styles.js';
import {typographyCss,titleCssColor} from './typography.js';
export function setupTextStyleEditor({getProject,getSelectedText,commit}) {
  const $=id=>document.getElementById(id),dialog=$('text-styles-dialog'),kind=$('text-style-kind'),styles=$('text-style-select'),source=$('text-style-source'),list=$('text-style-items');
  const items=()=>getProject()?.[kind.value==='title'?'titles':'captions']||[];
  const allStyles=()=>[...builtinTextStyles,...(getProject()?.textStyles||[]).filter(s=>s.kind===kind.value)];
  const chosen=()=>allStyles().find(s=>s.id===styles.value);
  const message=s=>$('text-style-status').textContent=s;
  function option(select,value,label){const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);}
  function preview() {
    const s=chosen(),sample=$('text-style-preview').querySelector('span');if(!s)return;
    typographyCss(sample,s.typography);
    sample.textContent=items().find(x=>x.id===source.value)?.text.slice(0,80)||'Vista previa';
    sample.style.color=kind.value==='title'?titleCssColor(s.color):s.captionStyle==='highlight'?'yellow':'white';
    $('text-style-preview').style.background=(kind.value==='title'?s.box:true)?'rgba(0,0,0,'+s.typography.boxOpacity/100+')':'transparent';
    const custom=s.kind!=='both';$('text-style-rename').disabled=$('text-style-delete').disabled=!custom;
  }
  function refresh(prefer,keepSelection=false) {
    const previous=styles.value,oldSource=source.value;
    const checked=new Set(keepSelection?boxes().filter(b=>b.checked).map(b=>b.value):[]);
    styles.replaceChildren();for(const s of allStyles())option(styles,s.id,s.name);
    if(allStyles().some(s=>s.id===(prefer||previous)))styles.value=prefer||previous;
    source.replaceChildren();for(const t of items())option(source,t.id,t.text.slice(0,65)+' · '+(t.startMs/1000).toFixed(2)+' s');
    if(items().some(t=>t.id===oldSource))source.value=oldSource;
    list.replaceChildren();const selected=getSelectedText();
    for(const t of items()) {
      const row=document.createElement('label'),box=document.createElement('input');
      row.className='check-label';box.type='checkbox';box.value=t.id;box.checked=keepSelection?checked.has(t.id):selected?.kind===kind.value&&selected.id===t.id;
      box.onchange=update;row.append(box,document.createTextNode(t.text.slice(0,80)+' · '+(t.startMs/1000).toFixed(2)+' s'));list.append(row);
    }
    $('text-style-save').disabled=!items().length;preview();update();
  }
  const boxes=()=>[...list.querySelectorAll('input')];
  function update() {$('text-style-apply').disabled=!boxes().some(b=>b.checked);}
  function open(k){kind.value=k;message('');$('text-style-name').value='';refresh();dialog.showModal();}
  $('title-styles-open').onclick=()=>open('title');$('caption-styles-open').onclick=()=>open('caption');
  kind.onchange=()=>refresh();styles.onchange=()=>{preview();if(chosen()?.kind!=='both')$('text-style-name').value=chosen().name;};
  source.onchange=preview;
  $('text-style-all').onclick=()=>{boxes().forEach(b=>b.checked=true);update();};
  $('text-style-none').onclick=()=>{boxes().forEach(b=>b.checked=false);update();};
  const send=async(type,args)=>{
    const ok=await commit(type,{...args,expectedRevision:getProject().revision});
    message(ok?'Estilos actualizados.':'No se pudo guardar. Revisa la selección.');return ok;
  };
  $('text-style-save').onclick=async()=>{
    const name=$('text-style-name').value.trim();if(!name||!source.value){message('Elige un texto y escribe un nombre.');return;}
    if(await send('saveTextStyle',{kind:kind.value,sourceId:source.value,name}))refresh(getProject().textStyles.at(-1).id,true);
  };
  $('text-style-rename').onclick=async()=>{
    const name=$('text-style-name').value.trim();if(!name||chosen()?.kind==='both')return;
    if(await send('renameTextStyle',{id:styles.value,name}))refresh(undefined,true);
  };
  $('text-style-delete').onclick=async()=>{
    if(chosen()?.kind==='both')return;
    if(await send('deleteTextStyle',{id:styles.value}))refresh(undefined,true);
  };
  $('text-style-apply').onclick=async()=>{
    const ids=boxes().filter(b=>b.checked).map(b=>b.value);
    if(ids.length&&await send('applyTextStyle',{kind:kind.value,ids,styleId:styles.value}))dialog.close();
  };
  $('text-style-close').onclick=()=>dialog.close();
}
