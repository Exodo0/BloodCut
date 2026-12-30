import {adjustmentDefaults} from './adjustments.js';
import {defaultCensor,censorBounds,validCensor,trackedCensorKeys} from './censor.js';
import {duration} from './editing.js';

export function setupCensorEditor({getProject,getPosition,getSelected,getCanvas,seekTo,preview,command}) {
  const $=id=>document.getElementById(id),panel=$('censor-panel'),box=$('censor-box');
  const field=k=>$('censor-'+k),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const geometry=['x','y','width','height','feather'];
  let draft=null,editing=null,keyTime=0,drag=null,signature='',planRevision=null;
  const length=()=>draft.endMs-draft.startMs;
  const cursor=()=>clamp(Math.round(getPosition()-draft.startMs),0,length());
  function fit(k) {
    k.width=clamp(k.width,1,100);k.height=clamp(k.height,1,100);
    k.x=clamp(k.x,k.width/2,100-k.width/2);k.y=clamp(k.y,k.height/2,100-k.height/2);
    k.feather=clamp(k.feather,0,100);return k;
  }
  function publish(){preview(draft?structuredClone(draft):null);}
  function sync() {
    box.hidden=!draft||getPosition()<draft.startMs||getPosition()>=draft.endMs;
    if(!draft)return;
    if(!box.hidden) {
      const b=censorBounds(draft.censor,cursor());
      Object.assign(box.style,{left:(b.x-b.width/2)+'%',top:(b.y-b.height/2)+'%',width:b.width+'%',height:b.height+'%',
        borderRadius:draft.censor.shape==='ellipse'?'50%':'0'});
    }
    const keys=draft.censor.keys;
    const sig=keys.map(k=>k.timeMs).join(',');
    if(sig!==signature) {
      signature=sig;field('key').replaceChildren();
      for(const k of keys) {const o=document.createElement('option');o.value=k.timeMs;o.textContent=(k.timeMs/1000).toFixed(3)+' s';field('key').append(o);}
    }
    const k=keys.find(k=>k.timeMs===keyTime)||keys[0];keyTime=k.timeMs;field('key').value=keyTime;
    for(const f of geometry)if(document.activeElement!==field(f))field(f).value=Number(k[f].toFixed(2));
    if(document.activeElement!==field('easing'))field('easing').value=k.easing||'linear';
    field('remove-key').disabled=keys.length<=1;
    field('add-key').disabled=keys.length>=40;
  }
  function ensureKey(time) {
    const keys=draft.censor.keys;let k=keys.find(k=>k.timeMs===time);
    if(!k&&keys.length<40){k={timeMs:time,...censorBounds(draft.censor,time),easing:'linear'};keys.push(k);keys.sort((a,b)=>a.timeMs-b.timeMs);}
    if(k)keyTime=k.timeMs;
    return k;
  }
  function close() {draft=null;editing=null;planRevision=null;drag=null;panel.hidden=true;box.hidden=true;signature='';publish();}
  function open(layer=null,plan=null) {
    if(!getProject())return;
    const c=getSelected(),start=c?c.startMs:Math.round(getPosition());
    editing=plan?null:layer?.id||null;planRevision=plan?.revision??null;
    draft=plan?{...structuredClone(layer),id:crypto.randomUUID()}:layer?structuredClone(layer):{...adjustmentDefaults(),name:'Censura',id:crypto.randomUUID(),
      startMs:start,endMs:start+(c?duration(c):3000),censor:defaultCensor()};
    for(const k of ['name','mode','shape','strength'])field(k).value=(k==='name'?draft:draft.censor)[k];
    field('enabled').checked=draft.enabled;
    field('start').value=(draft.startMs/1000).toFixed(3);field('end').value=(draft.endMs/1000).toFixed(3);
    field('source').replaceChildren();
    for(const clip of getProject().clips.filter(c=>c.trackingFrames?.length)) {
      const o=document.createElement('option');o.value=clip.id;o.textContent=clip.name||getProject().media.find(m=>m.id===clip.mediaId)?.name||clip.id;field('source').append(o);
    }
    field('copy-track').disabled=!field('source').options.length;
    field('delete').hidden=!editing;field('status').textContent='';
    panel.hidden=false;keyTime=draft.censor.keys[0].timeMs;signature='';
    seekTo(draft.startMs+keyTime);publish();sync();
    if(plan)field('status').textContent='Revisa la cobertura en toda la línea de tiempo. '+(plan.quality?.occluded?'Hay '+plan.quality.occluded+' muestras con oclusión.':'El seguimiento puede perder el sujeto.');
  }
  $('add-censor').onclick=()=>open();
  for(const k of ['name','mode','shape','strength','enabled'])field(k).addEventListener('input',()=>{
    if(!draft)return;
    if(k==='name')draft.name=field(k).value;
    else if(k==='enabled')draft.enabled=field(k).checked;
    else draft.censor[k]=k==='strength'?Number(field(k).value):field(k).value;
    publish();
  });
  for(const k of ['start','end'])field(k).addEventListener('change',()=>{
    if(!draft)return;
    const start=Math.round(Number(field('start').value)*1000),end=Math.round(Number(field('end').value)*1000);
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start)return;
    const old=length(),len=end-start,byTime=new Map();
    for(const key of draft.censor.keys){const timeMs=Math.round(key.timeMs*len/old);byTime.set(timeMs,{...key,timeMs});}
    draft.startMs=start;draft.endMs=end;draft.censor.keys=[...byTime.values()];keyTime=0;publish();sync();
  });
  field('key').onchange=()=>{if(!draft)return;keyTime=Number(field('key').value);seekTo(draft.startMs+keyTime);sync();};
  for(const k of [...geometry,'easing'])field(k).addEventListener('change',()=>{
    if(!draft)return;
    const key=draft.censor.keys.find(k=>k.timeMs===keyTime);if(!key)return;
    if(k==='easing'){key.easing=field(k).value;delete key.easeFrom;delete key.easeTo;}
    else if(Number.isFinite(Number(field(k).value)))key[k]=Number(field(k).value);
    fit(key);publish();sync();
  });
  field('add-key').onclick=()=>{if(draft&&ensureKey(cursor())){publish();sync();}};
  field('remove-key').onclick=()=>{if(!draft||draft.censor.keys.length<=1)return;
    draft.censor.keys=draft.censor.keys.filter(k=>k.timeMs!==keyTime);keyTime=draft.censor.keys[0].timeMs;publish();sync();};
  field('copy-track').onclick=()=>{
    const p=getProject(),c=p?.clips.find(c=>c.id===field('source').value);if(!draft||!c)return;
    const m=p.media.find(m=>m.id===(c.stabilizedId||c.mediaId));if(!m)return;
    const keys=trackedCensorKeys(c,m,getCanvas());if(!keys.length)return;
    draft.startMs=c.startMs;draft.endMs=c.startMs+duration(c);draft.censor.keys=keys;keyTime=0;
    field('start').value=(draft.startMs/1000).toFixed(3);field('end').value=(draft.endMs/1000).toFixed(3);
    seekTo(draft.startMs);publish();sync();
  };
  box.addEventListener('pointerdown',e=>{
    if(!draft||e.button!==0)return;
    const r=box.parentElement.getBoundingClientRect(),time=cursor(),k=ensureKey(time);if(!k)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,r,base:{...k},corner:e.target.dataset.corner||'',time};
    box.setPointerCapture(e.pointerId);e.preventDefault();publish();sync();
  });
  box.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId||!draft)return;
    const k=draft.censor.keys.find(k=>k.timeMs===drag.time);if(!k)return;
    const {base:b,corner,r}=drag,dx=(e.clientX-drag.x)/r.width*100,dy=(e.clientY-drag.y)/r.height*100;
    if(!corner){k.x=b.x+dx;k.y=b.y+dy;}
    else {
      let l=b.x-b.width/2,rr=b.x+b.width/2,t=b.y-b.height/2,bb=b.y+b.height/2;
      if(corner.includes('l'))l=clamp(l+dx,0,rr-1);else rr=clamp(rr+dx,l+1,100);
      if(corner.includes('t'))t=clamp(t+dy,0,bb-1);else bb=clamp(bb+dy,t+1,100);
      Object.assign(k,{x:(l+rr)/2,y:(t+bb)/2,width:rr-l,height:bb-t});
    }
    fit(k);publish();sync();
  });
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])box.addEventListener(ev,()=>{drag=null;});
  box.onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!draft||!delta)return;e.preventDefault();const k=ensureKey(cursor());if(!k)return;
    k.x+=delta[0]*(e.shiftKey?5:1);k.y+=delta[1]*(e.shiftKey?5:1);fit(k);publish();sync();
  };
  panel.onsubmit=async e=>{
    e.preventDefault();if(!draft)return;
    if(!validCensor(draft.censor,length())||!draft.name.trim()){field('status').textContent='Revisa los valores de la zona.';return;}
    const {id,...settings}=draft;
    if(await command(editing?'updateAdjustment':'addAdjustment',{id,settings,...(planRevision!=null?{expectedRevision:planRevision}:{})}))close();
    else field('status').textContent='No se pudo guardar la censura.';
  };
  field('delete').onclick=async()=>{if(editing&&await command('deleteAdjustment',{id:editing}))close();};
  field('cancel').onclick=close;
  return {open,openPlan:plan=>open(plan.settings,plan),sync,close:()=>{if(draft)close();}};
}
