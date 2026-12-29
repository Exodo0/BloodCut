import {builtinLuts,resolveLut,applyLutPixels} from './color-luts.js';

export function setupColorLuts({getProject,getClip,getMedia,commit}) {
  const $=id=>document.getElementById(id),f=k=>$('color-lut-'+k);
  const dialog=f('dialog'),canvas=f('preview'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  let clip=null,player=null;
  const message=s=>{f('status').textContent=s;};
  const library=()=>getProject()?.colorLuts||[];
  function options(id) {
    const select=f('select');select.replaceChildren();
    const none=document.createElement('option');none.value='';none.textContent='Original';select.append(none);
    for(const lut of [...builtinLuts(),...library()]){
      const o=document.createElement('option');o.value=lut.id;o.textContent=lut.name;select.append(o);
    }
    select.value=id||'';update();
  }
  function update() {
    const id=f('select').value,strength=Number(f('strength').value);
    f('value').textContent=strength+'%';
    f('strength').disabled=!id;
    const custom=library().some(l=>l.id===id);
    f('delete').hidden=!custom;
    f('delete').disabled=!!getProject()?.clips.some(c=>c.lutId===id);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const w=player?.videoWidth||player?.naturalWidth,h=player?.videoHeight||player?.naturalHeight;
    if(!w||!h)return;
    const scale=Math.min(canvas.width/w,canvas.height/h),dw=w*scale,dh=h*scale;
    try {
      ctx.drawImage(player,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);
      const lut=resolveLut(id,library());
      if(lut&&strength&&!f('original').checked){
        const image=ctx.getImageData(0,0,canvas.width,canvas.height);
        applyLutPixels(image.data,lut,strength);ctx.putImageData(image,0,0);
      }
    }catch{}
  }
  f('open').onclick=()=>{
    clip=getClip();if(!clip)return;
    message('');f('strength').value=clip.lutStrength??100;f('original').checked=false;
    const m=getMedia(clip);
    if(m&&!m.offline){
      player=document.createElement(m.hasImage?'img':'video');
      if(player.tagName==='VIDEO'){
        player.muted=true;player.playsInline=true;player.preload='auto';
        player.onloadedmetadata=()=>{try{player.currentTime=clip.inMs/1000;}catch{}};
        player.onseeked=update;player.onloadeddata=update;
      } else player.onload=update;
      player.src='/api/media/'+encodeURIComponent(m.id);
    }
    options(clip.lutId);dialog.showModal();
  };
  f('select').onchange=()=>{message('');update();};
  f('strength').oninput=f('original').onchange=update;
  f('import').onclick=()=>f('file').click();
  f('file').onchange=async()=>{
    const file=f('file').files[0];f('file').value='';if(!file)return;
    if(file.size>3*1024*1024){message('El archivo supera 3 MiB.');return;}
    try {
      const cube=await file.text();
      if(await commit('importColorLut',{cube,name:file.name.replace(/\.cube$/i,'').slice(0,60)})){
        options(library().at(-1)?.id);message('Look importado.');
      } else message('No se pudo importar. Revisa el formato RGB 3D y el límite de 8 looks.');
    }catch(e){message(e.message);}
  };
  f('delete').onclick=async()=>{
    const id=f('select').value;if(!id||!confirm('¿Eliminar este look del proyecto?'))return;
    if(await commit('deleteColorLut',{id})){options('');message('Look eliminado.');}
    else message('No se pudo eliminar el look.');
  };
  f('save').onclick=async()=>{
    if(!clip)return;
    if(await commit('setClipSettings',{clipId:clip.id,settings:{lutId:f('select').value||null,lutStrength:Number(f('strength').value)}}))dialog.close();
    else message('No se pudo aplicar el look.');
  };
  f('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(player?.tagName==='VIDEO'){player.pause();player.removeAttribute('src');player.load();}
    player=null;ctx.clearRect(0,0,canvas.width,canvas.height);
  });
}
