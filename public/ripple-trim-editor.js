import {rippleTrimBounds,planRippleTrim} from './ripple-trim.js';
import {duration} from './editing.js';

export function setupRippleTrimEditor({getProject,getSelected,save}) {
  const f=k=>document.getElementById('rtrim-'+k),dialog=f('dialog');
  let id=null,revision=null,bounds=null;
  function choose(){
    try{
      bounds=rippleTrimBounds(getProject(),id,f('side').value);
      for(const el of [f('offset'),f('slider')]){el.min=bounds.min;el.max=bounds.max;el.value=0;}
      render();
    }catch(e){f('details').textContent=e.message;f('save').disabled=true;}
  }
  function render(){
    if(!bounds)return;
    try{
      const offset=Number(f('offset').value);
      if(f('offset').value===''||!f('offset').checkValidity())throw Error('Introduce un desplazamiento válido');
      const plan=planRippleTrim(getProject(),id,f('side').value,offset,f('scope').value);
      const c=getProject().clips.find(c=>c.id===id);
      f('details').textContent='Duración '+((duration(c)+plan.delta)/1000).toFixed(3)+' s · '+
        plan.moved.size+' clips posteriores desplazados';
      f('save').disabled=!offset;
    }catch(e){f('details').textContent=e.message;f('save').disabled=true;}
  }
  f('open').onclick=()=>{
    id=getSelected();const p=getProject();if(!p?.clips.some(c=>c.id===id))return;
    revision=p.revision;f('fps').value=p.frameRate??30;f('side').value='tail';f('scope').value='track';choose();dialog.showModal();
  };
  f('side').onchange=choose;f('scope').onchange=render;
  f('slider').oninput=()=>{f('offset').value=f('slider').value;render();};
  f('offset').oninput=()=>{f('slider').value=f('offset').value;render();};
  function nudge(dir){
    const fps=Number(f('fps').value);if(!bounds||!f('fps').checkValidity()||!fps)return;
    const frame=Math.round(Number(f('offset').value)*fps/1000)+dir;
    const value=Math.max(bounds.min,Math.min(bounds.max,Math.round(frame*1000/fps)));
    f('offset').value=f('slider').value=value;render();
  }
  f('prev').onclick=()=>nudge(-1);f('next').onclick=()=>nudge(1);
  f('close').onclick=()=>dialog.close();
  f('form').onsubmit=async e=>{
    e.preventDefault();if(f('save').disabled)return;
    if(getProject().revision!==revision){f('details').textContent='El proyecto cambió. Cierra y vuelve a abrir el recorte.';return;}
    f('save').disabled=true;
    if(await save({clipId:id,side:f('side').value,scope:f('scope').value,offsetMs:Number(f('offset').value),expectedRevision:revision}))dialog.close();
    else render();
  };
  return ()=>{
    const p=getProject(),c=p?.clips.find(c=>c.id===getSelected());
    if(!c){f('open').disabled=true;return;}
    try{rippleTrimBounds(p,c.id,'tail');f('open').disabled=false;}catch{f('open').disabled=true;}
  };
}
