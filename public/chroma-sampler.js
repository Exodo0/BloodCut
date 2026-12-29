import {timeToSource} from './retiming.js';
import {duration} from './editing.js';

export function setupChromaSampler({getClip,getMedia,getPosition,stop}) {
  const $=id=>document.getElementById(id),dialog=$('key-sample-dialog'),canvas=$('key-sample-canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  let source=null,token=0,x=0,y=0,ready=false;
  function sample(px,py) {
    if(!ready)return;
    x=Math.max(0,Math.min(canvas.width-1,Math.round(px)));y=Math.max(0,Math.min(canvas.height-1,Math.round(py)));
    const p=ctx.getImageData(x,y,1,1).data;
    $('key-sample-marker').style.left=(x+.5)/canvas.width*100+'%';
    $('key-sample-marker').style.top=(y+.5)/canvas.height*100+'%';
    $('key-sample-value').value='#'+[...p.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('');
    $('key-sample-status').textContent='Píxel '+x+', '+y;$('key-sample-save').disabled=false;
  }
  function draw(s,w,h) {
    if(!w||!h)return;
    const scale=Math.min(1,1920/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    canvas.style.width='min(70vw, '+(55*w/h)+'vh)';
    try{ctx.drawImage(s,0,0,canvas.width,canvas.height);ready=true;sample(canvas.width/2,canvas.height/2);}
    catch{$('key-sample-status').textContent='No se pudo leer el fotograma.';}
  }
  function release() {
    token++;ready=false;$('key-sample-save').disabled=true;
    if(source instanceof HTMLVideoElement){source.pause();source.removeAttribute('src');source.load();}
    source=null;
  }
  $('key-sample-open').onclick=()=>{
    const clip=getClip(),medium=clip&&getMedia(clip.stabilizedId||clip.mediaId);if(!clip||!medium)return;
    stop();release();const request=token;
    $('key-sample-status').textContent='Cargando fotograma…';$('key-sample-value').value=$('key-custom-color').value;dialog.showModal();
    const url='/api/media/'+encodeURIComponent(medium.id);
    const fail=()=>{if(token===request)$('key-sample-status').textContent='No se pudo cargar el origen.';};
    if(medium.hasImage) {
      const image=new Image();source=image;image.onload=()=>{if(token===request)draw(image,image.naturalWidth,image.naturalHeight);};
      image.onerror=fail;image.src=url;
    } else {
      const video=document.createElement('video');source=video;video.muted=true;video.preload='auto';
      const elapsed=Math.max(0,Math.min(duration(clip)-1,Math.round(getPosition()-clip.startMs)));
      const time=(clip.inMs+timeToSource(clip,elapsed))/1000;
      const render=()=>{if(token===request)draw(video,video.videoWidth,video.videoHeight);};
      video.onloadeddata=()=>{if(token!==request)return;if(Math.abs(video.currentTime-time)>.001){video.currentTime=time;}else render();};
      video.onseeked=render;video.onerror=fail;video.src=url;
    }
  };
  canvas.onpointerdown=e=>{
    const r=canvas.getBoundingClientRect();sample((e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height);
  };
  canvas.onkeydown=e=>{
    const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(d){e.preventDefault();sample(x+d[0]*(e.shiftKey?10:1),y+d[1]*(e.shiftKey?10:1));}
  };
  $('key-sample-save').onclick=()=>{$('key-custom-color').value=$('key-sample-value').value;dialog.close();};
  $('key-sample-close').onclick=()=>dialog.close();dialog.addEventListener('close',release);
}
