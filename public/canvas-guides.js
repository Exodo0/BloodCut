export const defaultCanvasGuides=()=>({visible:false,layout:'thirds',safe:'none',snap:false});
export function validCanvasGuides(g) {
  return g==null||(typeof g==='object'&&!Array.isArray(g)&&Object.keys(g).length===4&&
    typeof g.visible==='boolean'&&typeof g.snap==='boolean'&&['thirds','center','grid'].includes(g.layout)&&
    ['none','action','title','both'].includes(g.safe));
}
export function canvasGuideLines(g=defaultCanvasGuides()) {
  const layout=g.layout==='thirds'?[1/3,2/3]:g.layout==='grid'?[.25,.5,.75]:[.5];
  const safe=g.safe==='both'?[.05,.1]:g.safe==='action'?[.05]:g.safe==='title'?[.1]:[];
  const lines=[...layout.map(at=>({at,kind:'layout'})),...safe.flatMap(at=>[at,1-at].map(at=>({at,kind:'safe'})))];
  return {x:lines,y:lines};
}
export function snapVisualMove(bounds,delta,frame,g,threshold=6) {
  if(!g?.snap||!bounds||frame.width<=0||frame.height<=0)return {...delta,lines:[]};
  const guides=canvasGuideLines(g),a=(bounds.angle||0)*Math.PI/180;
  const halfX=(Math.abs(Math.cos(a))*bounds.width+Math.abs(Math.sin(a))*bounds.height)/2;
  const halfY=(Math.abs(Math.sin(a))*bounds.width+Math.abs(Math.cos(a))*bounds.height)/2;
  const lines=[],result={...delta};
  for(const [axis,size,center,half] of [['x',frame.width,bounds.cx,halfX],['y',frame.height,bounds.cy,halfY]]) {
    const targets=[{at:0,kind:'edge'},{at:1,kind:'edge'},{at:.5,kind:'center'},...guides[axis]];
    let best=null;
    for(const anchor of [center,center-half,center+half])for(const line of targets) {
      const offset=line.at*size-(anchor+delta[axis]);
      if(Math.abs(offset)<=threshold&&(!best||Math.abs(offset)<Math.abs(best.offset)))best={offset,line};
    }
    if(best){result[axis]+=best.offset;lines.push({axis,at:best.line.at,kind:best.line.kind});}
  }
  return {...result,lines};
}
