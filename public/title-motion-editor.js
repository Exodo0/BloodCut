import {defaultTitleMotion} from './title-motion.js';

export function setupTitleMotionEditor(prefix='title') {
  const $=id=>document.getElementById(id),id=s=>prefix+'-'+s,mode=$(id('animation')),box=$(id('motion-fields'));
  const types=[['none','Sin movimiento'],['fade','Fundido'],['up','Hacia arriba'],['down','Hacia abajo'],['left','Hacia la izquierda'],['right','Hacia la derecha'],
    ['pop','Aparecer con impulso'],['zoom','Zoom'],['bounce','Rebote']];
  const eases=[['linear','Lineal'],['easeIn','Acelerar'],['easeOut','Desacelerar'],['easeInOut','Suave']];
  function select(id,items) {
    const s=document.createElement('select');s.id=id;
    for(const [value,label] of items){const o=document.createElement('option');o.value=value;o.textContent=label;s.append(o);}
    return s;
  }
  function label(parent,text,input) {
    const l=document.createElement('label');l.append(text,input);parent.append(l);
  }
  const presets={
    pop:['pop','fade',350,250,'easeOut','linear'],
    bounce:['bounce','zoom',650,300,'linear','easeIn'],
    zoom:['zoom','zoom',450,350,'easeOut','easeIn'],
    slide:['up','left',400,350,'easeOut','easeIn']
  };
  const preset=select(id('motion-preset'),[['pop','Impulso'],['bounce','Rebote'],['zoom','Zoom'],['slide','Deslizamiento']]);
  label(box,'Preajuste',preset);
  const apply=document.createElement('button');apply.type='button';apply.id=id('apply-motion-preset');apply.textContent='Aplicar preajuste';box.append(apply);
  apply.onclick=()=>{
    const [enter,exit,a,b,ae,be]=presets[preset.value];
    for(const [phase,type,ms,ease] of [['enter',enter,a,ae],['exit',exit,b,be]]) {
      $(id(phase+'-type')).value=type;$(id(phase+'-time')).value=ms/1000;$(id(phase+'-ease')).value=ease;
    }
  };
  for(const [phase,name] of [['enter','Entrada'],['exit','Salida']]) {
    const group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=name;group.append(legend);
    label(group,'Movimiento',select(id(phase+'-type'),types));
    const time=document.createElement('input');time.id=id(phase+'-time');time.type='number';time.min='.1';time.max='5';time.step='.001';time.value='.5';time.required=true;
    label(group,'Duración (s)',time);label(group,'Interpolación',select(id(phase+'-ease'),eases));box.append(group);
  }
  function update() {
    const custom=mode.value==='custom';box.hidden=!custom;$(id('duration-row')).hidden=custom;
    for(const el of box.querySelectorAll('input,select'))el.disabled=!custom;
    $(id('animation-ms')).disabled=custom;
  }
  mode.addEventListener('change',update);
  function set(t={}) {
    mode.value=t.motion?'custom':t.animation||'none';$(id('animation-ms')).value=(t.animationMs??500)/1000;
    const motion=t.motion||defaultTitleMotion();
    for(const phase of ['enter','exit']) {
      const v=motion[phase];$(id(phase+'-type')).value=v.type;$(id(phase+'-time')).value=v.durationMs/1000;
      $(id(phase+'-ease')).value=v.easing;
    }
    update();
  }
  function read() {
    const motion=mode.value==='custom'?Object.fromEntries(['enter','exit'].map(p=>[p,{type:$(id(p+'-type')).value,
      durationMs:Math.round(+$(id(p+'-time')).value*1000),easing:$(id(p+'-ease')).value}])):null;
    return {animation:motion?'none':mode.value,animationMs:Math.round(+$(id('animation-ms')).value*1000),motion};
  }
  set();return {set,read};
}
