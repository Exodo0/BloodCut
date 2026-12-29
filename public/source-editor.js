export function setupSourceEditor({getProject,getSelected,getPosition,prepare,insert}) {
  const $=id=>document.getElementById(id),dialog=$('source-dialog');let source=null,player=null;
  const milliseconds=id=>Math.round(Number($(id).value)*1000);
  function validate() {
    const a=milliseconds('source-in'),b=milliseconds('source-out');
    const valid=!!source&&Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>=0&&b>a&&b<=source.durationMs&&!!$('source-track').value;
    $('source-insert').disabled=$('source-overwrite').disabled=!valid;
    $('source-status').textContent=valid?'Duración · '+((b-a)/1000).toFixed(3)+' s':'Revisa el rango y la pista de destino.';
    return valid;
  }
  function open(m) {
    source=m;prepare();$('source-name').textContent=m.name;
    const box=$('source-preview');box.replaceChildren();player=document.createElement(m.hasImage?'img':'video');
    if(!m.hasImage){player.controls=true;player.playsInline=true;player.preload='metadata';}
    player.src='/api/media/'+encodeURIComponent(m.id);box.append(player);
    $('source-in').value='0';$('source-out').value=String((m.hasImage?5000:m.durationMs)/1000);
    $('source-mark-in').disabled=$('source-mark-out').disabled=!!m.hasImage;
    const tracks=getProject().tracks.filter(t=>!t.locked&&(t.kind==='video'?m.hasVideo:m.hasAudio)),select=$('source-track');select.replaceChildren();
    for(const t of tracks){const option=document.createElement('option');option.value=t.id;option.textContent=t.name;select.append(option);}
    const selected=getSelected();if(tracks.some(t=>t.id===selected?.trackId))select.value=selected.trackId;
    validate();dialog.showModal();
  }
  $('source-mark-in').onclick=()=>{if(player){$('source-in').value=player.currentTime.toFixed(3);validate();}};
  $('source-mark-out').onclick=()=>{if(player){$('source-out').value=player.currentTime.toFixed(3);validate();}};
  $('source-in').oninput=$('source-out').oninput=$('source-track').onchange=validate;
  for(const [id,mode] of [['source-insert','insert'],['source-overwrite','overwrite']])$(id).onclick=async()=>{
    if(!validate())return;
    player?.pause?.();
    if(await insert({mediaId:source.id,trackId:$('source-track').value,startMs:Math.round(getPosition()),inMs:milliseconds('source-in'),outMs:milliseconds('source-out'),mode}))dialog.close();
  };
  $('source-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{player?.pause?.();player?.removeAttribute('src');player?.load?.();$('source-preview').replaceChildren();player=null;source=null;});
  return open;
}
