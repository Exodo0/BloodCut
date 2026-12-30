import {slideCandidates,planSlide} from './slide-edit.js';
import {duration} from './editing.js';

export function setupSlideEditor({getProject,getSelected,save}) {
  const f=k=>document.getElementById('slide-'+k),dialog=f('dialog');
  let choices=[],choice=null,revision=null;
  const label=c=>c.label||getProject().media.find(m=>m.id===c.mediaId)?.name||c.id;
  function choose(){
    choice=choices[Number(f('pair').value)]||null;if(!choice)return;
    for(const field of [f('offset'),f('slider')]){field.min=choice.min;field.max=choice.max;field.value=0;}
    render();
  }
  function render(){
    if(!choice)return;
    const offset=Number(f('offset').value);
    try{
      if(f('offset').value===''||!f('offset').checkValidity())throw Error('Introduce un desplazamiento válido');
      planSlide(getProject(),choice.leftId,choice.middleId,choice.rightId,offset);
      const middle=getProject().clips.find(c=>c.id===choice.middleId);
      const sec=n=>(n/1000).toFixed(3)+' s';
      f('details').textContent='Inicio central '+sec(middle.startMs+offset)+' · Duración '+sec(duration(middle))+
        (choice.middle.length>1?' · Incluye clips vinculados':'');
      f('save').disabled=offset===0;
    }catch(e){f('details').textContent=e.message;f('save').disabled=true;}
  }
  f('open').onclick=()=>{
    const p=getProject();if(!p)return;
    choices=slideCandidates(p,getSelected());if(!choices.length)return;
    revision=p.revision;f('fps').value=p.frameRate??30;f('pair').replaceChildren();
    choices.forEach((v,i)=>{
      const option=document.createElement('option');option.value=i;
      option.textContent=[v.left.find(c=>c.id===v.leftId),v.middle.find(c=>c.id===v.middleId),
        v.right.find(c=>c.id===v.rightId)].map(label).join(' → ');f('pair').append(option);
    });
    choose();dialog.showModal();
  };
  f('pair').onchange=choose;
  f('slider').oninput=()=>{f('offset').value=f('slider').value;render();};
  f('offset').oninput=()=>{f('slider').value=f('offset').value;render();};
  function nudge(direction){
    const fps=Number(f('fps').value);if(!choice||!f('fps').checkValidity()||!fps)return;
    const frame=Math.round(Number(f('offset').value)*fps/1000)+direction;
    const n=Math.max(choice.min,Math.min(choice.max,Math.round(frame*1000/fps)));
    f('offset').value=f('slider').value=n;render();
  }
  f('prev').onclick=()=>nudge(-1);f('next').onclick=()=>nudge(1);
  f('close').onclick=()=>dialog.close();
  f('form').onsubmit=async e=>{
    e.preventDefault();if(!choice||f('save').disabled)return;
    if(getProject().revision!==revision){f('details').textContent='El proyecto cambió. Cierra y vuelve a abrir el editor.';return;}
    f('save').disabled=true;
    if(await save({leftClipId:choice.leftId,clipId:choice.middleId,rightClipId:choice.rightId,
      offsetMs:Number(f('offset').value),expectedRevision:revision}))dialog.close();
    else render();
  };
  return ()=>{f('open').disabled=!getProject()||!slideCandidates(getProject(),getSelected()).length;};
}
