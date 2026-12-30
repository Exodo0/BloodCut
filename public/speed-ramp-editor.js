import {rampPresets,presetRamp,rampGraph,rampPosition,rampCoordinate,moveRampPoint,
  insertRampPoint,rampDuration,rampPath,setRampEasing} from './speed-ramp.js';
import {rateAtSource} from './retiming.js';

export function setupSpeedRamp({getClip,save}) {
  const $=id=>document.getElementById(id),field=k=>$('speed-ramp-'+k);
  const dialog=field('dialog'),graph=field('graph'),ns='http://www.w3.org/2000/svg';
  let clip=null,points=[],index=0,fixed=false,drag=null;
  const node=(tag,attrs,text)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text)n.textContent=text;return n;};
  for(const p of rampPresets){const o=document.createElement('option');o.value=p.id;o.textContent=p.name;field('preset').append(o);}
  function custom(){fixed=false;field('preset').value='custom';}
  function render() {
    graph.replaceChildren();
    const g=rampGraph;
    for(const rate of [25,50,100,200,400]) {
      const {y}=rampPosition(0,rate);
      graph.append(node('path',{d:'M'+g.left+' '+y+'H'+(g.left+g.width),class:'ramp-grid'}));
      graph.append(node('text',{x:g.left-6,y:y+4,'text-anchor':'end',class:'ramp-label'},rate+'%'));
    }
    for(const at of [0,250,500,750,1000]) {
      const {x}=rampPosition(at,100);
      graph.append(node('path',{d:'M'+x+' '+g.top+'V'+(g.top+g.height),class:'ramp-grid'}));
      graph.append(node('text',{x,y:229,'text-anchor':'middle',class:'ramp-label'},at/10+'%'));
    }
    graph.append(node('path',{d:rampPath(points),class:'ramp-line'}));
    points.forEach((p,i)=>{
      const {x,y}=rampPosition(p.at,p.rate);
      graph.append(node('circle',{cx:x,cy:y,r:i===index?7:5,'data-index':i,class:'ramp-point'+(i===index?' active':'')}));
    });
    const select=field('point');select.replaceChildren();
    points.forEach((p,i)=>{const o=document.createElement('option');o.value=i;o.textContent=(i+1)+' · '+p.at/10+'%';select.append(o);});
    select.value=index;field('at').value=Number((points[index].at/10).toFixed(6));field('rate').value=Number(points[index].rate.toFixed(4));
    field('at').disabled=index===0||index===points.length-1;
    field('remove').disabled=field('at').disabled;field('add').disabled=points.length>=12;
    field('easing').disabled=index===points.length-1;
    field('easing').value=points[index].easing||'linear';
    field('strength').disabled=field('preset').value==='custom';
    field('strength-value').textContent=field('strength').value+'%';
    const original=clip.outMs-clip.inMs,old=rampDuration(clip,clip.speedCurve??null),next=rampDuration(clip,fixed?null:points);
    field('duration').textContent='Origen '+(original/1000).toFixed(3)+' s · Duración actual '+(old/1000).toFixed(3)+' s · Nueva '+(next/1000).toFixed(3)+' s';
  }
  function coordinate(e) {
    const p=graph.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const v=p.matrixTransform(graph.getScreenCTM().inverse());return {x:v.x,y:v.y,...rampCoordinate(v.x,v.y)};
  }
  function insert(at,rate) {
    const next=insertRampPoint(points,at,rate);if(!next)return false;
    points=next.points;index=next.index;custom();render();return true;
  }
  function change(at,rate) {points=moveRampPoint(points,index,{at,rate});custom();render();}
  function remove(){if(index>0&&index<points.length-1){points.splice(index,1);index=Math.min(index,points.length-1);custom();render();}}
  field('open').onclick=()=>{
    clip=getClip();if(!clip)return;
    field('status').textContent='';
    points=structuredClone(clip.speedCurve||[{at:0,rate:clip.speedPct??100},{at:1000,rate:clip.speedPct??100}]);
    fixed=!clip.speedCurve;index=0;drag=null;field('preset').value='custom';field('strength').value=100;
    render();dialog.showModal();graph.focus();
  };
  graph.onpointerdown=e=>{
    if(e.button!==0)return;
    const pos=coordinate(e),target=e.target.getAttribute('data-index');
    if(target!=null)index=Number(target);
    else {
      if(pos.x<rampGraph.left||pos.x>rampGraph.left+rampGraph.width||pos.y<rampGraph.top||pos.y>rampGraph.top+rampGraph.height)return;
      if(!insert(pos.at,pos.rate))return;
    }
    drag=e.pointerId;graph.setPointerCapture(e.pointerId);render();
  };
  graph.onpointermove=e=>{if(drag===e.pointerId){const p=coordinate(e);change(p.at,p.rate);}};
  graph.onpointerup=graph.onpointercancel=()=>{drag=null;};
  graph.onkeydown=e=>{
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();const p=points[index],n=e.shiftKey?10:1;
    change(p.at+(e.key==='ArrowRight'?n:e.key==='ArrowLeft'?-n:0),p.rate+(e.key==='ArrowUp'?n:e.key==='ArrowDown'?-n:0));
  };
  field('point').onchange=()=>{index=Number(field('point').value);render();};
  field('at').onchange=field('rate').onchange=()=>{
    if(field('at').checkValidity()&&field('rate').checkValidity()&&field('at').value!==''&&field('rate').value!=='')
      change(Math.round(Number(field('at').value)*10),Number(field('rate').value));
    else render();
  };
  function preset(){const p=presetRamp(field('preset').value,Number(field('strength').value));if(p){points=p;index=0;fixed=false;render();}}
  field('preset').onchange=preset;field('strength').oninput=preset;
  field('add').onclick=()=>{
    let i=1;for(let j=2;j<points.length;j++)if(points[j].at-points[j-1].at>points[i].at-points[i-1].at)i=j;
    const at=Math.round((points[i-1].at+points[i].at)/2);
    insert(at,Math.round(rateAtSource({inMs:0,outMs:1000,speedCurve:points},at)*100));
  };
  field('remove').onclick=remove;
  field('easing').onchange=()=>{points=setRampEasing(points,index,field('easing').value);custom();render();};
  field('smooth-all').onclick=()=>{points=setRampEasing(points,0,'smooth',true);custom();render();};
  field('reset').onclick=()=>{const rate=clip.speedPct??100;points=[{at:0,rate},{at:1000,rate}];index=0;custom();fixed=true;render();};
  field('close').onclick=()=>dialog.close();
  field('save').onclick=async()=>{
    field('save').disabled=true;
    try{
      if(await save(clip.id,fixed?null:structuredClone(points)))dialog.close();
      else field('status').textContent='No se pudo aplicar. Revisa los límites del clip y el espacio en la pista.';
    }
    finally{field('save').disabled=false;}
  };
}
