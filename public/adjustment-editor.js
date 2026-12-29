import {adjustmentDefaults} from './adjustments.js';
export function setupAdjustmentEditor({getProject,getPosition,preview,command,openCurves}) {
  const $=id=>document.getElementById(id),dialog=$('adjustment-dialog');
  let draft=null,editing=null;
  const fields=['name','trackId','enabled','look','brightness','contrast','saturation','blur','startMs','endMs'];
  const input=k=>$('adjustment-'+k);
  function publish() {preview(draft?{...draft}:null);}
  function read() {
    if(!draft)return;
    for(const k of fields) {
      const el=input(k);
      draft[k]=k==='enabled'?el.checked:['brightness','contrast','saturation','blur'].includes(k)?Number(el.value):
        ['startMs','endMs'].includes(k)?Math.round(Number(el.value)*1000):el.value;
    }
    if(!draft.trackId)delete draft.trackId;
    publish();
  }
  function open(layer=null) {
    editing=layer?.id||null;
    const start=Math.round(getPosition());
    draft=layer?structuredClone(layer):{...adjustmentDefaults(),id:crypto.randomUUID(),startMs:start,endMs:start+3000};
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
    dialog.showModal();publish();
  }
  $('add-adjustment').onclick=()=>open();
  for(const k of fields)input(k).addEventListener('input',read);
  $('adjustment-curves').onclick=()=>openCurves(draft,async curves=>{draft.colorCurves=curves;publish();return true;});
  $('adjustment-form').onsubmit=async e=>{
    e.preventDefault();read();
    const {id,...settings}=draft;
    const ok=await command(editing?'updateAdjustment':'addAdjustment',{id,settings});
    if(ok)dialog.close();else $('adjustment-status').textContent='No se pudo guardar. Revisa los tiempos y la pista.';
  };
  $('adjustment-delete').onclick=async()=>{if(await command('deleteAdjustment',{id:editing}))dialog.close();};
  $('adjustment-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{draft=null;editing=null;publish();});
  return open;
}
