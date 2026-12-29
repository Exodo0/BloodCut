import {defaultAudioMix,eqBands,eqPresets} from './audio-mix.js';
import {audioMixAt,validAudioMixKeys} from './audio-automation.js';
import {duration} from './editing.js';

export function setupAudioMixEditor({getClip,getPosition,seekTo,preview,play,stop,save}) {
  const $=id=>document.getElementById(id),dialog=$('audio-mix-dialog'),bands=$('audio-eq-bands'),controls={};
  let id=null,draft=null,index=0,clip=null;
  const publish=()=>preview(id,structuredClone(draft));
  const current=()=>audioMixAt(draft.audioMix,draft.audioMixKeys,draft.audioMixKeys[index]?.timeMs??0);
  const target=()=>draft.audioMixKeys[index]||draft.audioMix;
  for(const [key,preset] of Object.entries(eqPresets)){
    const option=document.createElement('option');option.value=key;option.textContent=preset.label;$('audio-eq-preset').append(option);
  }
  eqBands.forEach((f,i)=>{
    const label=document.createElement('label'),output=document.createElement('output'),input=document.createElement('input');
    label.textContent=f>=1000?f/1000+' kHz':f+' Hz';input.type='range';input.min='-18';input.max='18';input.step='1';
    label.append(output,input);bands.append(label);controls[i]={input,output};
    input.oninput=()=>{target().eq[i]=+input.value;render();publish();};
  });
  const fields=[['audio-pan','pan'],['audio-threshold','thresholdDb'],['audio-ratio','ratio'],['audio-attack','attackMs'],['audio-release','releaseMs']];
  function render() {
    const mix=current(),keys=draft.audioMixKeys;
    for(const [i,{input,output}] of Object.entries(controls)){input.value=Math.round(mix.eq[i]);output.textContent=' '+Math.round(mix.eq[i])+' dB';}
    $('audio-eq-preset').value=Object.entries(eqPresets).find(([,p])=>p.eq.every((v,i)=>v===mix.eq[i]))?.[0]||'custom';
    for(const [field,key] of fields) {
      const value=key==='pan'?mix.pan:draft.audioMix.compressor[key];$(field).value=Math.round(value);$(field+'-value').textContent=Math.round(value);
    }
    const select=$('audio-mix-key');select.replaceChildren();
    keys.forEach((k,i)=>{const o=document.createElement('option');o.value=i;o.textContent=(k.timeMs/1000).toFixed(3)+' s';select.append(o);});
    select.value=String(index);select.disabled=!keys.length;
    $('audio-mix-time').disabled=!keys.length;$('audio-mix-time').value=keys.length?(keys[index].timeMs/1000).toFixed(3):'0';
    $('audio-mix-ease').disabled=!keys.length;$('audio-mix-ease').value=keys[index]?.easing||'linear';
    $('audio-mix-remove').disabled=!keys.length;$('audio-mix-clear').disabled=!keys.length;
    $('audio-mix-add').disabled=keys.length>=100;
  }
  function seekKey(){if(draft.audioMixKeys.length)seekTo(clip.startMs+draft.audioMixKeys[index].timeMs);}
  $('audio-mix-open').onclick=()=>{
    clip=getClip();if(!clip)return;
    id=clip.id;draft=structuredClone({audioMix:clip.audioMix||defaultAudioMix(),audioMixKeys:clip.audioMixKeys||[]});
    index=Math.max(0,draft.audioMixKeys.findLastIndex(k=>k.timeMs<=getPosition()-clip.startMs));
    $('audio-mix-new-time').max=(duration(clip)/1000).toFixed(3);
    $('audio-mix-new-time').value=(Math.round(duration(clip)/2)/1000).toFixed(3);
    render();dialog.showModal();publish();
  };
  $('audio-eq-preset').onchange=e=>{const preset=eqPresets[e.target.value];if(preset){target().eq=[...preset.eq];render();publish();}};
  for(const [field,key] of fields)$(field).oninput=e=>{
    if(key==='pan')target().pan=+e.target.value;else draft.audioMix.compressor[key]=+e.target.value;
    render();publish();
  };
  $('audio-mix-cursor').onclick=()=>{
    const t=Math.max(0,Math.min(duration(clip),Math.round(getPosition()-clip.startMs)));
    $('audio-mix-new-time').value=(t/1000).toFixed(3);
  };
  $('audio-mix-add').onclick=()=>{
    const keys=draft.audioMixKeys,len=duration(clip),t=Math.round(+$('audio-mix-new-time').value*1000);
    if(!Number.isSafeInteger(t)||t<0||t>len)return;
    if(keys.some(k=>k.timeMs===t)){index=keys.findIndex(k=>k.timeMs===t);render();return;}
    if(!keys.length&&t>0)keys.push({timeMs:0,pan:draft.audioMix.pan,eq:[...draft.audioMix.eq],easing:'linear'});
    const mix=audioMixAt(draft.audioMix,keys,t),key={timeMs:t,pan:mix.pan,eq:[...mix.eq],easing:'linear'};
    keys.push(key);keys.sort((a,b)=>a.timeMs-b.timeMs);index=keys.indexOf(key);render();seekKey();publish();
  };
  $('audio-mix-key').onchange=e=>{index=+e.target.value;render();seekKey();};
  $('audio-mix-time').onchange=e=>{
    const keys=draft.audioMixKeys,k=keys[index],t=Math.round(+e.target.value*1000);
    if(k) {
      const next=keys.map(v=>v===k?{...v,timeMs:t}:v).sort((a,b)=>a.timeMs-b.timeMs);
      if(validAudioMixKeys(next,duration(clip))){draft.audioMixKeys=next;index=next.findIndex(v=>v.timeMs===t);seekKey();publish();}
    }
    render();
  };
  $('audio-mix-ease').onchange=e=>{const k=draft.audioMixKeys[index];if(k){k.easing=e.target.value;delete k.easeFrom;delete k.easeTo;publish();}};
  $('audio-mix-remove').onclick=()=>{
    if(!draft.audioMixKeys.length)return;
    const value=current();draft.audioMixKeys.splice(index,1);index=Math.max(0,Math.min(index,draft.audioMixKeys.length-1));
    if(!draft.audioMixKeys.length)draft.audioMix={...value,pan:Math.round(value.pan),eq:value.eq.map(Math.round)};
    render();seekKey();publish();
  };
  $('audio-mix-clear').onclick=()=>{
    const value=current();draft.audioMix={...value,pan:Math.round(value.pan),eq:value.eq.map(Math.round)};
    draft.audioMixKeys=[];index=0;render();publish();
  };
  $('audio-mix-play').onclick=()=>{$('audio-mix-play').textContent=play()?'Pausar vista previa':'Reproducir vista previa';};
  $('audio-mix-reset').onclick=()=>{draft={audioMix:defaultAudioMix(),audioMixKeys:[]};index=0;render();publish();};
  $('audio-mix-close').onclick=()=>dialog.close();
  $('audio-mix-save').onclick=async()=>{stop();if(await save(id,draft))dialog.close();};
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    stop();preview(null,null);id=null;draft=null;clip=null;$('audio-mix-play').textContent='Reproducir vista previa';
  });
}
