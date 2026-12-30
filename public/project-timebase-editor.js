import {supportsDropFrame,validTimebase,parseTimecode} from './project-timebase.js';
export function setupTimebaseEditor({getProject,getDuration,save,seek}) {
  const $=id=>document.getElementById('timebase-'+id);let signature='';
  function modeOptions() {
    const drop=$('mode').querySelector('[value="drop"]');drop.disabled=!supportsDropFrame(+$('rate').value);
    if(drop.disabled&&$('mode').value==='drop')$('mode').value='nonDrop';
  }
  function update() {
    const p=getProject();if(!p)return;
    const rate=p.frameRate??30,mode=p.timecodeMode??'nonDrop',sig=rate+':'+mode;
    if(signature!==sig){signature=sig;$('rate').value=rate;$('mode').value=mode;modeOptions();}
    $('jump').disabled=!getDuration();
  }
  $('rate').onchange=modeOptions;
  $('save').onclick=async()=>{
    const frameRate=+$('rate').value,timecodeMode=$('mode').value;
    if(!validTimebase(frameRate,timecodeMode))return;
    if(await save({frameRate,timecodeMode}))$('status').textContent='Base de tiempo guardada.';
  };
  $('jump').onclick=()=>{
    const p=getProject();if(!p)return;
    try {
      const ms=parseTimecode($('code').value,p.frameRate??30,p.timecodeMode??'nonDrop');
      if(ms>getDuration())throw Error('El código está fuera del montaje.');
      seek(ms);$('status').textContent='Cursor ubicado.';
    }catch(e){$('status').textContent=e.message;}
  };
  return {update};
}
