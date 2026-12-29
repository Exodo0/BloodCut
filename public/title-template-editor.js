import {titleTemplates,resolveTitleTemplate,validTemplateSettings,buildTitleTemplate} from './title-templates.js';
import {titleMotion} from './title-motion.js';
import {typographyCss,titleCssColor} from './typography.js';
import {resolveCanvas} from './canvas-formats.js';

export function setupTitleTemplates({getProject,getPosition,commit}) {
  const $=id=>document.getElementById(id),f=k=>$('title-templates-'+k),dialog=f('dialog');
  let selected=titleTemplates[0].id;
  const custom=()=>getProject()?.titleTemplates||[];
  const settings=()=>({headline:f('headline').value,subtitle:f('subtitle').value,accent:f('accent').value,
    durationMs:Math.round(Number(f('duration').value)*1000)});
  const message=s=>{f('status').textContent=s;};
  function list() {
    f('list').replaceChildren();
    for(const t of [...titleTemplates,...custom()]) {
      const button=document.createElement('button'),swatch=document.createElement('span');
      button.type='button';button.className='title-template-card';button.setAttribute('aria-pressed',String(t.id===selected));
      swatch.className='title-template-swatch';swatch.style.background=resolveTitleTemplate(t.id,custom()).settings.accent;
      button.append(swatch,document.createTextNode(t.name));
      button.onclick=()=>{selected=t.id;fill();};f('list').append(button);
    }
  }
  function preview() {
    const s=settings(),canvas=resolveCanvas(getProject()),stage=f('preview');
    stage.style.aspectRatio=canvas.width+' / '+canvas.height;
    stage.style.width='min(100%, '+Math.round(240*canvas.width/canvas.height)+'px)';
    stage.replaceChildren();
    f('apply').disabled=f('save').disabled=!validTemplateSettings(s);
    if(!validTemplateSettings(s))return;
    const layers=buildTitleTemplate(selected,custom(),s,0)||[],time=s.durationMs*Number(f('position').value)/100;
    for(const t of layers) {
      if(time<t.startMs||time>=t.endMs)continue;
      const m=titleMotion(t,time),node=document.createElement('span');
      node.className='title-template-text'+(t.box?' boxed':'');node.textContent=t.text;
      typographyCss(node,t.typography);node.style.color=titleCssColor(t.color);
      node.style.fontSize=(t.size/10.8)+'cqw';node.style.left=(t.x+m.x)*100+'%';node.style.top=(t.y+m.y)*100+'%';
      node.style.opacity=m.opacity;node.style.transform='translate(-50%,-50%) scale('+(m.scale||1)+')';
      stage.append(node);
    }
  }
  function fill() {
    const t=resolveTitleTemplate(selected,custom());if(!t)return;
    const s=t.settings;
    f('headline').value=s.headline;f('subtitle').value=s.subtitle;f('accent').value=s.accent;
    f('duration').value=s.durationMs/1000;f('name').value=custom().some(x=>x.id===selected)?t.name:'';
    f('delete').disabled=!custom().some(x=>x.id===selected);
    list();preview();message('');
  }
  f('open').onclick=()=>{
    selected=resolveTitleTemplate(selected,custom())?selected:titleTemplates[0].id;
    f('start').value=(Math.max(0,Math.round(getPosition()))/1000).toFixed(3);
    f('position').value=40;fill();dialog.showModal();
  };
  for(const k of ['headline','subtitle','accent','duration','position'])f(k).oninput=preview;
  f('cursor').onclick=()=>{f('start').value=(Math.max(0,Math.round(getPosition()))/1000).toFixed(3);};
  f('save').onclick=async()=>{
    const name=f('name').value.trim(),s=settings();
    if(!name||!validTemplateSettings(s)){message('Escribe un nombre y revisa los campos.');return;}
    if(await commit('saveTitleTemplate',{templateId:selected,name,settings:s})){
      selected=custom().at(-1).id;fill();message('Diseño guardado en el proyecto.');
    }else message('No se pudo guardar el diseño.');
  };
  f('delete').onclick=async()=>{
    if(!custom().some(t=>t.id===selected)||!confirm('¿Eliminar este diseño personal?'))return;
    if(await commit('deleteTitleTemplate',{id:selected})){selected=titleTemplates[0].id;fill();message('Diseño eliminado.');}
  };
  f('apply').onclick=async()=>{
    const s=settings(),startMs=Math.round(Number(f('start').value)*1000);
    if(!validTemplateSettings(s)||!Number.isSafeInteger(startMs)||startMs<0){message('Revisa el inicio y la duración.');return;}
    f('apply').disabled=true;
    try {
      if(await commit('applyTitleTemplate',{templateId:selected,settings:s,startMs}))dialog.close();
      else message('No se pudo añadir el diseño.');
    }finally{f('apply').disabled=false;}
  };
  f('close').onclick=()=>dialog.close();
}
