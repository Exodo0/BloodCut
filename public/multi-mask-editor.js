import {defaultExtraMask,validExtraMasks,extraMaskAt} from './multi-mask.js';
import {boundFields,validBoundsKeys} from './mask-bounds.js';
import {easings} from './interpolation.js';
import {duration} from './editing.js';

export function setupMultiMaskEditor({getClip,getPosition,seekTo,save}) {
  const $=id=>document.getElementById('multi-mask-'+id),dialog=$('dialog');
  let draft=[],clip=null,indices=new WeakMap();
  function render() {
    $('rows').replaceChildren();
    draft.forEach((m,i)=>{
      const row=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Máscara '+(i+2);row.append(legend);
      const keyIndex=indices.get(m)||0,active=m.keys?.[keyIndex]||m;
      const field=(key,label,options,min,max)=>{
        const l=document.createElement('label');l.textContent=label;
        const input=document.createElement(options?'select':'input');
        if(options)for(const [value,text] of options){const o=document.createElement('option');o.value=value;o.textContent=text;input.append(o);}
        else {input.type=key==='inverted'?'checkbox':'number';if(key!=='inverted'){input.min=min;input.max=max;input.step='1';input.required=true;}}
        const target=boundFields.includes(key)?active:m;
        if(target!==m)input.step='any';
        if(key==='inverted')input.checked=target[key];else input.value=target[key];
        input.oninput=()=>{target[key]=key==='inverted'?input.checked:options?input.value:Number(input.value);};l.append(input);row.append(l);
      };
      field('operation','Combinar',[['subtract','Restar'],['intersect','Intersecar'],['add','Añadir']]);
      field('type','Forma',[['ellipse','Elipse'],['rectangle','Rectángulo']]);
      for(const [key,label,min] of [['x','Centro X (%)',0],['y','Centro Y (%)',0],['width','Ancho (%)',1],['height','Alto (%)',1],['feather','Suavizado (%)',0]])field(key,label,null,min,100);
      field('inverted','Invertir',null);
      const controls=document.createElement('div');controls.className='multi-mask-key-controls';
      const button=(label,fn,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;b.onclick=fn;controls.append(b);};
      const keys=m.keys||[];
      if(keys.length) {
        const label=document.createElement('label');label.textContent='Fotograma clave';
        const select=document.createElement('select');keys.forEach((k,j)=>{const o=document.createElement('option');o.value=j;o.textContent=(k.timeMs/1000).toFixed(3)+' s';select.append(o);});
        select.value=String(keyIndex);select.onchange=()=>{indices.set(m,+select.value);seekTo(clip.startMs+keys[+select.value].timeMs);render();};label.append(select);controls.append(label);
        const timeLabel=document.createElement('label');timeLabel.textContent='Tiempo (s)';const time=document.createElement('input');
        time.type='number';time.min='0';time.max=String(duration(clip)/1000);time.step='.001';time.required=true;time.value=String(active.timeMs/1000);
        time.onchange=()=>{const t=Math.round(+time.value*1000),next=keys.map(k=>k===active?{...k,timeMs:t}:k).sort((a,b)=>a.timeMs-b.timeMs);
          if(!validBoundsKeys(next,duration(clip))){time.value=String(active.timeMs/1000);$('status').textContent='Usa tiempos distintos dentro del clip.';return;}
          m.keys=next;indices.set(m,next.findIndex(k=>k.timeMs===t));$('status').textContent='';render();};timeLabel.append(time);controls.append(timeLabel);
        const easeLabel=document.createElement('label');easeLabel.textContent='Interpolación';const ease=document.createElement('select');
        for(const v of easings){const o=document.createElement('option');o.value=v;o.textContent=({linear:'Lineal',easeIn:'Entrada suave',easeOut:'Salida suave',easeInOut:'Suave'})[v];ease.append(o);}
        ease.value=active.easing||'linear';ease.onchange=()=>{active.easing=ease.value;delete active.easeFrom;delete active.easeTo;};easeLabel.append(ease);controls.append(easeLabel);
        button('Quitar clave',()=>{keys.splice(keyIndex,1);indices.set(m,Math.max(0,keyIndex-1));render();},keys.length<=1);
        button('Quitar animación',()=>{for(const f of boundFields)m[f]=Math.round(active[f]);delete m.keys;indices.delete(m);render();});
      }
      button(keys.length?'Añadir clave':'Animar límites',()=>{
        if(!keys.length){m.keys=[{timeMs:0,...Object.fromEntries(boundFields.map(f=>[f,m[f]])),easing:'linear'}];indices.set(m,0);render();return;}
        const len=duration(clip);let t=Math.max(0,Math.min(len,Math.round(getPosition()-clip.startMs)));
        if(keys.some(k=>k.timeMs===t)) {
          const times=[...new Set([0,...keys.map(k=>k.timeMs),len])].sort((a,b)=>a-b);let gap=0;
          for(let j=1;j<times.length;j++)if(times[j]-times[j-1]>gap){gap=times[j]-times[j-1];t=Math.round((times[j]+times[j-1])/2);}
          if(gap<2)return;
        }
        const k={timeMs:t,...extraMaskAt(m,t),easing:'linear'};keys.push(k);keys.sort((a,b)=>a.timeMs-b.timeMs);
        const i=keys.indexOf(k),a=keys[i-1],b=keys[i+1];
        if(a&&b) {
          const lo=a.easeFrom??0,hi=a.easeTo??1,mid=lo+(hi-lo)*(t-a.timeMs)/(b.timeMs-a.timeMs);
          k.easing=a.easing||'linear';k.easeFrom=mid;k.easeTo=hi;a.easeFrom=lo;a.easeTo=mid;
        }
        indices.set(m,keys.indexOf(k));seekTo(clip.startMs+t);render();
      },keys.length>=100);
      row.append(controls);
      const remove=document.createElement('button');remove.type='button';remove.textContent='Eliminar máscara';remove.onclick=()=>{draft.splice(i,1);render();};row.append(remove);
      $('rows').append(row);
    });
    $('add').disabled=draft.length>=3;
  }
  $('open').onclick=()=>{const c=getClip();if(!c||c.maskType==='none')return;
    clip=c;indices=new WeakMap();draft=structuredClone(c.extraMasks||[]);render();$('status').textContent='';dialog.showModal();};
  $('add').onclick=()=>{if(draft.length<3){draft.push(defaultExtraMask());render();}};
  $('close').onclick=()=>dialog.close();
  $('form').onsubmit=async e=>{e.preventDefault();if(!validExtraMasks(draft,duration(clip))){$('status').textContent='Revisa las medidas y los tiempos.';return;}
    if(await save(draft))dialog.close();else $('status').textContent='No se pudieron guardar las máscaras.';};
}
