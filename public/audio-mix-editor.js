import {defaultAudioMix,eqBands,eqPresets} from './audio-mix.js';
export function setupAudioMixEditor({getClip,preview,play,stop,save}) {
  const $=id=>document.getElementById(id),dialog=$('audio-mix-dialog'),bands=$('audio-eq-bands'),controls={};
  let id=null,draft=null;
  const publish=()=>preview(id,structuredClone(draft));
  for(const [key,preset] of Object.entries(eqPresets)){
    const option=document.createElement('option');option.value=key;option.textContent=preset.label;$('audio-eq-preset').append(option);
  }
  eqBands.forEach((f,i)=>{
    const label=document.createElement('label'),output=document.createElement('output'),input=document.createElement('input');
    label.textContent=f>=1000?f/1000+' kHz':f+' Hz';input.type='range';input.min='-18';input.max='18';input.step='1';
    label.append(output,input);bands.append(label);controls[i]={input,output};
    input.oninput=()=>{draft.eq[i]=+input.value;render();publish();};
  });
  const fields=[['audio-pan','pan'],['audio-threshold','thresholdDb'],['audio-ratio','ratio'],['audio-attack','attackMs'],['audio-release','releaseMs']];
  function render() {
    for(const [i,{input,output}] of Object.entries(controls)){input.value=draft.eq[i];output.textContent=' '+draft.eq[i]+' dB';}
    $('audio-eq-preset').value=Object.entries(eqPresets).find(([,p])=>p.eq.every((v,i)=>v===draft.eq[i]))?.[0]||'custom';
    for(const [field,key] of fields) {
      const value=key==='pan'?draft.pan:draft.compressor[key];$(field).value=value;$(field+'-value').textContent=value;
    }
  }
  $('audio-mix-open').onclick=()=>{
    const clip=getClip();if(!clip)return;
    id=clip.id;draft=structuredClone(clip.audioMix||defaultAudioMix());render();dialog.showModal();publish();
  };
  $('audio-eq-preset').onchange=e=>{const preset=eqPresets[e.target.value];if(preset){draft.eq=[...preset.eq];render();publish();}};
  for(const [field,key] of fields)$(field).oninput=e=>{
    if(key==='pan')draft.pan=+e.target.value;else draft.compressor[key]=+e.target.value;
    render();publish();
  };
  $('audio-mix-play').onclick=()=>{$('audio-mix-play').textContent=play()?'Pausar vista previa':'Reproducir vista previa';};
  $('audio-mix-reset').onclick=()=>{draft=defaultAudioMix();render();publish();};
  $('audio-mix-close').onclick=()=>dialog.close();
  $('audio-mix-save').onclick=async()=>{stop();if(await save(id,draft))dialog.close();};
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    stop();preview(null,null);id=null;draft=null;$('audio-mix-play').textContent='Reproducir vista previa';
  });
}
