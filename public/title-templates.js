import {defaultTypography} from './typography.js';

const layer=(text,x,y,size,color,font,weight,enter,exit,from=0,to=1,box=false)=>({
  text,x,y,size,color,font,weight,enter,exit,from,to,box
});
// Original designs. Layer times are fractions of the template duration.
export const titleTemplates=[
  {id:'eclipse',name:'Apertura Eclipse',headline:'Una nueva historia',subtitle:'PRESENTA',accent:'#ff665d',durationMs:4000,layers:[
    layer('subtitle',.5,.38,42,'accent','mono','bold','fade','fade'),
    layer('headline',.5,.48,100,'white','serif','bold','zoom','fade',.06,1)]},
  {id:'lower',name:'Nombre en pantalla',headline:'Nombre Apellido',subtitle:'Profesión o cargo',accent:'#ff665d',durationMs:5000,layers:[
    layer('headline',.5,.74,76,'white','sans','bold','left','fade',0,1,true),
    layer('subtitle',.5,.81,44,'accent','mono','regular','left','fade',.08,1,true)]},
  {id:'chapter',name:'Capítulo',headline:'El comienzo',subtitle:'CAPÍTULO 01',accent:'#ff665d',durationMs:4500,layers:[
    layer('subtitle',.5,.36,48,'accent','mono','bold','up','fade'),
    layer('headline',.5,.47,96,'white','serif','bold','up','fade',.08,1)]},
  {id:'impact',name:'Impacto',headline:'Mira esto',subtitle:'EN PRIMICIA',accent:'#ffc06b',durationMs:3000,layers:[
    layer('headline',.5,.46,120,'accent','sans','bold','pop','zoom'),
    layer('subtitle',.5,.56,40,'white','mono','bold','fade','fade',.12,1)]},
  {id:'quote',name:'Cita editorial',headline:'Las historias nos conectan',subtitle:'AUTOR',accent:'#ff806e',durationMs:6000,layers:[
    layer('headline',.5,.43,72,'white','serif','regular','fade','fade'),
    layer('subtitle',.5,.57,40,'accent','mono','bold','up','fade',.12,1)]},
  {id:'outro',name:'Cierre',headline:'Gracias por ver',subtitle:'SÍGUEME PARA MÁS',accent:'#ff665d',durationMs:4000,layers:[
    layer('headline',.5,.44,96,'white','sans','bold','up','fade'),
    layer('subtitle',.5,.55,42,'accent','mono','bold','fade','fade',.15,1)]}
];
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const validTemplateSettings=s=>!!s&&typeof s==='object'&&
  Object.keys(s).every(k=>['headline','subtitle','accent','durationMs'].includes(k))&&
  typeof s.headline==='string'&&s.headline.trim().length>0&&s.headline.length<=160&&
  typeof s.subtitle==='string'&&s.subtitle.length<=160&&/^#[0-9a-f]{6}$/i.test(s.accent)&&
  Number.isSafeInteger(s.durationMs)&&s.durationMs>=1000&&s.durationMs<=30000;
export function validTitleTemplates(items) {
  return items==null||(Array.isArray(items)&&items.length<=30&&new Set(items.map(t=>t?.id)).size===items.length&&
    items.every(t=>t&&idPattern.test(t.id)&&typeof t.name==='string'&&t.name.trim().length>0&&t.name.length<=80&&
      titleTemplates.some(b=>b.id===t.baseId)&&validTemplateSettings(t.settings)));
}
export function resolveTitleTemplate(id,custom=[]) {
  const saved=custom.find(t=>t.id===id),base=titleTemplates.find(t=>t.id===(saved?.baseId||id));
  if(!base)return null;
  const {headline,subtitle,accent,durationMs}=base;
  return {id,name:saved?.name||base.name,baseId:base.id,layers:base.layers,
    settings:saved?.settings||{headline,subtitle,accent,durationMs}};
}
export function buildTitleTemplate(id,custom,settings,startMs) {
  const t=resolveTitleTemplate(id,custom);
  if(!t||!validTemplateSettings(settings)||!Number.isSafeInteger(startMs)||startMs<0||
    !Number.isSafeInteger(startMs+settings.durationMs))return null;
  return t.layers.filter(l=>settings[l.text].trim()).map(l=>{
    const start=startMs+Math.round(settings.durationMs*l.from),end=startMs+Math.round(settings.durationMs*l.to);
    const phase=type=>({type,durationMs:Math.min(600,Math.max(100,Math.floor((end-start)/3))),easing:'easeOut'});
    return {text:settings[l.text],startMs:start,endMs:end,x:l.x,y:l.y,size:l.size,
      color:l.color==='accent'?settings.accent:l.color,box:l.box,animation:'none',animationMs:500,
      typography:{...defaultTypography(),font:l.font,weight:l.weight,boxOpacity:75},
      motion:{enter:phase(l.enter),exit:phase(l.exit)}};
  });
}
