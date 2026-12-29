import {bezierFromPoints,defaultBezier,bezierAt,bezierPath,splitBezier,validBezier,validMaskKeys,sliceMaskKeys} from './bezier.js';
import {duration} from './editing.js';
import {defaultPolygon} from './masks.js';
export function setupBezierEditor({getClip,getCanvas,getSource,getPosition,seekTo,save}) {
  const $=id=>document.getElementById(id),dialog=$('bezier-dialog'),stage=$('bezier-stage'),handles=$('bezier-handles');
  const canvas=$('bezier-background');let keys=[],ki=0,pi=0,clip=null,source=null,drag=null;
  const clamp=n=>Math.max(0,Math.min(1000,Math.round(n)));
  const frame=()=>keys[ki],point=()=>frame()?.points[pi];
  function drawSource() {
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    ctx.fillStyle='#15151b';ctx.fillRect(0,0,w,h);
    const sw=source?.videoWidth||source?.naturalWidth,sh=source?.videoHeight||source?.naturalHeight;if(!sw||!sh||!clip)return;
    const cover=clip.fit==='cover',scale=(cover?Math.max:Math.min)(w/sw,h/sh),dw=sw*scale,dh=sh*scale;
    const x=(w-dw)*(cover?(clip.cropX??50)/100:.5),y=(h-dh)*(cover?(clip.cropY??50)/100:.5);
    ctx.save();ctx.translate(w/2,h/2);ctx.rotate((clip.rotation||0)*Math.PI/180);ctx.scale(clip.flipX?-1:1,clip.flipY?-1:1);ctx.translate(-w/2,-h/2);
    try{ctx.drawImage(source,x,y,dw,dh);}catch{}ctx.restore();
  }
  function bindSource() {
    for(const e of ['loadeddata','seeked','load'])source?.removeEventListener(e,drawSource);
    seekTo(clip.startMs+Math.min(duration(clip)-1,frame().timeMs));source=getSource(clip);
    for(const e of ['loadeddata','seeked','load'])source?.addEventListener(e,drawSource);
    drawSource();
  }
  function outline() {
    const points=frame().points,p=point();
    $('bezier-outline').setAttribute('d',bezierPath(points));
    $('bezier-tangents').setAttribute('d',p?'M '+p.inX+' '+p.inY+' L '+p.x+' '+p.y+' L '+p.outX+' '+p.outY:'');
    handles.replaceChildren();
    function handle(i,role,x,y) {
      const b=document.createElement('button');b.type='button';b.className='bezier-handle'+(role==='anchor'?'':' tangent');
      b.dataset.index=i;b.dataset.role=role;b.style.left=x/10+'%';b.style.top=y/10+'%';
      b.title=(role==='anchor'?'Punto ':role==='in'?'Tangente de entrada ':'Tangente de salida ')+(i+1);
      b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(i===pi&&role==='anchor'));handles.append(b);
    }
    if(p){if(p.inX!==p.x||p.inY!==p.y)handle(pi,'in',p.inX,p.inY);if(p.outX!==p.x||p.outY!==p.y)handle(pi,'out',p.outX,p.outY);}
    points.forEach((p,i)=>handle(i,'anchor',p.x,p.y));
  }
  function controls() {
    const select=$('bezier-key');select.replaceChildren();
    keys.forEach((k,i)=>{const o=document.createElement('option');o.value=i;o.textContent=(k.timeMs/1000).toFixed(3)+' s';select.append(o);});
    select.value=String(ki);$('bezier-time').value=(frame().timeMs/1000).toFixed(3);
    $('bezier-time').disabled=ki===0;$('bezier-feather').value=frame().feather;$('bezier-easing').value=frame().easing||'linear';
    $('bezier-remove-key').disabled=ki===0;$('bezier-remove').disabled=frame().points.length<=3;
    $('bezier-insert').disabled=frame().points.length>=16;
    const valid=validMaskKeys(keys,keys[0].points,duration(clip));
    $('bezier-save').disabled=!valid;$('bezier-status').textContent=valid?frame().points.length+' puntos · '+keys.length+' claves':'Revisa los puntos y tiempos.';
  }
  function render(){outline();controls();}
  function choose(i){ki=i;pi=Math.min(pi,frame().points.length-1);render();bindSource();}
  $('bezier-open').onclick=()=>{
    clip=getClip();if(!clip)return;
    const initial=clip.maskType==='bezier'?(clip.maskBezier||defaultBezier()):clip.maskType==='polygon'?bezierFromPoints(clip.maskPoints||defaultPolygon()):defaultBezier();
    keys=structuredClone(clip.maskType==='bezier'&&clip.maskKeyframes?.length?clip.maskKeyframes:[{timeMs:0,points:initial,feather:clip.maskFeather||0,easing:'linear'}]);
    const t=Math.max(0,getPosition()-clip.startMs);ki=Math.max(0,keys.findLastIndex(k=>k.timeMs<=t));pi=0;
    const {width,height}=getCanvas();canvas.width=480;canvas.height=Math.round(480*height/width);
    stage.style.aspectRatio=width+' / '+height;stage.style.width='min(100%, '+(45*width/height)+'vh)';
    $('bezier-new-time').value=(Math.min(duration(clip),keys[ki].timeMs+1000)/1000).toFixed(3);
    dialog.showModal();render();bindSource();
  };
  function move(role,i,dx,dy,absolute=false) {
    const p=frame().points[i];if(!p)return;
    if(role==='anchor') {
      const x=clamp(absolute?dx:p.x+dx),y=clamp(absolute?dy:p.y+dy),a=x-p.x,b=y-p.y;
      p.x=x;p.y=y;p.inX=clamp(p.inX+a);p.inY=clamp(p.inY+b);p.outX=clamp(p.outX+a);p.outY=clamp(p.outY+b);
    } else {
      const x=role==='in'?'inX':'outX',y=role==='in'?'inY':'outY',ox=role==='in'?'outX':'inX',oy=role==='in'?'outY':'inY';
      p[x]=clamp(absolute?dx:p[x]+dx);p[y]=clamp(absolute?dy:p[y]+dy);
      if($('bezier-linked').checked){p[ox]=clamp(2*p.x-p[x]);p[oy]=clamp(2*p.y-p[y]);}
    }
    outline();controls();
  }
  stage.onpointerdown=e=>{
    const b=e.target.closest('.bezier-handle');if(!b)return;
    e.preventDefault();pi=Number(b.dataset.index);drag={i:pi,role:b.dataset.role,id:e.pointerId};stage.setPointerCapture(e.pointerId);outline();
  };
  stage.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;const r=stage.getBoundingClientRect();
    move(drag.role,drag.i,clamp((e.clientX-r.left)/r.width*1000),clamp((e.clientY-r.top)/r.height*1000),true);
  };
  stage.onpointerup=stage.onpointercancel=()=>{drag=null;};
  stage.onkeydown=e=>{
    const b=e.target.closest('.bezier-handle');if(!b||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();pi=Number(b.dataset.index);const role=b.dataset.role,step=e.shiftKey?10:1;
    move(role,pi,e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0,e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0);
    [...handles.children].find(n=>Number(n.dataset.index)===pi&&n.dataset.role===role)?.focus();
  };
  $('bezier-tangent').onclick=()=>{
    const p=point(),a=frame().points[(pi+frame().points.length-1)%frame().points.length],b=frame().points[(pi+1)%frame().points.length];
    const x=(b.x-a.x)/6,y=(b.y-a.y)/6;p.inX=clamp(p.x-x);p.inY=clamp(p.y-y);p.outX=clamp(p.x+x);p.outY=clamp(p.y+y);render();
  };
  $('bezier-insert').onclick=()=>{keys.forEach(k=>k.points=splitBezier(k.points,pi));pi++;render();};
  $('bezier-remove').onclick=()=>{if(frame().points.length<=3)return;keys.forEach(k=>k.points.splice(pi,1));pi=Math.min(pi,frame().points.length-1);render();};
  $('bezier-key').onchange=e=>choose(Number(e.target.value));
  $('bezier-time').onchange=e=>{
    const t=Math.round(Number(e.target.value)*1000);
    if(ki>0&&Number.isSafeInteger(t)&&t>0&&t<=duration(clip)&&!keys.some((k,i)=>i!==ki&&k.timeMs===t)){
      const k=keys[ki];k.timeMs=t;keys.sort((a,b)=>a.timeMs-b.timeMs);choose(keys.indexOf(k));
    }else controls();
  };
  $('bezier-feather').oninput=e=>{frame().feather=Math.max(0,Math.min(100,Math.round(Number(e.target.value))));};
  $('bezier-easing').onchange=e=>{frame().easing=e.target.value;delete frame().easeFrom;delete frame().easeTo;};
  $('bezier-add-key').onclick=()=>{
    const t=Math.round(Number($('bezier-new-time').value)*1000);
    if(!Number.isSafeInteger(t)||t<0||t>duration(clip)||keys.length>=100)return;
    const existing=keys.findIndex(k=>k.timeMs===t);if(existing>=0){choose(existing);return;}
    const last=keys.at(-1).timeMs;
    if(t<last) {
      const s={maskKeyframes:keys},left=sliceMaskKeys(s,0,t),right=sliceMaskKeys(s,t,last);
      keys=[...left.slice(0,-1),...right.map(k=>({...k,timeMs:k.timeMs+t}))];
    } else {
      const shape=bezierAt({maskKeyframes:keys},t);
      keys.push({timeMs:t,points:structuredClone(shape.points),feather:Math.round(shape.feather),easing:'linear'});
    }
    choose(keys.findIndex(k=>k.timeMs===t));
  };
  $('bezier-remove-key').onclick=()=>{if(ki>0){keys.splice(ki,1);choose(ki-1);}};
  $('bezier-close').onclick=()=>dialog.close();
  $('bezier-save').onclick=async()=>{
    if(!validBezier(keys[0].points)||!validMaskKeys(keys,keys[0].points,duration(clip)))return;
    if(await save(clip.id,{maskType:'bezier',maskBezier:keys[0].points,maskFeather:keys[0].feather,maskKeyframes:keys.length>1?keys:[]}))dialog.close();
  };
  dialog.addEventListener('close',()=>{for(const e of ['loadeddata','seeked','load'])source?.removeEventListener(e,drawSource);source=null;clip=null;drag=null;});
}
