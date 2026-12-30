import {defaultCanvasGuides,canvasGuideLines} from './canvas-guides.js';
export function setupCanvasGuides({getProject,save}) {
  const $=id=>document.getElementById('guides-'+id),overlay=$('overlay'),snapLayer=$('snap-lines'),base=$('lines');
  function draw(node,lines) {
    node.replaceChildren();
    for(const line of lines) {
      const el=document.createElement('div');el.className='guide-line '+line.axis+' '+line.kind;
      el.style[line.axis==='x'?'left':'top']=(line.at*100)+'%';node.append(el);
    }
  }
  function update() {
    const p=getProject();if(!p)return;
    const g=p.canvasGuides||defaultCanvasGuides();
    $('visible').checked=g.visible;$('snap').checked=g.snap;$('layout').value=g.layout;$('safe').value=g.safe;
    overlay.hidden=!g.visible&&!snapLayer.childElementCount;
    const lines=canvasGuideLines(g);
    draw(base,g.visible?['x','y'].flatMap(axis=>lines[axis].map(l=>({...l,axis}))):[]);
  }
  function showSnap(lines=[]) {
    draw(snapLayer,lines);overlay.hidden=!getProject()?.canvasGuides?.visible&&!lines.length;
  }
  for(const key of ['visible','snap','layout','safe'])$(key).onchange=async()=>{
    const current=getProject()?.canvasGuides||defaultCanvasGuides();
    if(!await save({...current,[key]:['visible','snap'].includes(key)?$(key).checked:$(key).value}))update();
  };
  return {update,showSnap};
}
