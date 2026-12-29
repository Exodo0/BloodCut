import {gradeFields,gradeAt} from './color-automation.js';
import {easings} from './interpolation.js';

export function setupColorAutomationEditor({getClip,getPosition,seekTo,preview,save}) {
  const $=id=>document.getElementById(id),dialog=$('grade-dialog');
  let clip=null,draft=null,time=0;
  const sample=()=>gradeAt(draft,time),publish=()=>preview(clip.id,structuredClone(draft));
  const rounded=v=>Object.fromEntries(gradeFields.map(f=>[f,Math.round(v[f])]));
  function render() {
    const v=sample();
    for(const f of gradeFields){$('grade-'+f).value=Math.round(v[f]);$('grade-'+f+'-value').textContent=Math.round(v[f]);}
    $('grade-time').value=time;$('grade-time-value').textContent=(time/1000).toFixed(3)+' s';
    const list=$('grade-keys');list.replaceChildren();
    for(const k of draft.colorKeys) {
      const row=document.createElement('div');row.className='layer-key-row';
      const go=document.createElement('button');go.type='button';go.textContent=(k.timeMs/1000).toFixed(3)+' s';go.onclick=()=>move(k.timeMs);
      const ease=document.createElement('select');ease.setAttribute('aria-label','Interpolación en '+go.textContent);
      for(const e of easings){const o=document.createElement('option');o.value=e;o.textContent=({linear:'Lineal',easeIn:'Acelerar',easeOut:'Desacelerar',easeInOut:'Suave'})[e];ease.append(o);}
      ease.value=k.easing||'linear';ease.onchange=()=>{k.easing=ease.value;delete k.easeFrom;delete k.easeTo;publish();};
      const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Quitar fotograma';del.onclick=()=>{
        if(draft.colorKeys.length===1){Object.assign(draft,rounded(k));draft.colorKeys=[];}else draft.colorKeys=draft.colorKeys.filter(x=>x!==k);
        render();publish();};row.append(go,ease,del);list.append(row);
    }
    $('grade-add').disabled=draft.colorKeys.length>=32&&!draft.colorKeys.some(k=>k.timeMs===time);
    $('grade-clear').disabled=!draft.colorKeys.length;
  }
  function move(t){time=Math.max(0,Math.min(clip.timelineDuration,Math.round(t)));seekTo(clip.startMs+time);render();publish();}
  function put(values) {
    const keys=draft.colorKeys,old=keys.find(k=>k.timeMs===time);
    if(old){Object.assign(old,rounded(values));return;}
    if(keys.length>=32)return;
    const a=keys.filter(k=>k.timeMs<time).at(-1),b=keys.find(k=>k.timeMs>time);
    let ease={easing:'linear'};
    if(a&&b){const lo=a.easeFrom??0,hi=a.easeTo??1,mid=lo+(hi-lo)*(time-a.timeMs)/(b.timeMs-a.timeMs);
      ease={easing:a.easing||'linear',easeFrom:mid,easeTo:hi};a.easeFrom=lo;a.easeTo=mid;}
    keys.push({timeMs:time,...rounded(values),...ease});keys.sort((a,b)=>a.timeMs-b.timeMs);
  }
  $('color-automation-open').onclick=()=>{
    clip=getClip();if(!clip)return;
    draft={...rounded(gradeAt({...clip,colorKeys:[]},0)),colorKeys:structuredClone(clip.colorKeys||[])};
    $('grade-time').max=clip.timelineDuration;move(getPosition()-clip.startMs);dialog.showModal();
  };
  $('grade-time').oninput=e=>move(+e.target.value);
  for(const f of gradeFields)$('grade-'+f).oninput=e=>{const v=sample();v[f]=+e.target.value;
    if(draft.colorKeys.length)put(v);else Object.assign(draft,rounded(v));render();publish();};
  $('grade-add').onclick=()=>{const v=sample();if(!draft.colorKeys.length&&time>0)draft.colorKeys.push({timeMs:0,...rounded(v),easing:'linear'});
    put(v);render();publish();};
  $('grade-clear').onclick=()=>{Object.assign(draft,rounded(sample()));draft.colorKeys=[];render();publish();};
  $('grade-reset').onclick=()=>{draft={brightness:0,contrast:100,saturation:100,colorKeys:[]};render();publish();};
  $('grade-close').onclick=()=>dialog.close();
  $('grade-save').onclick=async()=>{if(await save(clip.id,draft))dialog.close();};
  dialog.addEventListener('close',()=>{if(dialog.open)return;preview(null,null);clip=null;draft=null;});
}
