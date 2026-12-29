import {defaultExtraMask,validExtraMasks} from './multi-mask.js';

export function setupMultiMaskEditor({getClip,save}) {
  const $=id=>document.getElementById('multi-mask-'+id),dialog=$('dialog');
  let draft=[];
  function render() {
    $('rows').replaceChildren();
    draft.forEach((m,i)=>{
      const row=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Máscara '+(i+2);row.append(legend);
      const field=(key,label,options,min,max)=>{
        const l=document.createElement('label');l.textContent=label;
        const input=document.createElement(options?'select':'input');
        if(options)for(const [value,text] of options){const o=document.createElement('option');o.value=value;o.textContent=text;input.append(o);}
        else {input.type=key==='inverted'?'checkbox':'number';if(key!=='inverted'){input.min=min;input.max=max;input.step='1';input.required=true;}}
        if(key==='inverted')input.checked=m[key];else input.value=m[key];
        input.oninput=()=>{m[key]=key==='inverted'?input.checked:options?input.value:Number(input.value);};l.append(input);row.append(l);
      };
      field('operation','Combinar',[['subtract','Restar'],['intersect','Intersecar'],['add','Añadir']]);
      field('type','Forma',[['ellipse','Elipse'],['rectangle','Rectángulo']]);
      for(const [key,label,min] of [['x','Centro X (%)',0],['y','Centro Y (%)',0],['width','Ancho (%)',1],['height','Alto (%)',1],['feather','Suavizado (%)',0]])field(key,label,null,min,100);
      field('inverted','Invertir',null);
      const remove=document.createElement('button');remove.type='button';remove.textContent='Eliminar máscara';remove.onclick=()=>{draft.splice(i,1);render();};row.append(remove);
      $('rows').append(row);
    });
    $('add').disabled=draft.length>=3;
  }
  $('open').onclick=()=>{const c=getClip();if(!c||c.maskType==='none')return;
    draft=structuredClone(c.extraMasks||[]);render();$('status').textContent='';dialog.showModal();};
  $('add').onclick=()=>{if(draft.length<3){draft.push(defaultExtraMask());render();}};
  $('close').onclick=()=>dialog.close();
  $('form').onsubmit=async e=>{e.preventDefault();if(!validExtraMasks(draft)){$('status').textContent='Revisa las medidas.';return;}
    if(await save(draft))dialog.close();else $('status').textContent='No se pudieron guardar las máscaras.';};
}
