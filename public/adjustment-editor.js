import {adjustmentDefaults} from './adjustments.js';
import {videoEffects,defaultVideoEffect,videoEffectValue,validVideoEffect} from './video-effects.js';
import {easings} from './interpolation.js';
export function setupAdjustmentEditor({getProject,getPosition,seekTo,preview,command,openCurves}) {
  const $=id=>document.getElementById(id),dialog=$('adjustment-dialog');
  let draft=null,editing=null;
  const fields=['name','trackId','enabled','look','brightness','contrast','saturation','blur','startMs','endMs'];
  const input=k=>$('adjustment-'+k);
  const fx=k=>$('adjustment-fx-'+k);
  for(const [id,label] of Object.entries(videoEffects))fx('type').append(new Option(label,id));
  function publish() {preview(draft?{...draft}:null);}
  function scrubPosition() {
    if(!draft?.videoEffect)return;
    const len=Math.max(0,draft.endMs-draft.startMs),t=Math.max(0,Math.min(len,Math.round(getPosition()-draft.startMs)));
    fx('scrub').max=String(len);fx('scrub').value=String(t);fx('time').textContent=(t/1000).toFixed(3)+' s';
  }
  function effectControls() {
    const effect=draft?.videoEffect;
    fx('type').value=effect?.type||'';fx('controls').hidden=!effect;
    for(const k of ['look','brightness','contrast','saturation','blur'])input(k).disabled=!!effect;
    $('adjustment-curves').disabled=!!effect;
    if(!effect)return;
    fx('intensity').value=effect.intensity;fx('intensity').disabled=!!effect.keys.length;
    fx('frequency').value=effect.frequency;fx('frequency-row').hidden=!['flash','huePulse','blurPulse'].includes(effect.type);
    scrubPosition();
    fx('keys').replaceChildren();
    effect.keys.forEach((key,i)=>{
      const row=document.createElement('div');row.className='video-fx-key';
      const field=(label,type,value,min,max,step,change)=>{
        const l=document.createElement('label');l.textContent=label;
        const el=document.createElement(type==='select'?'select':'input');
        if(type==='select')for(const e of easings)el.append(new Option(e,e));
        else {el.type=type;el.min=min;el.max=max;el.step=step;}
        el.value=value;el.onchange=()=>{if(change(el.value)){effectControls();publish();}else {el.value=value;}};
        l.append(el);row.append(l);
      };
      field('Tiempo (s)','number',key.timeMs/1000,0,(draft.endMs-draft.startMs)/1000,.001,v=>{
        const t=Math.round(Number(v)*1000);if(!Number.isSafeInteger(t)||t<0||t>draft.endMs-draft.startMs||effect.keys.some(k=>k!==key&&k.timeMs===t))return false;
        key.timeMs=t;effect.keys.sort((a,b)=>a.timeMs-b.timeMs);return true;});
      field('Intensidad','number',key.value,0,100,1,v=>{const n=Number(v);if(!Number.isInteger(n)||n<0||n>100)return false;key.value=n;return true;});
      field('Curva','select',key.easing||'linear',null,null,null,v=>{key.easing=v;delete key.easeFrom;delete key.easeTo;return true;});
      const remove=document.createElement('button');remove.type='button';remove.textContent='Quitar';
      remove.onclick=()=>{effect.keys.splice(i,1);effectControls();publish();};row.append(remove);fx('keys').append(row);
    });
    fx('add').disabled=effect.keys.length>=32;
  }
  function read() {
    if(!draft)return;
    for(const k of fields) {
      const el=input(k);
      draft[k]=k==='enabled'?el.checked:['brightness','contrast','saturation','blur'].includes(k)?Number(el.value):
        ['startMs','endMs'].includes(k)?Math.round(Number(el.value)*1000):el.value;
    }
    if(!draft.trackId)delete draft.trackId;
    scrubPosition();
    publish();
  }
  function open(layer=null,withEffect=false) {
    editing=layer?.id||null;
    const start=Math.round(getPosition());
    draft=layer?structuredClone(layer):{...adjustmentDefaults(),id:crypto.randomUUID(),startMs:start,endMs:start+3000};
    if(withEffect){draft.videoEffect=defaultVideoEffect();draft.name=videoEffects.rgbSplit;}
    const tracks=input('trackId');tracks.replaceChildren();
    if(!editing){const option=document.createElement('option');option.value='';option.textContent='Nueva pista superior';tracks.append(option);}
    for(const t of getProject().tracks.filter(t=>t.kind==='video'&&!t.locked&&!t.magnetic)) {
      const option=document.createElement('option');option.value=t.id;option.textContent=t.name;tracks.append(option);
    }
    for(const k of fields) {
      const el=input(k),v=draft[k];
      if(k==='enabled')el.checked=!!v;
      else el.value=['startMs','endMs'].includes(k)?(v/1000).toFixed(3):v??'';
    }
    $('adjustment-delete').hidden=!editing;$('adjustment-status').textContent='';
    effectControls();dialog.showModal();publish();
  }
  $('add-adjustment').onclick=()=>open();
  $('add-video-effect').onclick=()=>open(null,true);
  fx('type').onchange=()=>{
    if(!draft)return;
    if(fx('type').value){const previous=draft.videoEffect?.type;
      if(!previous||draft.name===videoEffects[previous]){draft.name=videoEffects[fx('type').value];input('name').value=draft.name;}
      draft.videoEffect=defaultVideoEffect(fx('type').value);
      Object.assign(draft,{look:'normal',brightness:0,contrast:100,saturation:100,blur:0,colorCurves:null,censor:null});
      for(const k of ['look','brightness','contrast','saturation','blur'])input(k).value=draft[k];
    }else draft.videoEffect=null;
    effectControls();publish();
  };
  fx('intensity').oninput=()=>{if(draft?.videoEffect){draft.videoEffect.intensity=Number(fx('intensity').value);publish();}};
  fx('frequency').oninput=()=>{const n=Number(fx('frequency').value);if(draft?.videoEffect&&n>=.25&&n<=12){draft.videoEffect.frequency=n;publish();}};
  fx('scrub').oninput=()=>{if(draft?.videoEffect){seekTo(draft.startMs+Number(fx('scrub').value));scrubPosition();publish();}};
  fx('add').onclick=()=>{
    if(!draft?.videoEffect)return;
    const f=draft.videoEffect,t=Math.max(0,Math.min(draft.endMs-draft.startMs,Math.round(getPosition()-draft.startMs)));
    if(f.keys.length>=32||f.keys.some(k=>k.timeMs===t))return;
    const value=Math.round(videoEffectValue({...f,type:'rgbSplit'},t)*100);
    f.keys.push({timeMs:t,value,easing:'linear'});f.keys.sort((a,b)=>a.timeMs-b.timeMs);effectControls();publish();
  };
  for(const k of fields)input(k).addEventListener('input',read);
  $('adjustment-curves').onclick=()=>openCurves(draft,async curves=>{draft.colorCurves=curves;publish();return true;});
  $('adjustment-form').onsubmit=async e=>{
    e.preventDefault();read();
    if(!validVideoEffect(draft.videoEffect,draft.endMs-draft.startMs)){$('adjustment-status').textContent='Revisa las claves y la duración del efecto.';return;}
    const {id,...settings}=draft;
    const ok=await command(editing?'updateAdjustment':'addAdjustment',{id,settings});
    if(ok)dialog.close();else $('adjustment-status').textContent='No se pudo guardar. Revisa los tiempos y la pista.';
  };
  $('adjustment-delete').onclick=async()=>{if(await command('deleteAdjustment',{id:editing}))dialog.close();};
  $('adjustment-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{draft=null;editing=null;publish();});
  return open;
}
