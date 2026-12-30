import {defaultClipSurface,surfaceLimits} from './clip-surface.js';

export function setupClipSurfaceEditor({getClip,getPosition,seekTo,preview,save}) {
  const $=id=>document.getElementById('surface-'+id),dialog=$('dialog');
  const fields=[...Object.keys(surfaceLimits),'strokeColor','shadowColor'];
  let clipId=null,draft=null;
  function render() {
    for(const key of fields) {
      $(key).value=draft[key];const out=$(key+'-value');if(out)out.textContent=String(draft[key]);
    }
  }
  $('open').onclick=()=>{
    const c=getClip();if(!c)return;clipId=c.id;draft={...defaultClipSurface(),...structuredClone(c.surface||{})};
    if(getPosition()<c.startMs||getPosition()>=c.startMs+c.timelineDuration)seekTo(c.startMs);
    render();dialog.showModal();preview(clipId,{surface:draft});
  };
  for(const key of fields)$(key).oninput=()=>{
    if(!draft)return;draft={...draft,[key]:Object.hasOwn(surfaceLimits,key)?+$(key).value:$(key).value};
    render();preview(clipId,{surface:draft});
  };
  $('reset').onclick=()=>{draft=defaultClipSurface();render();preview(clipId,{surface:draft});};
  $('close').onclick=()=>dialog.close();
  $('save').onclick=async()=>{if(await save(clipId,{surface:draft}))dialog.close();};
  dialog.addEventListener('close',()=>{preview(null,null);clipId=null;draft=null;});
}
