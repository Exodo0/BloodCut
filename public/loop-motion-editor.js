import {defaultLoopMotion,loopTypes,loopLabels,validLoopMotion} from './loop-motion.js';

export function setupLoopMotionEditor({getClip,getPosition,seekTo,preview,save}) {
  const $=id=>document.getElementById('loop-'+id),dialog=$('dialog');
  let id=null,draft=null;
  for(const type of loopTypes)$('type').add(new Option(loopLabels[type],type));
  function render() {
    $('type').value=draft?.type||'none';const v=draft||defaultLoopMotion();
    for(const key of ['period','strength','phase'])$(''+key).disabled=!draft;
    $('period').value=String(v.periodMs/1000);$('strength').value=String(v.strength);$('phase').max=String(v.periodMs-1);$('phase').value=String(v.phaseMs);
    $('strength').disabled=!draft||draft.type==='spin';
  }
  function publish(){preview(id,draft);}
  $('open').onclick=()=>{
    const c=getClip();if(!c)return;id=c.id;draft=structuredClone(c.loopMotion||null);
    if(getPosition()<c.startMs||getPosition()>=c.startMs+c.timelineDuration)seekTo(c.startMs);
    render();dialog.showModal();publish();
  };
  $('type').onchange=()=>{const type=$('type').value;draft=type==='none'?null:{...(draft||defaultLoopMotion()),type};render();publish();};
  for(const key of ['period','strength','phase'])$(key).oninput=()=>{
    if(!draft)return;
    const next={...draft,periodMs:Math.round(+$('period').value*1000),strength:+$('strength').value,phaseMs:+$('phase').value};
    next.phaseMs=Math.min(next.phaseMs,next.periodMs-1);
    if(validLoopMotion(next)){draft=next;publish();}
    $('phase').max=String(draft.periodMs-1);$('phase').value=String(draft.phaseMs);
  };
  $('reset').onclick=()=>{draft=null;render();publish();};
  $('close').onclick=()=>dialog.close();
  $('save').onclick=async()=>{if(await save(id,{loopMotion:draft}))dialog.close();};
  dialog.addEventListener('close',()=>{preview(null,null);id=null;draft=null;});
}
