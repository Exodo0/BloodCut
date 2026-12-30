import {channels,defaultCurves,identityCurve,curveSegments,curveValue} from './color-curves.js';
import {editableCurvesAt} from './curve-automation.js';
import {easings} from './interpolation.js';
export function setupColorCurves({getClip,save,getPosition=()=>0,seekTo=()=>{},preview=()=>{}}) {
  const $=id=>document.getElementById(id),dialog=$('color-curves-dialog'),graph=$('color-curve-graph'),ns='http://www.w3.org/2000/svg';
  let curves=defaultCurves(),channel='master',selected=0,drag=null;
  let saveCurrent=save;
  let clip=null,keys=[],base=null,time=0,animated=false,frame=0;
  const draft=()=>({colorCurves:base,curveKeys:keys});
  function publish(){
    if(!animated)return;
    cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(clip)preview(clip.id,draft(),time);});
  }
  function put(){
    if(!animated||!keys.length){base=structuredClone(curves);publish();return;}
    const old=keys.find(k=>k.timeMs===time);
    if(old)old.curves=structuredClone(curves);
    else if(keys.length<16){
      const a=keys.filter(k=>k.timeMs<time).at(-1),b=keys.find(k=>k.timeMs>time);let ease={easing:'linear'};
      if(a&&b){const lo=a.easeFrom??0,hi=a.easeTo??1,mid=lo+(hi-lo)*(time-a.timeMs)/(b.timeMs-a.timeMs);
        ease={easing:a.easing||'linear',easeFrom:mid,easeTo:hi};a.easeFrom=lo;a.easeTo=mid;}
      keys.push({timeMs:time,curves:structuredClone(curves),...ease});keys.sort((a,b)=>a.timeMs-b.timeMs);
    }
    renderKeys();publish();
  }
  function renderKeys(){
    if(!animated)return;
    $('curve-time').value=time;$('curve-time-value').textContent=(time/1000).toFixed(3)+' s';
    const list=$('curve-keys');list.replaceChildren();
    for(const k of keys){
      const row=document.createElement('div');row.className='layer-key-row';
      const go=document.createElement('button');go.type='button';go.textContent=(k.timeMs/1000).toFixed(3)+' s';go.onclick=()=>move(k.timeMs);
      const ease=document.createElement('select');ease.setAttribute('aria-label','Interpolación en '+go.textContent);
      for(const e of easings){const o=document.createElement('option');o.value=e;o.textContent=({linear:'Lineal',easeIn:'Acelerar',easeOut:'Desacelerar',easeInOut:'Suave'})[e];ease.append(o);}
      ease.value=k.easing||'linear';ease.onchange=()=>{k.easing=ease.value;delete k.easeFrom;delete k.easeTo;publish();};
      const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Quitar fotograma';del.onclick=()=>{
        if(keys.length===1){base=structuredClone(k.curves);keys=[];}else keys=keys.filter(x=>x!==k);
        move(time);
      };row.append(go,ease,del);list.append(row);
    }
    $('curve-key-add').disabled=keys.length>=16&&!keys.some(k=>k.timeMs===time);
    $('curve-keys-clear').disabled=!keys.length;
  }
  function move(t){
    time=Math.max(0,Math.min(clip.timelineDuration,Math.round(t)));seekTo(clip.startMs+time);
    curves=editableCurvesAt(draft(),time);selected=0;render();renderKeys();publish();
  }
  const node=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
  function render() {
    const points=curves[channel],segments=curveSegments(points);graph.replaceChildren();
    const locked=animated&&keys.length>=16&&!keys.some(k=>k.timeMs===time);
    graph.style.pointerEvents=locked?'none':'';graph.tabIndex=locked?-1:0;
    for(const id of ['curve-output','curve-reset-channel','curve-reset-all'])$(id).disabled=locked;
    for(let i=0;i<=4;i++) {
      const p=255*i/4;
      graph.append(node('path',{d:`M${p} 0V255 M0 ${p}H255`,class:'curve-grid'}));
    }
    const path=Array.from({length:256},(_,i)=>(i?'L':'M')+i+' '+(255-curveValue(segments,i))).join(' ');
    graph.append(node('path',{d:path,class:'curve-line'}));
    points.forEach((p,i)=>graph.append(node('circle',{cx:p.x,cy:255-p.y,r:5,'data-index':i,class:'curve-point'+(i===selected?' active':'')})));
    const p=points[selected];$('curve-input').value=p.x;$('curve-output').value=p.y;
    $('curve-input').disabled=locked||selected===0||selected===points.length-1;
    $('curve-remove-point').disabled=locked||selected===0||selected===points.length-1;
    $('curve-status').textContent=locked?'Máximo 16 fotogramas. Selecciona uno existente para editarlo.':points.length+' puntos · Máximo 8 por canal';
  }
  function coordinate(e) {
    const p=graph.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const v=p.matrixTransform(graph.getScreenCTM().inverse());
    return {x:Math.max(0,Math.min(255,Math.round(v.x))),y:Math.max(0,Math.min(255,Math.round(255-v.y)))};
  }
  function change(i,p) {
    const a=curves[channel],old=a[i];if(!old)return;
    old.x=i===0?0:i===a.length-1?255:Math.max(a[i-1].x+1,Math.min(a[i+1].x-1,p.x));
    old.y=Math.max(0,Math.min(255,p.y));put();render();
  }
  function open(item,handler=save) {
    if(!item)return;
    clip=item;animated=Number.isFinite(clip.timelineDuration);
    saveCurrent=handler;
    base=structuredClone(clip.colorCurves||defaultCurves());keys=structuredClone(clip.curveKeys||[]);
    $('curve-automation').hidden=!animated;
    if(animated){$('curve-time').max=clip.timelineDuration;move(getPosition()-clip.startMs);}
    else curves=structuredClone(base);
    channel='master';selected=0;$('curve-channel').value=channel;
    render();dialog.showModal();graph.focus();
  }
  $('color-curves-open').onclick=()=>open(getClip());
  graph.tabIndex=0;
  graph.onpointerdown=e=>{
    if(e.button!==0)return;
    const a=curves[channel],index=e.target.getAttribute('data-index');
    if(index!=null)selected=Number(index);
    else {
      if(a.length>=8)return;
      const p=coordinate(e);if(p.x===0||p.x===255||a.some(v=>Math.abs(v.x-p.x)<3))return;
      selected=a.findIndex(v=>v.x>p.x);a.splice(selected,0,p);put();
    }
    drag={id:e.pointerId,i:selected};graph.setPointerCapture(e.pointerId);render();
  };
  graph.onpointermove=e=>{if(drag?.id===e.pointerId)change(drag.i,coordinate(e));};
  graph.onpointerup=graph.onpointercancel=()=>{drag=null;};
  graph.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();const p=curves[channel][selected],n=e.shiftKey?10:1;
    change(selected,{x:p.x+(e.key==='ArrowRight'?n:e.key==='ArrowLeft'?-n:0),y:p.y+(e.key==='ArrowUp'?n:e.key==='ArrowDown'?-n:0)});
  };
  $('curve-channel').onchange=e=>{channel=e.target.value;selected=0;render();};
  for(const [id,axis] of [['curve-input','x'],['curve-output','y']])$(id).onchange=e=>{
    const value=Number(e.target.value),p=curves[channel][selected];if(Number.isInteger(value)&&value>=0&&value<=255)change(selected,{...p,[axis]:value});else render();
  };
  $('curve-remove-point').onclick=()=>{const a=curves[channel];if(selected>0&&selected<a.length-1){a.splice(selected,1);selected=0;put();render();}};
  $('curve-reset-channel').onclick=()=>{curves[channel]=identityCurve();selected=0;put();render();};
  $('curve-reset-all').onclick=()=>{curves=defaultCurves();selected=0;put();render();};
  $('curve-time').oninput=e=>{if(animated)move(+e.target.value);};
  $('curve-key-add').onclick=()=>{
    if(!animated)return;
    if(!keys.length&&time>0)keys.push({timeMs:0,curves:structuredClone(base),easing:'linear'});
    if(!keys.length)keys.push({timeMs:time,curves:structuredClone(curves),easing:'linear'});
    else put();
    renderKeys();publish();
  };
  $('curve-keys-clear').onclick=()=>{base=structuredClone(curves);keys=[];renderKeys();publish();};
  $('curve-close').onclick=()=>dialog.close();
  $('curve-save').onclick=async()=>{
    const value=JSON.stringify(base)===JSON.stringify(defaultCurves())?null:structuredClone(base);
    if(await saveCurrent(value,structuredClone(keys),clip?.id))dialog.close();
  };
  dialog.addEventListener('close',()=>{cancelAnimationFrame(frame);frame=0;if(animated)preview(null,null,0);clip=null;animated=false;});
  return open;
}
