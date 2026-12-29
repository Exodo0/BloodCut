import {defaultPolygon,validPolygon} from './masks.js';

export function setupPolygonEditor({getClip,getCanvas,getSource,prepare,save}) {
  const $=id=>document.getElementById(id),dialog=$('polygon-dialog'),stage=$('polygon-stage');
  const svg=$('polygon-outline'),handles=$('polygon-handles'),canvas=$('polygon-background');
  let points=[],selected=-1,source=null,drag=null;
  const copy=p=>p.map(v=>({...v}));
  function coordinates(e) {
    const r=stage.getBoundingClientRect(),clamp=n=>Math.max(0,Math.min(1000,Math.round(n)));
    return {x:clamp((e.clientX-r.left)/r.width*1000),y:clamp((e.clientY-r.top)/r.height*1000)};
  }
  function nearest(p) {
    let best=Infinity,index=points.length;
    for(let i=0;i<points.length;i++) {
      const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
      const d=(p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;
      if(d<best){best=d;index=i+1;}
    }
    return index;
  }
  function render() {
    svg.setAttribute('points',points.map(p=>p.x+','+p.y).join(' '));
    handles.replaceChildren();
    for(const [i,p] of points.entries()) {
      const button=document.createElement('button');button.type='button';button.className='polygon-handle';
      button.style.left=p.x/10+'%';button.style.top=p.y/10+'%';button.title='Punto '+(i+1);
      button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(i===selected));
      button.onpointerdown=e=>{
        e.preventDefault();e.stopPropagation();selected=i;drag={i,id:e.pointerId};button.setPointerCapture(e.pointerId);
        for(const b of handles.children)b.setAttribute('aria-pressed',String(b===button));updateControls();
      };
      button.onpointermove=e=>{
        if(!drag||drag.id!==e.pointerId)return;
        points[drag.i]=coordinates(e);const v=points[drag.i];button.style.left=v.x/10+'%';button.style.top=v.y/10+'%';
        svg.setAttribute('points',points.map(q=>q.x+','+q.y).join(' '));updateControls();
      };
      button.onpointerup=button.onpointercancel=()=>{drag=null;};
      button.onclick=e=>{e.stopPropagation();selected=i;render();};
      button.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
        e.preventDefault();selected=i;const step=e.shiftKey?10:1;
        p.x=Math.max(0,Math.min(1000,p.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0)));
        p.y=Math.max(0,Math.min(1000,p.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)));
        render();handles.children[i]?.focus();
      };
      handles.append(button);
    }
    updateControls();
  }
  function updateControls() {
    const p=points[selected];
    $('polygon-x').disabled=$('polygon-y').disabled=!p;
    $('polygon-x').value=p?.x??'';$('polygon-y').value=p?.y??'';
    $('polygon-remove').disabled=!p;
    const valid=validPolygon(points);$('polygon-save').disabled=!valid;
    $('polygon-status').textContent=valid?points.length+' puntos · Contorno válido':'Se necesitan 3 a 16 puntos distintos, sin cruces.';
  }
  function drawSource() {
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    ctx.fillStyle='#15151b';ctx.fillRect(0,0,w,h);
    const sw=source?.videoWidth||source?.naturalWidth,sh=source?.videoHeight||source?.naturalHeight;
    if(!sw||!sh)return;
    const clip=getClip(),cover=clip.fit==='cover',scale=(cover?Math.max:Math.min)(w/sw,h/sh),dw=sw*scale,dh=sh*scale;
    const x=(w-dw)*(cover?(clip.cropX??50)/100:.5),y=(h-dh)*(cover?(clip.cropY??50)/100:.5);
    ctx.save();ctx.translate(w/2,h/2);ctx.rotate((clip.rotation||0)*Math.PI/180);ctx.scale(clip.flipX?-1:1,clip.flipY?-1:1);ctx.translate(-w/2,-h/2);
    try{ctx.drawImage(source,x,y,dw,dh);}catch{}ctx.restore();
  }
  $('polygon-open').onclick=()=>{
    const clip=getClip();if(!clip)return;
    prepare(clip);source=getSource(clip);points=copy(clip.maskPoints||defaultPolygon());selected=0;
    const {width,height}=getCanvas();canvas.width=480;canvas.height=Math.round(480*height/width);
    stage.style.aspectRatio=width+' / '+height;stage.style.width='min(100%, '+(55*width/height)+'vh)';
    dialog.showModal();drawSource();source?.addEventListener('loadeddata',drawSource);source?.addEventListener('seeked',drawSource);source?.addEventListener('load',drawSource);render();
  };
  dialog.addEventListener('close',()=>{
    for(const event of ['loadeddata','seeked','load'])source?.removeEventListener(event,drawSource);
    source=null;drag=null;
  });
  stage.onclick=e=>{
    if(points.length>=16)return;
    const p=coordinates(e),i=points.length<3?points.length:nearest(p);points.splice(i,0,p);selected=i;render();
  };
  for(const axis of ['x','y'])$('polygon-'+axis).onchange=e=>{
    if(!points[selected])return;const value=Number(e.target.value);
    if(Number.isInteger(value)&&value>=0&&value<=1000){points[selected][axis]=value;render();}else updateControls();
  };
  $('polygon-remove').onclick=()=>{if(selected<0)return;points.splice(selected,1);selected=Math.min(selected,points.length-1);render();};
  $('polygon-clear').onclick=()=>{points=[];selected=-1;render();};
  $('polygon-reset').onclick=()=>{points=defaultPolygon();selected=0;render();};
  $('polygon-close').onclick=()=>dialog.close();
  $('polygon-save').onclick=async()=>{if(validPolygon(points)&&await save(copy(points)))dialog.close();};
}
