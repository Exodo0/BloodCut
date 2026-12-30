import {graphChannels,graphRanges,graphCurve,graphBezier,graphValue,graphSegmentValue,setGraphCurve,insertGraphKey,moveGraphKey} from './keyframe-graph.js';
import {duration} from './editing.js';
import {validInterpolation} from './interpolation.js';

export function setupKeyframeGraph({getClip,getPosition,seekTo,preview,save}) {
  const $=id=>document.getElementById('key-graph-'+id),dialog=$('dialog'),svg=$('svg');
  const ns='http://www.w3.org/2000/svg',g={x:58,y:18,w:560,h:210};
  let clip=null,draft=null,channel='x',index=0,drag=null,dirty=new Set(),range=graphRanges.x;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const keys=()=>channel==='opacityPct'?draft.opacityKeyframes:draft.keyframes;
  const field=()=>channel==='opacityPct'?'opacityKeyframes':'keyframes';
  const len=()=>duration(clip);
  const relative=()=>clamp(Math.round(getPosition()-clip.startMs),0,len());
  function node(tag,attrs={},text='') {
    const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
    if(text)el.textContent=text;return el;
  }
  function ensure() {
    if(!draft[field()]?.length)draft[field()]=insertGraphKey({...clip,...draft},channel,0);
    index=clamp(index,0,keys().length-1);
  }
  function setRange() {
    range=[...graphRanges[channel]];
    if(channel==='rotation') {
      const angles=(draft.keyframes||[]).map(k=>graphValue(k,channel,clip.rotation||0));
      range=[Math.max(-3600,Math.min(-360,...angles.map(n=>Math.floor(n/90)*90))),
        Math.min(3600,Math.max(360,...angles.map(n=>Math.ceil(n/90)*90)))];
    }
  }
  const px=t=>g.x+g.w*t/Math.max(1,len()),py=v=>g.y+g.h*(1-(v-range[0])/(range[1]-range[0]));
  function coordinates(x,y) {return {time:Math.round(clamp((x-g.x)/g.w,0,1)*len()),value:range[0]+(1-clamp((y-g.y)/g.h,0,1))*(range[1]-range[0])};}
  function render() {
    if(!draft)return;
    ensure();const list=keys(),parts=[];
    for(let i=0;i<=4;i++) {
      const y=g.y+g.h*i/4,v=range[1]-(range[1]-range[0])*i/4;
      parts.push(node('line',{x1:g.x,y1:y,x2:g.x+g.w,y2:y,class:'key-graph-grid'}),node('text',{x:g.x-8,y:y+4,'text-anchor':'end'},Number(v.toFixed(2))));
      const x=g.x+g.w*i/4;parts.push(node('line',{x1:x,y1:g.y,x2:x,y2:g.y+g.h,class:'key-graph-grid'}),
        node('text',{x,y:g.y+g.h+21,'text-anchor':'middle'},(len()*i/4000).toFixed(2)));
    }
    let path='M '+px(0)+' '+py(graphValue(list[0],channel,clip.rotation||0));
    for(let i=0;i<list.length-1;i++) {
      const a=list[i],b=list[i+1];
      for(let j=0;j<=24;j++){const p=j/24,t=a.timeMs+(b.timeMs-a.timeMs)*p;
        path+=' L '+px(t)+' '+py(graphSegmentValue(a,b,channel,p,clip.rotation||0));}
    }
    path+=' L '+px(len())+' '+py(graphValue(list.at(-1),channel,clip.rotation||0));
    parts.push(node('path',{d:path,class:'key-graph-line'}));
    parts.push(node('line',{x1:px(relative()),x2:px(relative()),y1:g.y,y2:g.y+g.h,class:'key-graph-playhead'}));
    if(index<list.length-1) {
      const a=list[index],b=list[index+1],v=graphValue(a,channel,clip.rotation||0),w=graphValue(b,channel,clip.rotation||0);
      const handles=graphBezier(graphCurve(list,index,channel));
      for(let j=0;j<2;j++) {
        const x=px(a.timeMs+(b.timeMs-a.timeMs)*handles[j*2]),y=py(v+(w-v)*handles[j*2+1]);
        const from=j?b:a;parts.push(node('line',{x1:px(from.timeMs),y1:py(graphValue(from,channel,clip.rotation||0)),x2:x,y2:y,class:'key-graph-handle-line'}),
          node('circle',{cx:x,cy:y,r:7,class:'key-graph-handle','data-handle':j}));
      }
    }
    list.forEach((k,i)=>parts.push(node('circle',{cx:px(k.timeMs),cy:py(graphValue(k,channel,clip.rotation||0)),r:i===index?7:5,
      class:'key-graph-point'+(i===index?' selected':''),'data-point':i})));
    svg.replaceChildren(...parts);
    const selected=list[index],curve=graphCurve(list,index,channel);
    $('point').replaceChildren(...list.map((k,i)=>new Option((i+1)+' · '+(k.timeMs/1000).toFixed(3)+' s',i)));
    $('point').value=index;$('time').value=(selected.timeMs/1000).toFixed(3);$('time').max=String(len()/1000);
    $('value').value=Number(graphValue(selected,channel,clip.rotation||0).toFixed(4));$('value').min=range[0];$('value').max=range[1];
    $('easing').value=curve?.easing||'linear';$('easing').disabled=index===list.length-1;
    $('remove').disabled=list.length<=1;$('add').disabled=list.length>=100;
  }
  function changed() {dirty.add(field());preview({...clip,...draft});render();}
  function seekKey() {seekTo(clip.startMs+keys()[index].timeMs);render();}
  function add(time,value=null) {
    const list=keys(),existing=list.findIndex(k=>k.timeMs===time);
    if(existing>=0)index=existing;
    else {
      if(list.length>=100){$('status').textContent='El clip ya tiene 100 claves.';return false;}
      draft[field()]=insertGraphKey({...clip,...draft},channel,time);index=keys().findIndex(k=>k.timeMs===time);dirty.add(field());
    }
    $('status').textContent='';
    if(value!=null){draft[field()]=moveGraphKey(keys(),index,channel,time,value,len());changed();}else {preview({...clip,...draft});render();}
    return true;
  }
  function updatePoint(time,value) {draft[field()]=moveGraphKey(keys(),index,channel,time,value,len());changed();}
  function setCurve(curve) {draft[field()]=setGraphCurve(keys(),index,channel,curve);changed();}
  function pointer(e) {const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return {x:p.x,y:p.y};}
  svg.addEventListener('pointerdown',e=>{
    if(!draft||e.button!==0)return;
    const point=e.target.getAttribute('data-point'),handle=e.target.getAttribute('data-handle'),p=pointer(e);
    if(handle!=null)drag={kind:'handle',handle:Number(handle)};
    else if(point!=null){index=Number(point);drag={kind:'point'};seekKey();}
    else {const v=coordinates(p.x,p.y);if(!add(v.time,v.value))return;drag={kind:'point'};seekKey();}
    svg.setPointerCapture(e.pointerId);e.preventDefault();
  });
  svg.addEventListener('pointermove',e=>{
    if(!drag)return;const p=pointer(e),v=coordinates(p.x,p.y);
    if(drag.kind==='point') {updatePoint(v.time,v.value);seekTo(clip.startMs+keys()[index].timeMs);}
    else if(index<keys().length-1) {
      const a=graphValue(keys()[index],channel,clip.rotation||0),b=graphValue(keys()[index+1],channel,clip.rotation||0);
      if(a===b)return;
      const bezier=graphBezier(graphCurve(keys(),index,channel)),start=keys()[index].timeMs,end=keys()[index+1].timeMs;
      const j=drag.handle*2,old=[...bezier],target=[(v.time-start)/(end-start),(v.value-a)/(b-a)];
      bezier[j]=target[0];bezier[j+1]=target[1];
      // Keep time and value monotone, including after editing a sliced curve.
      if(!validInterpolation({easing:'bezier',bezier})) {
        let lo=0,hi=1;
        for(let n=0;n<32;n++){const t=(lo+hi)/2;bezier[j]=old[j]+(target[0]-old[j])*t;bezier[j+1]=old[j+1]+(target[1]-old[j+1])*t;
          if(validInterpolation({easing:'bezier',bezier}))lo=t;else hi=t;}
        bezier[j]=old[j]+(target[0]-old[j])*lo;bezier[j+1]=old[j+1]+(target[1]-old[j+1])*lo;
      }
      setCurve({easing:'bezier',bezier});
    }
  });
  const end=()=>{drag=null;};svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);svg.addEventListener('lostpointercapture',end);
  svg.addEventListener('keydown',e=>{
    if(!draft)return;const k=keys()[index],v=graphValue(k,channel,clip.rotation||0),step=(range[1]-range[0])/100*(e.shiftKey?10:1);
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();updatePoint(k.timeMs+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0)*(e.shiftKey?100:10),
      v+(e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0));seekKey();
  });
  for(const [id,label] of Object.entries(graphChannels))$('channel').append(new Option(label,id));
  $('channel').onchange=()=>{channel=$('channel').value;index=0;ensure();setRange();render();};
  $('point').onchange=()=>{index=Number($('point').value);seekKey();};
  const fromFields=()=>{if(!draft)return;const t=Math.round(Number($('time').value)*1000),v=Number($('value').value);
    if(Number.isFinite(t)&&Number.isFinite(v)){updatePoint(t,v);seekKey();}};
  $('time').onchange=fromFields;$('value').onchange=fromFields;
  $('easing').onchange=()=>{const easing=$('easing').value;setCurve(easing==='bezier'?{easing,bezier:graphBezier(graphCurve(keys(),index,channel))}:{easing});};
  $('add').onclick=()=>{if(add(relative()))seekKey();};
  $('remove').onclick=()=>{if(keys().length>1){draft[field()]=keys().filter((_,i)=>i!==index);index=Math.max(0,index-1);changed();seekKey();}};
  $('close').onclick=()=>dialog.close();
  $('save').onclick=async()=>{
    $('save').disabled=true;
    try {if(!dirty.size||await save(clip.id,Object.fromEntries([...dirty].map(k=>[k,draft[k]]))))dialog.close();}
    finally {$('save').disabled=false;}
  };
  dialog.addEventListener('close',()=>{drag=null;clip=null;draft=null;dirty.clear();preview(null);});
  return {open(initial='x') {
    const c=getClip();if(!c||c.subjectLink)return;
    clip=c;draft={keyframes:structuredClone(c.keyframes||[]).sort((a,b)=>a.timeMs-b.timeMs),opacityKeyframes:structuredClone(c.opacityKeyframes||[])};
    $('status').textContent='';
    channel=Object.hasOwn(graphChannels,initial)?initial:'x';$('channel').value=channel;index=0;dirty.clear();ensure();setRange();render();dialog.showModal();
  }};
}
