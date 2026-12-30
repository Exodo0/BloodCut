import {rollCandidates,planRoll} from './roll-edit.js';
import {duration} from './editing.js';

export function setupRollEditor({getProject,getSelected,save}) {
  const f=k=>document.getElementById('roll-'+k),dialog=f('dialog');
  let pairs=[],pair=null,revision=null;
  const label=c=>c.label||getProject().media.find(m=>m.id===c.mediaId)?.name||c.id;
  function choose(){
    pair=pairs[Number(f('pair').value)]||null;if(!pair)return;
    for(const field of [f('offset'),f('slider')]){field.min=pair.min;field.max=pair.max;field.value=0;}
    render();
  }
  function render(){
    if(!pair)return;
    const offset=Number(f('offset').value);
    try{
      if(f('offset').value===''||!f('offset').checkValidity())throw Error('Introduce un desplazamiento válido');
      planRoll(getProject(),pair.leftId,pair.rightId,offset);
      const left=getProject().clips.find(c=>c.id===pair.leftId),right=getProject().clips.find(c=>c.id===pair.rightId);
      const sec=n=>(n/1000).toFixed(3)+' s';
      f('details').textContent='Izquierda '+sec(duration(left)+offset)+' · Derecha '+sec(duration(right)-offset)+
        ' · Corte '+sec(pair.boundary+offset)+(pair.left.length+pair.right.length>2?' · Incluye clips vinculados':'');
      f('save').disabled=offset===0;
    }catch(e){f('details').textContent=e.message;f('save').disabled=true;}
  }
  f('open').onclick=()=>{
    const p=getProject();if(!p)return;
    pairs=rollCandidates(p,getSelected());if(!pairs.length)return;
    revision=p.revision;f('fps').value=p.frameRate??30;f('pair').replaceChildren();
    pairs.forEach((v,i)=>{
      const option=document.createElement('option');option.value=i;
      option.textContent=label(v.left.find(c=>c.id===v.leftId))+' → '+label(v.right.find(c=>c.id===v.rightId));f('pair').append(option);
    });
    choose();dialog.showModal();
  };
  f('pair').onchange=choose;
  f('slider').oninput=()=>{f('offset').value=f('slider').value;render();};
  f('offset').oninput=()=>{f('slider').value=f('offset').value;render();};
  function nudge(direction){
    const fps=Number(f('fps').value);if(!f('fps').checkValidity()||!fps)return;
    const frame=Math.round(Number(f('offset').value)*fps/1000)+direction;
    const n=Math.max(Number(pair.min),Math.min(Number(pair.max),Math.round(frame*1000/fps)));
    f('offset').value=f('slider').value=n;render();
  }
  f('prev').onclick=()=>nudge(-1);f('next').onclick=()=>nudge(1);
  f('close').onclick=()=>dialog.close();
  f('form').onsubmit=async e=>{
    e.preventDefault();if(!pair||f('save').disabled)return;
    if(getProject().revision!==revision){f('details').textContent='El proyecto cambió. Cierra y vuelve a abrir el corte.';return;}
    f('save').disabled=true;
    if(await save({leftClipId:pair.leftId,rightClipId:pair.rightId,offsetMs:Number(f('offset').value),expectedRevision:revision}))dialog.close();
    else render();
  };
  return ()=>{f('open').disabled=!getProject()||!rollCandidates(getProject(),getSelected()).length;};
}
