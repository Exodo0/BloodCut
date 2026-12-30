export function setupSpeechEditor({api,getProject,getPosition,getText,prepare,refresh,command,addMedia,report}) {
  const $=id=>document.getElementById(id),dialog=$('speech-dialog'),fields=$('speech-fields');
  const player=$('speech-player');let preview=null,busy=false;
  const message=s=>{$('speech-status').textContent=s;};
  function stopAudio(){player.pause();player.removeAttribute('src');player.hidden=true;}
  function setBusy(value){busy=value;fields.disabled=value;}
  function settings(){return {text:$('speech-text').value,voice:$('speech-voice').value,
    rate:Number($('speech-rate').value),volume:Number($('speech-volume').value)};}
  async function ensurePreview() {
    const data=settings(),key=JSON.stringify(data);
    if(preview?.key===key)return preview;
    message('Generando voz local…');
    const result=await api('/api/speech/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    return preview={...result,key};
  }
  $('speech-open').onclick=async()=>{
    if(!getProject())return;
    prepare();stopAudio();preview=null;
    $('speech-use-text').disabled=!getText();
    $('speech-start').value=(getPosition()/1000).toFixed(3);
    const tracks=$('speech-track');tracks.replaceChildren(new Option('Nueva pista de audio',''));
    for(const t of getProject().tracks.filter(t=>t.kind==='audio'&&!t.locked))tracks.add(new Option(t.name,t.id));
    const voices=$('speech-voice');voices.replaceChildren();
    dialog.showModal();setBusy(true);message('Consultando voces de Windows…');
    try {
      const list=await api('/api/speech/voices');
      for(const v of list)voices.add(new Option(v.name+' · '+v.culture,v.name));
      const spanish=list.find(v=>v.culture.toLowerCase().startsWith('es'));
      if(spanish)voices.value=spanish.name;
      message(list.length?'Elige una voz y escribe el texto.':'No hay voces instaladas disponibles.');
    }catch(e){message(e.message);}finally{setBusy(false);}
  };
  $('speech-use-text').onclick=()=>{const text=getText();if(text)$('speech-text').value=text.slice(0,2000);};
  $('speech-listen').onclick=async()=>{
    if(!$('speech-form').reportValidity())return;
    stopAudio();setBusy(true);
    try {
      const result=await ensurePreview();player.src=result.url;player.hidden=false;
      try{await player.play();message('Reproduciendo vista previa.');}
      catch{message('Pulsa reproducir en el control de audio para escuchar la vista previa.');}
      player.onended=()=>message('Vista previa terminada.');
    }catch(e){message(e.message);}finally{setBusy(false);}
  };
  $('speech-form').onsubmit=async e=>{
    e.preventDefault();if(busy)return;
    const startMs=Math.round(Number($('speech-start').value)*1000),chosen=$('speech-track').value;
    if(!Number.isSafeInteger(startMs)||startMs<0)return;
    stopAudio();setBusy(true);
    try {
      const result=await ensurePreview();
      const m=await api('/api/speech/commit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:result.id})});
      await refresh();let trackId=chosen;
      if(!trackId) {
        if(!await command('addTrack',{kind:'audio',name:'Narración'}))throw Error('No se pudo crear la pista');
        trackId=getProject().tracks.at(-1).id;
      }
      if(!await addMedia(m.id,trackId,startMs))throw Error('No se pudo insertar la voz');
      dialog.close();report('Voz sintetizada insertada');
    }catch(e){message(e.message);}finally{setBusy(false);}
  };
  $('speech-close').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',stopAudio);
}
