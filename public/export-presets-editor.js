import {exportPresets,validExportPreset} from './export-settings.js';

export function setupExportPresets({getEncoders,update}) {
  const $=id=>document.getElementById(id),field=k=>$('export-'+k);
  const select=field('preset'),name=field('preset-name'),row=field('preset-name-row'),status=field('preset-status');
  const storage='bloodcut-export-presets';
  let custom=[];
  try {const saved=JSON.parse(localStorage.getItem(storage)||'[]');if(Array.isArray(saved))custom=saved.filter(p=>validExportPreset(p)&&p.id.startsWith('custom-')).slice(0,30);}catch{}
  function persist(){try{localStorage.setItem(storage,JSON.stringify(custom));return true;}catch{return false;}}
  function refresh() {
    const current=select.value,encoders=getEncoders();select.replaceChildren();
    const empty=document.createElement('option');empty.value='';empty.textContent='Personalizado';select.append(empty);
    for(const p of [...exportPresets,...custom]) {
      const option=document.createElement('option');option.value=p.id;option.textContent=p.name;
      option.disabled=!!encoders&&!encoders[p.codec]&&(!p.encoderMode||p.encoderMode==='software');select.append(option);
    }
    select.value=[...exportPresets,...custom].some(p=>p.id===current&&(!encoders||encoders[p.codec]||p.encoderMode&&p.encoderMode!=='software'))?current:'';
    field('preset-delete').hidden=!custom.some(p=>p.id===select.value);
    field('preset-save').disabled=!['mp4','mov','webm'].includes(field('format').value);
  }
  function apply(p) {
    for(const k of ['format','resolution','fps','codec','quality'])field(k).value=p[k];
    field('alpha').checked=p.alpha||false;
    field('encoder-mode').value=p.encoderMode||'software';
    field('video-rate').value=p.videoKbps;field('audio-rate').value=p.audioKbps;
    field('video-rate').setCustomValidity('');update();
  }
  select.onchange=()=>{
    row.hidden=true;field('preset-save').textContent='Guardar preajuste';status.textContent='';
    const p=[...exportPresets,...custom].find(p=>p.id===select.value);
    if(p)apply(p);refresh();
  };
  for(const k of ['format','resolution','fps','codec','encoder-mode','quality','video-rate','audio-rate','alpha'])field(k).addEventListener('input',()=>{
    select.value='';field('preset-delete').hidden=true;status.textContent='';
  });
  field('preset-save').onclick=()=>{
    if(row.hidden){row.hidden=false;name.value='';name.focus();field('preset-save').textContent='Confirmar nombre';return;}
    const p={id:'custom-'+crypto.randomUUID(),name:name.value.trim(),format:field('format').value,
      resolution:field('resolution').value,fps:+field('fps').value,codec:field('codec').value,
      alpha:field('alpha').checked,encoderMode:field('alpha').checked?'software':field('encoder-mode').value,
      quality:field('quality').value,videoKbps:field('alpha').checked?0:+field('video-rate').value,audioKbps:+field('audio-rate').value};
    if(p.alpha)p.codec='h264';
    if(!validExportPreset(p)||custom.length>=30){status.textContent='Revisa el nombre y los ajustes. Se admiten hasta 30 preajustes.';return;}
    custom.push(p);
    if(!persist()){custom.pop();status.textContent='No se pudo guardar en este equipo.';return;}
    select.value='';refresh();select.value=p.id;refresh();row.hidden=true;
    field('preset-save').textContent='Guardar preajuste';status.textContent='Preajuste guardado.';
  };
  field('preset-delete').onclick=()=>{
    const old=custom;custom=custom.filter(p=>p.id!==select.value);
    if(!persist()){custom=old;status.textContent='No se pudo eliminar el preajuste.';return;}
    select.value='';refresh();status.textContent='Preajuste eliminado.';
  };
  refresh();return {refresh};
}
