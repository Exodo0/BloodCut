import {boundFields,boundsAt,validBoundsKeys} from './mask-bounds.js';
import {duration} from './editing.js';

export function setupMaskBoundsEditor({getClip,getPosition,seekTo,save,getType,getBounds}) {
  const $=id=>document.getElementById(id),dialog=$('bounds-dialog');
  let clip=null,keys=[],index=0;
  const field=f=>$('bounds-'+f);
  function render() {
    const select=$('bounds-key');select.replaceChildren();
    keys.forEach((k,i)=>{const o=document.createElement('option');o.value=i;o.textContent=(k.timeMs/1000).toFixed(3)+' s';select.append(o);});
    select.value=String(index);const k=keys[index];
    field('time').value=(k.timeMs/1000).toFixed(3);
    for(const f of boundFields)field(f).value=Number(k[f].toFixed(3));
    field('easing').value=k.easing||'linear';
    $('bounds-remove').disabled=keys.length<=1;
    $('bounds-add').disabled=keys.length>=100||duration(clip)<1;
    $('bounds-status').textContent=keys.length+' fotogramas clave';
  }
  function commit() {
    const old=keys[index],timeMs=Math.round(Number(field('time').value)*1000),easing=field('easing').value;
    const k={...old,timeMs,easing,...Object.fromEntries(boundFields.map(f=>[f,Number(field(f).value)]))};
    if(easing!==old.easing){delete k.easeFrom;delete k.easeTo;}
    const next=keys.map((v,i)=>i===index?k:v).sort((a,b)=>a.timeMs-b.timeMs);
    if(!validBoundsKeys(next,duration(clip))) {
      $('bounds-status').textContent='Revisa los valores y usa tiempos distintos dentro del clip.';return false;
    }
    keys=next;index=keys.indexOf(k);return true;
  }
  $('mask-bounds-open').onclick=()=>{
    clip=getClip();if(!clip)return;
    keys=structuredClone(clip.maskBoundsKeys?.length?clip.maskBoundsKeys:[{timeMs:0,...getBounds(),easing:'linear'}]);
    index=Math.max(0,keys.findLastIndex(k=>k.timeMs<=getPosition()-clip.startMs));
    render();dialog.showModal();
  };
  $('bounds-key').onchange=()=>{
    const target=Number(field('key').value),targetKey=keys[target];
    if(!commit()){field('key').value=String(index);return;}
    index=keys.indexOf(targetKey);render();seekTo(clip.startMs+keys[index].timeMs);
  };
  $('bounds-add').onclick=()=>{
    if(!commit())return;
    const len=duration(clip),cursor=Math.max(0,Math.min(len,Math.round(getPosition()-clip.startMs)));
    let t=cursor;
    if(keys.some(k=>k.timeMs===t)) {
      const times=[...new Set([0,...keys.map(k=>k.timeMs),len])].sort((a,b)=>a-b);
      let gap=0;for(let i=1;i<times.length;i++)if(times[i]-times[i-1]>gap){gap=times[i]-times[i-1];t=Math.round((times[i]+times[i-1])/2);}
      if(gap<2){$('bounds-status').textContent='No quedan tiempos disponibles.';return;}
    }
    const shape=boundsAt({maskType:'rectangle',maskBoundsKeys:keys},t),k={timeMs:t,...shape,easing:'linear'};
    keys.push(k);keys.sort((a,b)=>a.timeMs-b.timeMs);index=keys.indexOf(k);render();seekTo(clip.startMs+t);
  };
  $('bounds-remove').onclick=()=>{if(keys.length<=1)return;keys.splice(index,1);index=Math.min(index,keys.length-1);render();};
  $('bounds-close').onclick=()=>dialog.close();
  $('bounds-clear').onclick=async()=>{
    const k=keys[0],settings={maskType:getType(),maskBoundsKeys:[],maskX:Math.round(k.x),maskY:Math.round(k.y),
      maskWidth:Math.round(k.width),maskHeight:Math.round(k.height),maskFeather:Math.round(k.feather)};
    if(await save(clip.id,settings))dialog.close();
  };
  $('bounds-form').onsubmit=async e=>{
    e.preventDefault();if(!commit())return;
    if(await save(clip.id,{maskType:getType(),maskBoundsKeys:keys}))dialog.close();
  };
}
