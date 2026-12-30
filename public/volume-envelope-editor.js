import {duration,volumeAt} from './editing.js';
import {envelopeGraph,envelopePosition,envelopeCoordinate,moveEnvelopePoint,insertEnvelopePoint,
  envelopePreset,envelopePath,envelopeWavePath,setEnvelopeCurve} from './volume-envelope.js';
import {effectiveBezier,validInterpolation} from './interpolation.js';

export function setupVolumeEnvelope({getClip,getMedia,getPosition,seekTo,preview,play,isPlaying,stop,loadWave,save}) {
  const $=id=>document.getElementById(id),f=k=>$('volume-graph-'+k);
  const dialog=f('dialog'),graph=f('svg'),ns='http://www.w3.org/2000/svg';
  let clip=null,keys=[],level=100,index=-1,drag=null,wave='',generation=0;
  function node(tag,attrs,text) {
    const n=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(text!=null)n.textContent=text;return n;
  }
  const len=()=>duration(clip);
  const publish=()=>preview(clip.id,{volumePct:level,volumeKeyframes:keys});
  function render() {
    const g=envelopeGraph,l=len();graph.replaceChildren();
    if(wave)graph.append(node('path',{d:wave,class:'volume-wave'}));
    for(const v of [0,50,100,150,200]) {
      const {y}=envelopePosition(0,v,l);
      graph.append(node('path',{d:'M'+g.left+' '+y+' H'+(g.left+g.width),class:'volume-grid'}));
      graph.append(node('text',{x:g.left-6,y:y+4,'text-anchor':'end',class:'volume-label'},v+'%'));
    }
    for(const fraction of [0,.25,.5,.75,1]) {
      const {x}=envelopePosition(l*fraction,0,l);
      graph.append(node('path',{d:'M'+x+' '+g.top+' V'+(g.top+g.height),class:'volume-grid'}));
      graph.append(node('text',{x,y:207,'text-anchor':'middle',class:'volume-label'},(l*fraction/1000).toFixed(2)+' s'));
    }
    graph.append(node('path',{d:envelopePath(keys,level,l),class:'volume-line'}));
    const cursor=envelopePosition(getPosition()-clip.startMs,0,l).x;
    graph.append(node('path',{d:'M'+cursor+' '+g.top+' V'+(g.top+g.height),class:'volume-cursor'}));
    keys.forEach((k,i)=>{
      const p=envelopePosition(k.timeMs,k.volumePct,l);
      graph.append(node('circle',{cx:p.x,cy:p.y,r:i===index?7:5,'data-index':i,class:'volume-point'+(i===index?' active':'')}));
    });
    if(index>=0&&index<keys.length-1){
      const a=keys[index],b=keys[index+1],h=effectiveBezier(a);
      for(let j=0;j<2;j++){
        const p=envelopePosition(a.timeMs+(b.timeMs-a.timeMs)*h[j*2],a.volumePct+(b.volumePct-a.volumePct)*h[j*2+1],l);
        const base=envelopePosition(j?b.timeMs:a.timeMs,j?b.volumePct:a.volumePct,l);
        graph.append(node('line',{x1:base.x,y1:base.y,x2:p.x,y2:p.y,class:'key-graph-handle-line'}),
          node('circle',{cx:p.x,cy:p.y,r:6,'data-handle':j,class:'key-graph-handle'}));
      }
    }
    const select=f('point');select.replaceChildren();
    keys.forEach((k,i)=>{const o=document.createElement('option');o.value=i;o.textContent=(i+1)+' · '+(k.timeMs/1000).toFixed(3)+' s';select.append(o);});
    select.value=String(index);select.disabled=!keys.length;
    const k=keys[index];f('time').disabled=f('value').disabled=!k;
    f('time').value=k?(k.timeMs/1000).toFixed(3):'0';
    f('value').value=k?Math.round(k.volumePct):level;
    f('remove').disabled=!k;f('add').disabled=keys.length>=100||keys.length>l;
    f('easing').disabled=index<0||index>=keys.length-1;f('easing').value=k?.easing||'linear';
  }
  function coordinate(e) {
    const p=graph.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const v=p.matrixTransform(graph.getScreenCTM().inverse());
    return {x:v.x,y:v.y,...envelopeCoordinate(v.x,v.y,len())};
  }
  function changed(){f('preset').value='custom';render();publish();}
  function seek(){if(keys[index])seekTo(clip.startMs+keys[index].timeMs);}
  function insert(t,v) {
    if(!keys.length) {
      keys=[{timeMs:0,volumePct:level},{timeMs:len(),volumePct:level}];
      const edge=keys.findIndex(k=>k.timeMs===t);
      if(edge>=0){keys[edge].volumePct=v;index=edge;changed();return true;}
    }
    const result=insertEnvelopePoint(keys,t,v,len());if(!result)return false;
    keys=result.keys;index=result.index;changed();return true;
  }
  function move(t,v){keys=moveEnvelopePoint(keys,index,t,v,len());changed();}
  function remove() {
    if(index<0)return;
    keys.splice(index,1);index=Math.min(index,keys.length-1);changed();
  }
  f('open').onclick=()=>{
    clip=getClip();if(!clip)return;
    stop();level=clip.volumePct??100;keys=structuredClone(clip.volumeKeyframes||[]);
    keys.sort((a,b)=>a.timeMs-b.timeMs);index=keys.length?0:-1;drag=null;wave='';
    f('preset').value='custom';f('fade').value=Math.min(1,len()/1000).toFixed(3);f('depth').value='25';
    const generationId=++generation,m=getMedia(clip);
    render();dialog.showModal();graph.focus();publish();
    Promise.resolve(loadWave(m)).then(bins=>{
      if(generationId!==generation||!dialog.open||!bins)return;
      wave=envelopeWavePath(bins,m,clip);render();
    }).catch(()=>{});
  };
  graph.onpointerdown=e=>{
    if(e.button!==0)return;
    const p=coordinate(e),target=e.target.getAttribute('data-index'),handle=e.target.getAttribute('data-handle'),g=envelopeGraph;
    if(handle!=null){drag={id:e.pointerId,handle:Number(handle)};graph.setPointerCapture(e.pointerId);return;}
    if(target!=null){index=Number(target);render();}
    else {
      if(p.x<g.left||p.x>g.left+g.width||p.y<g.top||p.y>g.top+g.height)return;
      if(!insert(p.timeMs,p.volumePct))return;
    }
    drag={id:e.pointerId};graph.setPointerCapture(e.pointerId);
  };
  graph.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const p=coordinate(e);
    if(drag.handle==null){move(p.timeMs,p.volumePct);return;}
    const a=keys[index],b=keys[index+1];if(!b||a.volumePct===b.volumePct)return;
    const h=effectiveBezier(a),old=[...h],j=drag.handle*2,target=[(p.timeMs-a.timeMs)/(b.timeMs-a.timeMs),(p.volumePct-a.volumePct)/(b.volumePct-a.volumePct)];
    h[j]=target[0];h[j+1]=target[1];
    if(!validInterpolation({easing:'bezier',bezier:h})){
      let lo=0,hi=1;
      for(let n=0;n<32;n++){const t=(lo+hi)/2;h[j]=old[j]+(target[0]-old[j])*t;h[j+1]=old[j+1]+(target[1]-old[j+1])*t;
        if(validInterpolation({easing:'bezier',bezier:h}))lo=t;else hi=t;}
      h[j]=old[j]+(target[0]-old[j])*lo;h[j+1]=old[j+1]+(target[1]-old[j+1])*lo;
    }
    keys=setEnvelopeCurve(keys,index,{easing:'bezier',bezier:h});changed();
  };
  graph.onpointerup=graph.onpointercancel=()=>{drag=null;};
  graph.onkeydown=e=>{
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();return;}
    if(!keys[index]||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();const k=keys[index],step=e.shiftKey?10:1;
    move(k.timeMs+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),
      k.volumePct+(e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0));
  };
  f('point').onchange=()=>{index=Number(f('point').value);render();seek();};
  f('easing').onchange=()=>{
    const easing=f('easing').value;
    keys=setEnvelopeCurve(keys,index,easing==='bezier'?{easing,bezier:effectiveBezier(keys[index])}:{easing});changed();
  };
  f('time').onchange=f('value').onchange=()=>{
    if(keys[index]&&f('time').checkValidity()&&f('value').checkValidity()&&f('time').value!==''&&f('value').value!=='')
      move(Math.round(Number(f('time').value)*1000),Number(f('value').value));
    else render();
  };
  f('add').onclick=()=>{
    const t=Math.max(0,Math.min(len(),Math.round(getPosition()-clip.startMs)));
    const existing=keys.findIndex(k=>k.timeMs===t);
    if(existing>=0){index=existing;render();return;}
    insert(t,Math.round(volumeAt({volumePct:level,volumeKeyframes:keys},t)));
  };
  f('remove').onclick=remove;
  f('preset').onchange=()=>{
    const kind=f('preset').value;if(kind==='custom')return;
    const fade=Math.round(Number(f('fade').value)*1000),depth=Number(f('depth').value);
    keys=envelopePreset(kind,len(),level,Number.isFinite(fade)?Math.max(1,fade):1000,depth);
    index=keys.length?0:-1;render();publish();
  };
  for(const k of ['fade','depth'])f(k).onchange=()=>{if(f('preset').value!=='custom')f('preset').onchange();};
  f('clear').onclick=()=>{keys=[];index=-1;f('preset').value='custom';changed();};
  f('play').onclick=()=>{f('play').textContent=play()?'Pausar':'Escuchar clip';};
  f('close').onclick=()=>dialog.close();
  f('save').onclick=async()=>{
    f('save').disabled=true;
    try {if(await save(clip.id,structuredClone(keys)))dialog.close();}
    finally{f('save').disabled=false;}
  };
  dialog.addEventListener('close',()=>{
    generation++;stop();preview(null,null);clip=null;keys=[];wave='';f('play').textContent='Escuchar clip';
  });
  return ()=>{
    if(!dialog.open||!clip)return;
    const cursor=graph.querySelector('.volume-cursor');
    if(cursor) {
      const x=envelopePosition(getPosition()-clip.startMs,0,len()).x,g=envelopeGraph;
      cursor.setAttribute('d','M'+x+' '+g.top+' V'+(g.top+g.height));
    }
    f('play').textContent=isPlaying()?'Pausar':'Escuchar clip';
  };
}
