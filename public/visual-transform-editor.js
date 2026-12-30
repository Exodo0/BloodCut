import {clamp,sampleTransform,editTransformFrames,editRotation,gestureTransform} from './visual-transform.js';
import {snapVisualMove} from './canvas-guides.js';
export function setupVisualTransform({getTarget,getBounds,pickTarget,selectTarget,preview,save,stop,getGuides=()=>null,showSnap=()=>{}}) {
  const $=id=>document.getElementById(id),frame=document.querySelector('.preview-frame'),overlay=$('visual-overlay'),box=$('visual-box');
  let drag=null,lastTarget='',busy=false;
  const rect=()=>frame.getBoundingClientRect();
  const local=e=>{const r=rect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  function update() {
    const enabled=$('visual-enable').checked,target=enabled&&getTarget(),bounds=target&&getBounds(target);
    overlay.hidden=!bounds;
    $('visual-animate').disabled=!enabled||target?.type!=='clip';
    const key=target?target.type+':'+target.value.id:'';
    if(key!==lastTarget){lastTarget=key;$('visual-animate').checked=target?.type==='clip'&&target.value.keyframes?.length>1||false;}
    $('visual-hint').textContent=!enabled?'':!bounds?'Selecciona una capa visible y desbloqueada.':
      target.type==='title'?'Arrastra el título o sus esquinas.':'Arrastra la capa o sus controles de escala y giro.';
    if(!bounds)return;
    Object.assign(box.style,{left:bounds.cx+'px',top:bounds.cy+'px',width:bounds.width+'px',height:bounds.height+'px',
      transform:'translate(-50%,-50%) rotate('+bounds.angle+'deg)'});
    const rotate=box.querySelector('[data-action="rotate"]');rotate.hidden=target.type!=='clip';
    rotate.style.top=bounds.cy-bounds.height/2>36?'-32px':'5px';
  }
  function result(d,point) {
    if(d.action==='move'&&!d.noSnap) {
      const move=snapVisualMove(d.bounds,{x:point.x-d.start.x,y:point.y-d.start.y},d.frame,getGuides());
      showSnap(move.lines);point={x:d.start.x+move.x,y:d.start.y+move.y};
    }
    if(d.target.type==='title') {
      const t=d.target.value,dx=point.x-d.start.x,dy=point.y-d.start.y;
      if(d.action==='move')return {...t,x:clamp(t.x+dx/d.frame.width,0,1),y:clamp(t.y+dy/d.frame.height,0,1)};
      const b=d.bounds,base=Math.hypot(d.start.x-b.cx,d.start.y-b.cy)||1;
      return {...t,size:Math.round(clamp(t.size*Math.hypot(point.x-b.cx,point.y-b.cy)/base,24,160))};
    }
    const c=d.target.value,v=gestureTransform(d.action,d.start,point,d.bounds,d.transform,d.transform.rotation,d.frame);
    if(d.action==='rotate')return {...c,...editRotation(c.keyframes,d.time,v.rotation,d.animate,c.rotation||0)};
    return {...c,keyframes:editTransformFrames(c.keyframes,d.time,v,d.animate,c.rotation||0)};
  }
  box.addEventListener('pointerdown',e=>{
    if(busy||e.button!==0)return;e.preventDefault();e.stopPropagation();stop();
    const action=e.target.closest('[data-action]')?.dataset.action||'move';
    if(action==='move'){
      const hit=pickTarget(local(e)),current=getTarget();
      if(hit&&(hit.type!==current?.type||hit.value.id!==current?.value.id))selectTarget(hit);
    }
    const target=getTarget(),bounds=target&&getBounds(target);if(!bounds)return;
    const time=target.timeMs||0;
    drag={target,bounds,time,action,start:local(e),frame:rect(),transform:sampleTransform(target.value.keyframes,time,target.value.rotation||0),
      animate:$('visual-animate').checked,pointer:e.pointerId};
    box.setPointerCapture(e.pointerId);box.focus();
  });
  box.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    try{drag.value=result(drag,local(e));preview({type:drag.target.type,value:drag.value});}catch{}
  });
  async function finish(e,cancel=false) {
    if(!drag||e.pointerId!==drag.pointer)return;
    const d=drag;drag=null;
    showSnap([]);
    if(box.hasPointerCapture(e.pointerId))box.releasePointerCapture(e.pointerId);
    if(!cancel&&d.value){busy=true;try{await save(d.target,{type:d.target.type,value:d.value});}finally{busy=false;preview(null);update();}}
    else{preview(null);update();}
  }
  box.addEventListener('pointerup',e=>finish(e));
  box.addEventListener('pointercancel',e=>finish(e,true));
  box.addEventListener('lostpointercapture',e=>{if(drag)finish(e,true);});
  frame.addEventListener('pointerdown',e=>{
    if(!$('visual-enable').checked||e.target.closest('#visual-box')||busy)return;
    const target=pickTarget(local(e));if(target){stop();selectTarget(target);update();}
  });
  box.addEventListener('keydown',async e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||busy||drag)return;
    const target=getTarget(),bounds=target&&getBounds(target);if(!bounds)return;
    e.preventDefault();e.stopPropagation();stop();
    const n=e.shiftKey?10:1,start={x:bounds.cx,y:bounds.cy},point={x:start.x+(e.key==='ArrowRight'?n:e.key==='ArrowLeft'?-n:0),
      y:start.y+(e.key==='ArrowDown'?n:e.key==='ArrowUp'?-n:0)};
    const d={target,bounds,time:target.timeMs||0,action:'move',start,frame:rect(),noSnap:true,transform:sampleTransform(target.value.keyframes,target.timeMs||0,target.value.rotation||0),animate:$('visual-animate').checked};
    const value=result(d,point);busy=true;try{await save(target,{type:target.type,value});}finally{busy=false;preview(null);update();}
  });
  $('visual-enable').onchange=update;new ResizeObserver(update).observe(frame);
  return {update};
}
