import {defaultClipMotion} from './clip-motion.js';

const types=[['none','Sin animación'],['fade','Fundido'],['left','Izquierda'],['right','Derecha'],
  ['up','Arriba'],['down','Abajo'],['zoomIn','Acercar'],['zoomOut','Alejar']];
const easings=[['linear','Lineal'],['easeIn','Acelerar'],['easeOut','Desacelerar'],['easeInOut','Suave']];
export function setupClipMotionEditor({getClip,save}) {
  const $=id=>document.getElementById(id),fields=$('clip-motion-fields');
  const select=(id,options)=>{
    const el=document.createElement('select');el.id=id;
    for(const [value,label] of options)el.add(new Option(label,value));
    return el;
  };
  for(const [key,label] of [['enter','Entrada'],['exit','Salida']]) {
    const group=document.createElement('div');group.className='inspector-fields';
    const heading=document.createElement('h4');heading.textContent=label;group.append(heading);
    const field=(name,control)=>{const l=document.createElement('label');l.append(name,control);group.append(l);};
    field('Movimiento',select('motion-'+key+'-type',types));
    const time=document.createElement('input');time.id='motion-'+key+'-time';time.type='number';
    time.min='.1';time.max='5';time.step='.1';time.required=true;field('Duración (s)',time);
    field('Curva',select('motion-'+key+'-ease',easings));fields.append(group);
  }
  $('clip-motion-form').onsubmit=e=>{
    e.preventDefault();const clip=getClip();if(!clip)return;
    const read=k=>({type:$('motion-'+k+'-type').value,durationMs:Math.round(+$('motion-'+k+'-time').value*1000),easing:$('motion-'+k+'-ease').value});
    save(clip.id,{clipMotion:{enter:read('enter'),exit:read('exit')}});
  };
  $('clip-motion-clear').onclick=()=>{const clip=getClip();if(clip)save(clip.id,{clipMotion:null});};
  return clip=>{
    const m=clip?.clipMotion||defaultClipMotion();
    for(const k of ['enter','exit']) {
      $('motion-'+k+'-type').value=m[k].type;
      $('motion-'+k+'-time').value=String(m[k].durationMs/1000);
      $('motion-'+k+'-ease').value=m[k].easing;
    }
    $('clip-motion-clear').disabled=!clip?.clipMotion;
  };
}
