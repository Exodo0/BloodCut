import {builtinLuts,resolveLut,applyLutPixels} from './color-luts.js';
import {lutStrengthAt} from './lut-automation.js';
import {timeToSource} from './retiming.js';
import {easings} from './interpolation.js';

export function setupColorLuts({getProject,getClip,getMedia,commit,getPosition=()=>0}) {
  const $=id=>document.getElementById(id),f=k=>$('color-lut-'+k);
  const dialog=f('dialog'),canvas=f('preview'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  let clip=null,player=null,keys=[],base=100,time=0;
  const strengthAt=()=>lutStrengthAt({lutStrength:base,lutStrengthKeys:keys},time);
  function seekPlayer(){
    if(player?.tagName==='VIDEO'&&player.readyState>=1)try{
      player.currentTime=Math.max(clip.inMs,Math.min(clip.outMs-1,clip.inMs+timeToSource(clip,time)))/1000;
    }catch{}
  }
  function renderKeys(){
    const active=!!f('select').value;
    f('time').disabled=!active;f('time').value=time;f('time-value').textContent=(time/1000).toFixed(3)+' s';
    f('key-add').disabled=!active||keys.length>=32&&!keys.some(k=>k.timeMs===time);
    f('keys-clear').disabled=!keys.length;
    const list=f('keys');list.replaceChildren();
    for(const k of keys){
      const row=document.createElement('div');row.className='layer-key-row';
      const go=document.createElement('button');go.type='button';go.textContent=(k.timeMs/1000).toFixed(3)+' s · '+k.strength+'%';go.onclick=()=>move(k.timeMs);
      const ease=document.createElement('select');ease.setAttribute('aria-label','Interpolación en '+go.textContent);
      for(const e of easings){const o=document.createElement('option');o.value=e;o.textContent=({linear:'Lineal',easeIn:'Acelerar',easeOut:'Desacelerar',easeInOut:'Suave'})[e];ease.append(o);}
      ease.value=k.easing||'linear';ease.onchange=()=>{k.easing=ease.value;delete k.easeFrom;delete k.easeTo;};
      const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Quitar fotograma';del.onclick=()=>{
        if(keys.length===1){base=k.strength;keys=[];}else keys=keys.filter(x=>x!==k);
        move(time);
      };row.append(go,ease,del);list.append(row);
    }
  }
  function move(t){
    if(!clip)return;
    time=Math.max(0,Math.min(clip.timelineDuration,Math.round(t)));
    f('strength').value=Math.round(strengthAt());renderKeys();update();seekPlayer();
  }
  function put(strength){
    const old=keys.find(k=>k.timeMs===time);
    if(old){old.strength=strength;return;}
    if(keys.length>=32)return;
    const a=keys.filter(k=>k.timeMs<time).at(-1),b=keys.find(k=>k.timeMs>time);let ease={easing:'linear'};
    if(a&&b){const lo=a.easeFrom??0,hi=a.easeTo??1,mid=lo+(hi-lo)*(time-a.timeMs)/(b.timeMs-a.timeMs);
      ease={easing:a.easing||'linear',easeFrom:mid,easeTo:hi};a.easeFrom=lo;a.easeTo=mid;}
    keys.push({timeMs:time,strength,...ease});keys.sort((a,b)=>a.timeMs-b.timeMs);
  }
  const message=s=>{f('status').textContent=s;};
  const library=()=>getProject()?.colorLuts||[];
  function options(id) {
    const select=f('select');select.replaceChildren();
    const none=document.createElement('option');none.value='';none.textContent='Original';select.append(none);
    for(const lut of [...builtinLuts(),...library()]){
      const o=document.createElement('option');o.value=lut.id;o.textContent=lut.name;select.append(o);
    }
    select.value=id||'';renderKeys();update();
  }
  function update() {
    const id=f('select').value,strength=Number(f('strength').value);
    f('value').textContent=strength+'%';
    f('strength').disabled=!id||keys.length>=32&&!keys.some(k=>k.timeMs===time);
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
    message('');base=clip.lutStrength??100;keys=structuredClone(clip.lutStrengthKeys||[]);
    time=Math.max(0,Math.min(clip.timelineDuration,Math.round(getPosition()-clip.startMs)));
    f('time').max=clip.timelineDuration;f('strength').value=Math.round(strengthAt());f('original').checked=false;
    const m=getMedia(clip);
    if(m&&!m.offline){
      player=document.createElement(m.hasImage?'img':'video');
      if(player.tagName==='VIDEO'){
        player.muted=true;player.playsInline=true;player.preload='auto';
        player.onloadedmetadata=seekPlayer;
        player.onseeked=update;player.onloadeddata=update;
      } else player.onload=update;
      player.src='/api/media/'+encodeURIComponent(m.id);
    }
    options(clip.lutId);dialog.showModal();
  };
  f('select').onchange=()=>{message('');update();};
  f('strength').oninput=()=>{const value=Number(f('strength').value);if(keys.length)put(value);else base=value;renderKeys();update();};
  f('original').onchange=update;
  f('time').oninput=()=>move(Number(f('time').value));
  f('key-add').onclick=()=>{
    if(!keys.length&&time>0)keys.push({timeMs:0,strength:base,easing:'linear'});
    if(!keys.length)keys.push({timeMs:time,strength:base,easing:'linear'});
    else put(Number(f('strength').value));
    renderKeys();update();
  };
  f('keys-clear').onclick=()=>{base=Math.round(strengthAt());keys=[];move(time);};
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
    if(await commit('setClipSettings',{clipId:clip.id,settings:{lutId:f('select').value||null,lutStrength:base,lutStrengthKeys:f('select').value?keys:[]}}))dialog.close();
    else message('No se pudo aplicar el look.');
  };
  f('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(player?.tagName==='VIDEO'){player.pause();player.removeAttribute('src');player.load();}
    player=null;ctx.clearRect(0,0,canvas.width,canvas.height);
  });
}
