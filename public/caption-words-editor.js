import {captionWords,captionWordParts,makeWordHighlight,scaleWordHighlight,validWordHighlight,wordColorAt} from './caption-words.js';

export function setupCaptionWordsEditor() {
  const $=id=>document.getElementById('caption-words-'+id);
  const text=()=>document.getElementById('caption-text').value;
  const length=()=>Math.round(+document.getElementById('caption-end').value*1000)-Math.round(+document.getElementById('caption-start').value*1000);
  const dialog=$('dialog');
  let draft=null,source='',duration=0,rows=[];
  function read() {
    if(!draft)return null;
    const value=source===text()?scaleWordHighlight(draft,source,duration,length()):makeWordHighlight(text(),length(),draft);
    return value||undefined;
  }
  function summary() {
    const value=read();
    $('summary').textContent=value?(value.mode==='active'?'Palabra actual':'Acumulativo')+' · '+value.words.length+' palabras':value===undefined?'Revisa el texto y la duración del resaltado.':'Sin resaltado por palabras.';
  }
  function set(cap) {
    draft=cap?.wordHighlight?structuredClone(cap.wordHighlight):null;
    source=cap?.text||'';duration=cap?cap.endMs-cap.startMs:0;summary();
  }
  function options() {return {mode:$('mode').value,color:$('color').value,baseColor:$('base').value};}
  function current() {
    return {...options(),words:rows.map(r=>({startMs:Math.round(+r[0].value*1000),endMs:Math.round(+r[1].value*1000)}))};
  }
  function preview() {
    const h=current(),off=$('mode').value==='none',valid=off||validWordHighlight(h,text(),length());
    $('save').disabled=!valid;
    $('error').textContent=valid?'':'Usa tiempos ordenados dentro del subtítulo. El texto admite hasta 120 palabras y no puede contener barras inversas ni llaves.';
    const node=$('preview');node.replaceChildren();
    const elapsed=Math.round(+$('seek').value*1000);
    for(const p of captionWordParts(text())) {
      const span=document.createElement('span');span.textContent=p.text;
      span.style.color=!off&&valid&&p.index!=null?wordColorAt(h,p.index,elapsed):h.baseColor;
      node.append(span);
    }
    $('times').hidden=off;$('distribute').hidden=off;
  }
  function renderTimes(h) {
    const node=$('times');node.replaceChildren();rows=[];
    captionWords(text()).forEach((word,i)=>{
      const row=document.createElement('div');row.className='caption-word-row';
      const name=document.createElement('span');name.textContent=word;row.append(name);
      const inputs=[];
      for(const [key,label] of [['startMs','Inicio'],['endMs','Fin']]) {
        const input=document.createElement('input');input.type='number';input.min='0';input.max=String(Math.max(0,length())/1000);input.step='.001';
        input.value=String((h?.words[i]?.[key]??0)/1000);input.setAttribute('aria-label',label+' de '+word);input.oninput=preview;
        row.append(input);inputs.push(input);
      }
      rows.push(inputs);node.append(row);
    });
    preview();
  }
  function distribute() {renderTimes(makeWordHighlight(text(),length(),options()));}
  $('open').onclick=()=>{
    if(!text().trim()||length()<1){$('summary').textContent='Escribe el texto y define un intervalo válido primero.';return;}
    const h=read()||makeWordHighlight(text(),length());
    $('mode').value=h?.mode||'active';$('color').value=h?.color||'#ff665d';$('base').value=h?.baseColor||'#ffffff';
    $('seek').max=String(length()/1000);$('seek').value='0';renderTimes(h);dialog.showModal();
  };
  $('mode').onchange=()=>{if($('mode').value!=='none'&&!rows.length)distribute();else preview();};
  $('color').oninput=$('base').oninput=$('seek').oninput=preview;
  $('distribute').onclick=distribute;
  $('close').onclick=()=>dialog.close();
  $('save').onclick=()=>{
    const h=$('mode').value==='none'?null:current();
    if(h&&!validWordHighlight(h,text(),length()))return;
    draft=h;source=text();duration=length();summary();dialog.close();
  };
  for(const id of ['caption-text','caption-start','caption-end'])document.getElementById(id).addEventListener('input',summary);
  return {set,read,summary};
}
