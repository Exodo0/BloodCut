import {duration} from './editing.js';
import {sourceToTime,timeToSource} from './retiming.js';
import {validTrackingAnchors,trackingReviewRanges} from './subject-tracking.js';

export function setupSubjectEditor({getClip,getMedia,prepare,run}) {
  const $=id=>document.getElementById(id),dialog=$('subject-dialog'),stage=$('subject-stage'),video=$('subject-video'),boxEl=$('subject-box');
  let clip=null,anchors=[],box=null,dirty=false,drag=null,review=[];
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,Math.round(n)));
  const time=()=>+ $('subject-time').value;
  const sourceTime=()=>clamp(clip.inMs+timeToSource(clip,time()),clip.inMs,clip.outMs-1);
  const fields=['x','y','width','height'];
  function showBox() {
    Object.assign(boxEl.style,{left:box.x/10+'%',top:box.y/10+'%',width:box.width/10+'%',height:box.height/10+'%'});
    for(const k of fields)$('subject-'+k).value=box[k];
  }
  function drawList() {
    const list=$('subject-anchors');list.replaceChildren();
    for(const [i,a] of anchors.entries()) {
      const row=document.createElement('div'),edit=document.createElement('button'),del=document.createElement('button');
      edit.type=del.type='button';edit.textContent=((sourceToTime(clip,a.sourceMs-clip.inMs))/1000).toFixed(2)+' s';
      del.textContent='×';del.title='Quitar referencia';
      edit.onclick=()=>{$('subject-time').value=clamp(sourceToTime(clip,a.sourceMs-clip.inMs),0,duration(clip)-1);box={x:a.x,y:a.y,width:a.width,height:a.height};dirty=false;showBox();seek();};
      del.onclick=()=>{anchors.splice(i,1);drawList();};row.append(edit,del);list.append(row);
    }
    $('subject-status').textContent=anchors.length+' de 16 referencias guardadas.';
  }
  function seek() {
    if(!clip)return;
    const ms=sourceTime();$('subject-clock').textContent=(time()/1000).toFixed(3)+' s del clip';
    if(Number.isFinite(video.duration))try{video.currentTime=ms/1000;}catch{}
  }
  function add() {
    const a={sourceMs:sourceTime(),...box};
    const next=anchors.filter(p=>Math.abs(p.sourceMs-a.sourceMs)>30);next.push(a);next.sort((a,b)=>a.sourceMs-b.sourceMs);
    if(!validTrackingAnchors(next,clip.inMs,clip.outMs)){$('subject-status').textContent='Revisa el rectángulo o el límite de 16 referencias.';return false;}
    anchors=next;dirty=false;drawList();return true;
  }
  function coord(e) {
    const r=stage.getBoundingClientRect();return {x:clamp((e.clientX-r.left)*1000/r.width,0,1000),y:clamp((e.clientY-r.top)*1000/r.height,0,1000)};
  }
  function updateMode() {
    const mode=$('subject-mode').value;
    $('subject-censor-fields').hidden=mode!=='censor';
    $('subject-run').textContent=({reframe:'Seguir y reencuadrar',track:'Guardar trayectoria',censor:'Preparar censura'})[mode];
  }
  $('subject-mode').onchange=updateMode;
  $('subject-open').onclick=()=>{
    clip=getClip();if(!clip)return;const m=getMedia(clip);if(!m)return;
    prepare();anchors=(clip.trackingAnchors||[]).filter(a=>a.sourceMs>=clip.inMs&&a.sourceMs<clip.outMs).map(a=>({...a}));
    const initial=anchors[0];box=initial?{x:initial.x,y:initial.y,width:initial.width,height:initial.height}:{x:350,y:300,width:300,height:400};
    const ratio=m.width/m.height;stage.style.aspectRatio=m.width+' / '+m.height;stage.style.width='min(100%, '+(48*ratio)+'vh)';
    $('subject-time').max=Math.max(1,duration(clip)-1);$('subject-time').value=initial?clamp(sourceToTime(clip,initial.sourceMs-clip.inMs),0,duration(clip)-1):0;
    $('subject-mode').value=clip.trackingMode||'reframe';
    updateMode();
    review=trackingReviewRanges(clip.trackingFrames,clip.inMs,clip.outMs);
    const reviewSelect=$('subject-review');reviewSelect.replaceChildren();
    $('subject-review-panel').hidden=!review.length;
    const prompt=document.createElement('option');prompt.value='';prompt.textContent='Elige un tramo';reviewSelect.append(prompt);
    for(const [i,r] of review.entries()) {
      const option=document.createElement('option');option.value=String(i);
      const seconds=ms=>(sourceToTime(clip,ms-clip.inMs)/1000).toFixed(2)+' s';
      option.textContent=seconds(r.startMs)+' – '+seconds(r.endMs);reviewSelect.append(option);
    }
    video.src='/api/media/'+encodeURIComponent(clip.stabilizedId||clip.mediaId);dirty=false;showBox();drawList();dialog.showModal();seek();
  };
  video.onloadedmetadata=seek;
  $('subject-review').onchange=()=>{
    const value=$('subject-review').value,r=value!==''?review[Number(value)]:null;
    if(!clip||!r)return;
    const f=r.frame,x=clamp(f.x,0,970),y=clamp(f.y,0,970);
    box={x,y,width:clamp(f.width,30,1000-x),height:clamp(f.height,30,1000-y)};
    $('subject-time').value=clamp(sourceToTime(clip,f.sourceMs-clip.inMs),0,duration(clip)-1);
    dirty=true;showBox();seek();
    $('subject-status').textContent='Ajusta el rectángulo y guarda una referencia en este punto.';
  };
  $('subject-time').oninput=()=>{
    const a=anchors.find(a=>Math.abs(a.sourceMs-sourceTime())<=30);
    if(a){box={x:a.x,y:a.y,width:a.width,height:a.height};showBox();}
    dirty=false;seek();
  };
  stage.onpointerdown=e=>{
    if(e.button!==0)return;const p=coord(e),corners=[[box.x,box.y],[box.x+box.width,box.y],[box.x,box.y+box.height],[box.x+box.width,box.y+box.height]];
    const corner=corners.findIndex(([x,y])=>Math.abs(p.x-x)<25&&Math.abs(p.y-y)<25);
    const inside=p.x>=box.x&&p.x<=box.x+box.width&&p.y>=box.y&&p.y<=box.y+box.height;
    drag={id:e.pointerId,p,original:{...box},corner,mode:corner>=0?'resize':inside?'move':'draw'};stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const p=coord(e),o=drag.original;
    if(drag.mode==='move')box={...o,x:clamp(o.x+p.x-drag.p.x,0,1000-o.width),y:clamp(o.y+p.y-drag.p.y,0,1000-o.height)};
    else {
      const fixed=drag.mode==='draw'?drag.p:{x:drag.corner%2?o.x:o.x+o.width,y:drag.corner>=2?o.y:o.y+o.height};
      const x=Math.min(fixed.x,p.x),y=Math.min(fixed.y,p.y),width=Math.abs(fixed.x-p.x),height=Math.abs(fixed.y-p.y);
      box={x:Math.min(970,x),y:Math.min(970,y),width:Math.max(30,width),height:Math.max(30,height)};
      box.width=Math.min(box.width,1000-box.x);box.height=Math.min(box.height,1000-box.y);
    }
    dirty=true;showBox();
  };
  stage.onpointerup=stage.onpointercancel=()=>{drag=null;};
  for(const k of fields)$('subject-'+k).onchange=()=>{
    const next=Object.fromEntries(fields.map(f=>[f,Number($('subject-'+f).value)]));
    if(validTrackingAnchors([{...next,sourceMs:clip.inMs}],clip.inMs,clip.outMs)){box=next;dirty=true;showBox();}else showBox();
  };
  $('subject-add').onclick=add;
  $('subject-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{video.pause();video.removeAttribute('src');video.load();clip=null;drag=null;review=[];});
  $('subject-run').onclick=async()=>{
    const mode=$('subject-mode').value;
    const censor=mode==='censor'?{mode:$('subject-censor-mode').value,shape:$('subject-censor-shape').value,
      strength:+$('subject-censor-strength').value,padding:+$('subject-censor-padding').value}:null;
    if(censor&&(!Number.isInteger(censor.padding)||censor.padding<0||censor.padding>100)){
      $('subject-status').textContent='El margen debe estar entre 0 y 100.';return;
    }
    if((dirty||!anchors.length)&&!add())return;
    if(await run(anchors,mode,censor))dialog.close();
  };
}
