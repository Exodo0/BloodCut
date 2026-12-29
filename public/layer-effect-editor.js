import {defaultLayerEffects,layerEffectsAt} from './layer-effects.js';
export function setupLayerEffectEditor({getClip,getPosition,seekTo,preview,save}) {
  const $=id=>document.getElementById(id),dialog=$('layer-effects-dialog');
  let clipId=null,draft=null,time=0,len=0;
  const sample=()=>layerEffectsAt(draft,time);
  const publish=()=>preview(clipId,structuredClone(draft));
  function render() {
    const v=sample();$('layer-blur').value=Math.round(v.blur);$('layer-sharpen').value=Math.round(v.sharpen);
    $('layer-blur-value').textContent=Math.round(v.blur)+' %';$('layer-sharpen-value').textContent=Math.round(v.sharpen)+' %';
    $('layer-time').value=time;$('layer-time-value').textContent=(time/1000).toFixed(3)+' s';
    const keys=draft.layerEffectKeys,list=$('layer-key-list');list.replaceChildren();
    for(const k of keys) {
      const row=document.createElement('div');row.className='layer-key-row';
      const go=document.createElement('button');go.type='button';go.textContent=(k.timeMs/1000).toFixed(3)+' s';
      go.onclick=()=>move(k.timeMs);
      const easing=document.createElement('select');easing.setAttribute('aria-label','Interpolación en '+go.textContent);
      for(const [value,label] of [['linear','Lineal'],['easeIn','Acelerar'],['easeOut','Desacelerar'],['easeInOut','Suave']]) {
        const opt=document.createElement('option');opt.value=value;opt.textContent=label;easing.append(opt);
      }
      easing.value=k.easing||'linear';easing.onchange=()=>{k.easing=easing.value;delete k.easeFrom;delete k.easeTo;publish();};
      const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Quitar fotograma';
      del.onclick=()=>{if(keys.length===1){draft.layerEffects={blur:k.blur,sharpen:k.sharpen};draft.layerEffectKeys=[];}else draft.layerEffectKeys=keys.filter(x=>x!==k);publish();render();};
      row.append(go,easing,del);list.append(row);
    }
    $('layer-key-add').disabled=keys.length>=32&&!keys.some(k=>k.timeMs===time);
    $('layer-keys-clear').disabled=!keys.length;
  }
  function move(t){time=Math.max(0,Math.min(len,Math.round(t)));seekTo(getClip().startMs+time);render();publish();}
  function put(values) {
    const keys=draft.layerEffectKeys,old=keys.find(k=>k.timeMs===time);
    if(!old&&keys.length>=32)return false;
    const key={...(old||{timeMs:time,easing:'linear'}),blur:Math.round(values.blur),sharpen:Math.round(values.sharpen)};
    draft.layerEffectKeys=[...keys.filter(k=>k.timeMs!==time),key].sort((a,b)=>a.timeMs-b.timeMs);return true;
  }
  $('layer-effects-open').onclick=()=>{
    const clip=getClip();if(!clip)return;
    clipId=clip.id;len=clip.timelineDuration;
    time=Math.max(0,Math.min(len,Math.round(getPosition()-clip.startMs)));
    draft={layerEffects:structuredClone(clip.layerEffects||defaultLayerEffects()),layerEffectKeys:structuredClone(clip.layerEffectKeys||[])};
    $('layer-time').max=len;seekTo(clip.startMs+time);render();dialog.showModal();publish();
  };
  $('layer-time').oninput=e=>move(+e.target.value);
  for(const [id,key] of [['layer-blur','blur'],['layer-sharpen','sharpen']])$(id).oninput=e=>{
    const values=sample();values[key]=+e.target.value;
    if(draft.layerEffectKeys.length)put(values);else draft.layerEffects=values;
    render();publish();
  };
  $('layer-key-add').onclick=()=>{
    const values=sample();
    if(!draft.layerEffectKeys.length&&time>0)draft.layerEffectKeys.push({timeMs:0,...draft.layerEffects,easing:'linear'});
    put(values);render();publish();
  };
  $('layer-keys-clear').onclick=()=>{draft.layerEffects=Object.fromEntries(Object.entries(sample()).map(([k,v])=>[k,Math.round(v)]));draft.layerEffectKeys=[];render();publish();};
  $('layer-reset').onclick=()=>{draft={layerEffects:defaultLayerEffects(),layerEffectKeys:[]};render();publish();};
  $('layer-close').onclick=()=>dialog.close();
  $('layer-save').onclick=async()=>{if(await save(clipId,draft))dialog.close();};
  dialog.addEventListener('close',()=>{preview(null,null);clipId=null;draft=null;});
}
