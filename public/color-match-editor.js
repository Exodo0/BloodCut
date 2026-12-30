import {colorMatchCurves} from './color-match.js';
import {colorCurveCss} from './color-curves.js';
import {sourceToTime,timeToSource} from './retiming.js';

export function setupColorMatch({getProject,getClip,getPosition,seekTo,api,commit,preview,prepare}) {
  const $=id=>document.getElementById('match-'+id),dialog=$('dialog');
  let clip=null,plan=null,serial=0,busy=false,imageSerial=0;
  const media=id=>getProject()?.media.find(m=>m.id===id);
  function showImages() {
    const reference=media($('reference').value),source=media(clip?.mediaId);
    const generation=++imageSerial;
    const frame=(m,ms)=>m?'/api/film-frame/'+encodeURIComponent(m.id)+'?at='+(m.hasImage?0:Math.max(0,Math.min(m.durationMs-1,Math.round(ms)))):null;
    const load=(id,url,alt)=>{
      const slot=$(id);
      slot.textContent=url?'Cargando…':'Sin fotograma';
      if(!url)return;
      const img=new Image();img.alt=alt;
      img.onload=()=>{if(generation===imageSerial)slot.replaceChildren(img);};
      img.onerror=()=>{if(generation===imageSerial)slot.textContent='No se pudo cargar';};
      img.src=url;
    };
    const src=frame(source,Math.round(+$('source-time').value*1000));
    load('before',src,'Origen sin corregir');load('after',src,'Origen con corrección');
    load('reference-image',frame(reference,Math.round(+$('reference-time').value*1000)),'Fotograma de referencia');
  }
  function updatePreview() {
    const match=plan?{...plan.colorMatch,strength:+$('strength').value}:null;
    $('strength-value').textContent=$('strength').value+' %';
    $('after').style.filter=match?colorCurveCss(colorMatchCurves(match))||'none':'none';
    preview(clip?.id,match);
    $('apply').disabled=!plan||busy;
  }
  function invalidate() {
    serial++;plan=null;busy=false;$('analyze').disabled=!$('reference').value;
    $('status').textContent='Analiza los fotogramas para calcular la corrección.';
    showImages();updatePreview();
  }
  function referenceChanged() {
    const m=media($('reference').value);
    $('reference-time').disabled=!m||m.hasImage;
    $('reference-time').max=String(Math.max(0,(m?.durationMs??1)-1)/1000);
    $('reference-time').value='0';invalidate();
  }
  function close() {serial++;imageSerial++;plan=null;clip=null;preview(null,null);dialog.close();}
  $('open').onclick=()=>{
    clip=getClip();if(!clip)return;
    const source=media(clip.mediaId);if(!source||source.hasAlpha)return;
    prepare();const p=getPosition(),relative=Math.max(0,p-clip.startMs);
    const ms=p>=clip.startMs&&p<clip.startMs+(sourceToTime(clip,clip.outMs-clip.inMs))?
      Math.min(clip.outMs-1,Math.round(clip.inMs+timeToSource(clip,relative))):clip.inMs;
    $('source-time').min=String(clip.inMs/1000);$('source-time').max=String((clip.outMs-1)/1000);
    $('source-time').value=String(ms/1000);
    $('reference').replaceChildren();
    for(const m of getProject().media.filter(m=>m.hasVideo&&!m.hasAlpha&&!m.offline)) {
      const o=document.createElement('option');o.value=m.id;o.textContent=m.name;$('reference').append(o);
    }
    const other=[...$('reference').options].find(o=>o.value!==clip.mediaId);
    if(other)$('reference').value=other.value;
    $('strength').value=String(clip.colorMatch?.strength??100);
    $('clear').hidden=!clip.colorMatch;$('clear').disabled=false;
    referenceChanged();dialog.showModal();
  };
  $('reference').onchange=referenceChanged;
  $('reference-time').onchange=$('source-time').onchange=invalidate;
  $('strength').oninput=updatePreview;
  $('analyze').onclick=async()=>{
    if(!clip||busy)return;
    const id=++serial;busy=true;plan=null;updatePreview();$('analyze').disabled=true;
    $('status').textContent='Analizando fotogramas…';
    try {
      const sourceMs=Math.round(+$('source-time').value*1000),referenceMs=Math.round(+$('reference-time').value*1000);
      const result=await api('/api/color-match/analyze',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({clipId:clip.id,sourceMs,referenceMs,referenceMediaId:$('reference').value})});
      if(id!==serial||!clip)return;
      plan=result;seekTo(clip.startMs+Math.round(sourceToTime(clip,sourceMs-clip.inMs)));
      $('status').textContent='Corrección calculada. Ajusta la intensidad y revisa la vista previa.';
    } catch(e){if(id===serial)$('status').textContent=e.message;}
    finally {if(id===serial){busy=false;$('analyze').disabled=false;updatePreview();}}
  };
  $('apply').onclick=async()=>{
    if(!plan||!clip)return;
    const match={...plan.colorMatch,strength:+$('strength').value};
    if(await commit('setClipSettings',{clipId:clip.id,expectedRevision:plan.revision,settings:{colorMatch:match}}))close();
    else invalidate();
  };
  $('clear').onclick=async()=>{if(clip&&await commit('setClipSettings',{clipId:clip.id,settings:{colorMatch:null}}))close();};
  $('cancel').onclick=close;
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
}
