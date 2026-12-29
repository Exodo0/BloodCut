import {defaultTrackAudio,trackAudio} from './track-audio.js';

export function setupTrackMixer({getProject,preview,commit,isPlaying,togglePlay,stop}) {
  const $=id=>document.getElementById(id),dialog=$('track-mixer-dialog'),rows=$('track-mixer-rows');
  let draft=null,started=false;
  const tracksForPreview=tracks=>draft?tracks.map(t=>draft.has(t.id)?{...t,audio:draft.get(t.id)}:t):tracks;
  function render() {
    rows.replaceChildren();
    for(const t of getProject().tracks.filter(t=>draft.has(t.id))) {
      const a=draft.get(t.id),row=document.createElement('div');row.className='track-mixer-row';
      const name=document.createElement('strong');name.textContent=t.name;row.append(name);
      for(const [key,label,min,max] of [['gainDb','Ganancia (dB)',-60,12],['pan','Panorama',-100,100]]) {
        const field=document.createElement('label'),input=document.createElement('input'),value=document.createElement('output');
        input.type='range';input.min=min;input.max=max;input.step=1;input.value=a[key];value.value=a[key];
        field.append(document.createTextNode(label),input,value);row.append(field);
        input.oninput=()=>{a[key]=Number(input.value);value.value=input.value;preview();};
      }
      const solo=document.createElement('label'),check=document.createElement('input');solo.className='check-label';check.type='checkbox';check.checked=a.solo;
      solo.append(check,document.createTextNode('Solo'));row.append(solo);
      check.onchange=()=>{a.solo=check.checked;preview();};
      const reset=document.createElement('button');reset.type='button';reset.textContent='Restablecer';
      reset.onclick=()=>{draft.set(t.id,defaultTrackAudio());render();preview();};row.append(reset);rows.append(row);
    }
  }
  $('track-mixer-open').onclick=()=>{
    draft=new Map(getProject().tracks.filter(t=>t.role!=='adjustments').map(t=>[t.id,trackAudio(t)]));
    started=false;$('track-mixer-status').textContent='';$('track-mixer-play').textContent=isPlaying()?'Pausar':'Reproducir';render();dialog.showModal();
  };
  $('track-mixer-play').onclick=()=>{if(!isPlaying())started=true;togglePlay();$('track-mixer-play').textContent=isPlaying()?'Pausar':'Reproducir';};
  $('track-mixer-close').onclick=()=>dialog.close();
  $('track-mixer-save').onclick=async()=>{
    const tracks=[...draft].filter(([id,a])=>JSON.stringify(a)!==JSON.stringify(trackAudio(getProject().tracks.find(t=>t.id===id))))
      .map(([trackId,audio])=>({trackId,audio}));
    if(!tracks.length||await commit(tracks))dialog.close();else $('track-mixer-status').textContent='No se pudo guardar la mezcla.';
  };
  dialog.addEventListener('close',()=>{draft=null;if(started)stop();else preview();started=false;});
  return {tracksForPreview};
}
