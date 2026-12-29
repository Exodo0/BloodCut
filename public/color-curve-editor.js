import {channels,defaultCurves,identityCurve,curveSegments,curveValue} from './color-curves.js';
export function setupColorCurves({getClip,save}) {
  const $=id=>document.getElementById(id),dialog=$('color-curves-dialog'),graph=$('color-curve-graph'),ns='http://www.w3.org/2000/svg';
  let curves=defaultCurves(),channel='master',selected=0,drag=null;
  let saveCurrent=save;
  const node=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
  function render() {
    const points=curves[channel],segments=curveSegments(points);graph.replaceChildren();
    for(let i=0;i<=4;i++) {
      const p=255*i/4;
      graph.append(node('path',{d:`M${p} 0V255 M0 ${p}H255`,class:'curve-grid'}));
    }
    const path=Array.from({length:256},(_,i)=>(i?'L':'M')+i+' '+(255-curveValue(segments,i))).join(' ');
    graph.append(node('path',{d:path,class:'curve-line'}));
    points.forEach((p,i)=>graph.append(node('circle',{cx:p.x,cy:255-p.y,r:5,'data-index':i,class:'curve-point'+(i===selected?' active':'')})));
    const p=points[selected];$('curve-input').value=p.x;$('curve-output').value=p.y;
    $('curve-input').disabled=selected===0||selected===points.length-1;
    $('curve-remove-point').disabled=selected===0||selected===points.length-1;
    $('curve-status').textContent=points.length+' puntos · Máximo 8 por canal';
  }
  function coordinate(e) {
    const p=graph.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const v=p.matrixTransform(graph.getScreenCTM().inverse());
    return {x:Math.max(0,Math.min(255,Math.round(v.x))),y:Math.max(0,Math.min(255,Math.round(255-v.y)))};
  }
  function change(i,p) {
    const a=curves[channel],old=a[i];if(!old)return;
    old.x=i===0?0:i===a.length-1?255:Math.max(a[i-1].x+1,Math.min(a[i+1].x-1,p.x));
    old.y=Math.max(0,Math.min(255,p.y));render();
  }
  function open(clip,handler=save) {
    if(!clip)return;
    saveCurrent=handler;
    curves=structuredClone(clip.colorCurves||defaultCurves());channel='master';selected=0;$('curve-channel').value=channel;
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
      selected=a.findIndex(v=>v.x>p.x);a.splice(selected,0,p);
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
  $('curve-remove-point').onclick=()=>{const a=curves[channel];if(selected>0&&selected<a.length-1){a.splice(selected,1);selected=0;render();}};
  $('curve-reset-channel').onclick=()=>{curves[channel]=identityCurve();selected=0;render();};
  $('curve-reset-all').onclick=()=>{curves=defaultCurves();selected=0;render();};
  $('curve-close').onclick=()=>dialog.close();
  $('curve-save').onclick=async()=>{
    const value=JSON.stringify(curves)===JSON.stringify(defaultCurves())?null:structuredClone(curves);
    if(await saveCurrent(value))dialog.close();
  };
  return open;
}
