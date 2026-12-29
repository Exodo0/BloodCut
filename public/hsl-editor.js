import {hslBands,defaultHsl} from './hsl.js';
import {hslAt,roundHsl} from './hsl-automation.js';
import {easings} from './interpolation.js';

export function setupHslEditor({getClip,getPosition,seekTo,preview,save}) {
  const $=id=>document.getElementById(id),dialog=$('hsl-dialog'),band=$('hsl-band');
  let draft=null,clip=null,time=0,frame=0;
  const fields=['hue','saturation','luminance'];
  for(const b of hslBands){const o=document.createElement('option');o.value=b.id;o.textContent=b.label;band.append(o);}
  const sample=()=>hslAt(draft,time)||defaultHsl();
  function publish() {
    cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(draft)preview(clip.id,sample());});
  }
  function show() {
    const value=sample()[band.value];
    for(const k of fields){$( 'hsl-'+k).value=Math.round(value[k]);$('hsl-'+k+'-value').textContent=String(Math.round(value[k]));}
    $('hsl-time').value=time;$('hsl-time-value').textContent=(time/1000).toFixed(3)+' s';
    const list=$('hsl-keys');list.replaceChildren();
    for(const k of draft.hslKeys) {
      const row=document.createElement('div');row.className='layer-key-row';
      const go=document.createElement('button');go.type='button';go.textContent=(k.timeMs/1000).toFixed(3)+' s';go.onclick=()=>move(k.timeMs);
      const ease=document.createElement('select');ease.setAttribute('aria-label','Interpolación en '+go.textContent);
      for(const e of easings){const o=document.createElement('option');o.value=e;o.textContent=({linear:'Lineal',easeIn:'Acelerar',easeOut:'Desacelerar',easeInOut:'Suave'})[e];ease.append(o);}
      ease.value=k.easing||'linear';ease.onchange=()=>{k.easing=ease.value;delete k.easeFrom;delete k.easeTo;publish();};
      const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Quitar fotograma';del.onclick=()=>{
        if(draft.hslKeys.length===1){draft.hsl=structuredClone(k.hsl);draft.hslKeys=[];}else draft.hslKeys=draft.hslKeys.filter(x=>x!==k);
        show();publish();};row.append(go,ease,del);list.append(row);
    }
    $('hsl-key-add').disabled=draft.hslKeys.length>=16&&!draft.hslKeys.some(k=>k.timeMs===time);
    $('hsl-keys-clear').disabled=!draft.hslKeys.length;
  }
  function move(t){time=Math.max(0,Math.min(clip.timelineDuration,Math.round(t)));seekTo(clip.startMs+time);show();publish();}
  function put(hsl) {
    const keys=draft.hslKeys,old=keys.find(k=>k.timeMs===time);
    if(old){old.hsl=roundHsl(hsl);return;}
    if(keys.length>=16)return;
    const a=keys.filter(k=>k.timeMs<time).at(-1),b=keys.find(k=>k.timeMs>time);let ease={easing:'linear'};
    if(a&&b){const lo=a.easeFrom??0,hi=a.easeTo??1,mid=lo+(hi-lo)*(time-a.timeMs)/(b.timeMs-a.timeMs);
      ease={easing:a.easing||'linear',easeFrom:mid,easeTo:hi};a.easeFrom=lo;a.easeTo=mid;}
    keys.push({timeMs:time,hsl:roundHsl(hsl),...ease});keys.sort((a,b)=>a.timeMs-b.timeMs);
  }
  function update(value) {
    if(draft.hslKeys.length)put(value);else draft.hsl=roundHsl(value);
    show();publish();
  }
  $('hsl-open').onclick=()=>{clip=getClip();if(!clip)return;
    draft={hsl:structuredClone(clip.hsl||defaultHsl()),hslKeys:structuredClone(clip.hslKeys||[])};
    band.value='red';$('hsl-time').max=clip.timelineDuration;move(getPosition()-clip.startMs);dialog.showModal();};
  $('hsl-time').oninput=e=>move(+e.target.value);band.onchange=show;
  for(const k of fields)$('hsl-'+k).oninput=e=>{const value=roundHsl(sample());value[band.value][k]=+e.target.value;update(value);};
  $('hsl-reset-band').onclick=()=>{const value=roundHsl(sample());value[band.value]={hue:0,saturation:0,luminance:0};update(value);};
  $('hsl-reset-all').onclick=()=>update(defaultHsl());
  $('hsl-key-add').onclick=()=>{const value=sample();if(!draft.hslKeys.length&&time>0)draft.hslKeys.push({timeMs:0,hsl:roundHsl(draft.hsl),easing:'linear'});
    put(value);show();publish();};
  $('hsl-keys-clear').onclick=()=>{draft.hsl=roundHsl(sample());draft.hslKeys=[];show();publish();};
  $('hsl-close').onclick=()=>dialog.close();
  $('hsl-save').onclick=async()=>{cancelAnimationFrame(frame);frame=0;if(await save(clip.id,draft))dialog.close();};
  dialog.addEventListener('close',()=>{cancelAnimationFrame(frame);frame=0;preview(null,null);draft=null;clip=null;});
}
