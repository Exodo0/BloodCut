import {hslBands,defaultHsl} from './hsl.js';
export function setupHslEditor({getClip,preview,save}) {
  const $=id=>document.getElementById(id),dialog=$('hsl-dialog'),band=$('hsl-band');
  let draft=null,clipId=null,frame=0;
  for(const b of hslBands){const o=document.createElement('option');o.value=b.id;o.textContent=b.label;band.append(o);}
  const fields=['hue','saturation','luminance'];
  function show() {
    for(const k of fields){$('hsl-'+k).value=draft[band.value][k];$('hsl-'+k+'-value').textContent=String(draft[band.value][k]);}
  }
  function update() {
    cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;preview(clipId,structuredClone(draft));});
  }
  $('hsl-open').onclick=()=>{
    const c=getClip();if(!c)return;
    clipId=c.id;draft=structuredClone(c.hsl||defaultHsl());band.value='red';show();dialog.showModal();
  };
  band.onchange=show;
  for(const k of fields)$('hsl-'+k).oninput=()=>{
    draft[band.value][k]=Number($('hsl-'+k).value);$('hsl-'+k+'-value').textContent=String(draft[band.value][k]);update();
  };
  $('hsl-reset-band').onclick=()=>{draft[band.value]={hue:0,saturation:0,luminance:0};show();update();};
  $('hsl-reset-all').onclick=()=>{draft=defaultHsl();show();update();};
  $('hsl-close').onclick=()=>dialog.close();
  $('hsl-save').onclick=async()=>{
    cancelAnimationFrame(frame);frame=0;
    if(await save(clipId,draft))dialog.close();
  };
  dialog.addEventListener('close',()=>{
    cancelAnimationFrame(frame);frame=0;preview(null,null);draft=null;clipId=null;
  });
}
