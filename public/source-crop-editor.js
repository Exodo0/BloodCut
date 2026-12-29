import {fullSourceCrop,validSourceCrop,cropAspect,dragSourceCrop,compactSourceCrop} from './source-crop.js';

export function setupSourceCrop({getClip,getMedia,save}) {
  const $=id=>document.getElementById(id),field=k=>$('source-crop-'+k);
  const dialog=field('dialog'),stage=field('stage'),box=field('box'),holder=field('media');
  let clip=null,medium=null,rect=fullSourceCrop(),player=null,drag=null,valid=true;
  const fields=['x','y','width','height'];
  function render() {
    box.style.left=rect.x/10+'%';box.style.top=rect.y/10+'%';
    box.style.width=rect.width/10+'%';box.style.height=rect.height/10+'%';
    for(const k of fields)field(k).value=rect[k]/10;
    valid=true;field('save').disabled=false;field('status').textContent='';
  }
  function seek() {
    if(!player||player.tagName!=='VIDEO'||!Number.isFinite(player.duration))return;
    const ms=clip.inMs+(clip.outMs-clip.inMs)*Number(field('seek').value)/1000;
    try{player.currentTime=Math.min(Math.max(0,player.duration-.001),ms/1000);}catch{}
  }
  field('open').onclick=()=>{
    clip=getClip();medium=clip&&getMedia(clip);if(!clip||!medium||medium.offline||!medium.width||!medium.height)return;
    rect=structuredClone(clip.sourceCrop||fullSourceCrop());field('aspect').value='custom';field('seek').value=0;
    field('seek').disabled=!!medium.hasImage;
    const ratio=medium.width/medium.height;
    stage.style.aspectRatio=medium.width+' / '+medium.height;
    stage.style.width='min(100%, 680px, '+55*ratio+'vh)';
    player=document.createElement(medium.hasImage?'img':'video');
    if(player.tagName==='VIDEO'){player.muted=true;player.playsInline=true;player.preload='auto';player.onloadedmetadata=seek;}
    else player.alt='Origen del clip';
    player.src='/api/media/'+encodeURIComponent(medium.id);holder.replaceChildren(player);
    render();dialog.showModal();
  };
  function numeric() {
    const next=Object.fromEntries(fields.map(k=>[k,Math.round(Number(field(k).value)*10)]));
    if(fields.some(k=>field(k).value==='')||!validSourceCrop(next)){
      valid=false;field('save').disabled=true;field('status').textContent='El recorte debe quedar dentro del origen y medir al menos 2% por lado.';return;
    }
    rect=next;field('aspect').value='custom';render();
  }
  for(const k of fields)field(k).onchange=numeric;
  field('aspect').onchange=()=>{
    if(field('aspect').value!=='custom'){
      rect=cropAspect(rect,Number(field('aspect').value),medium.width,medium.height);render();
    }
  };
  box.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();const bounds=stage.getBoundingClientRect();
    drag={id:e.pointerId,handle:e.target.dataset.handle||'move',x:e.clientX,y:e.clientY,rect:{...rect},width:bounds.width,height:bounds.height};
    box.setPointerCapture(e.pointerId);
  };
  box.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const aspect=field('aspect').value==='custom'?null:Number(field('aspect').value);
    rect=dragSourceCrop(drag.rect,drag.handle,(e.clientX-drag.x)/drag.width*1000,
      (e.clientY-drag.y)/drag.height*1000,aspect,medium.width,medium.height);render();
  };
  box.onpointerup=box.onpointercancel=()=>{drag=null;};
  field('seek').oninput=seek;
  field('reset').onclick=()=>{rect=fullSourceCrop();field('aspect').value='custom';render();};
  field('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(player?.tagName==='VIDEO'){player.pause();player.removeAttribute('src');player.load();}
    holder.replaceChildren();player=null;drag=null;
  });
  field('save').onclick=async()=>{
    if(!valid)return;
    field('save').disabled=true;
    try {
      if(await save(clip.id,compactSourceCrop(rect)))dialog.close();
      else field('status').textContent='No se pudo guardar el recorte.';
    } finally {field('save').disabled=!valid;}
  };
}
