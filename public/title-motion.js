export function titleMotion(t,ms) {
  const mode=t.animation||'none';
  if(mode==='none')return {opacity:1,x:0,y:0};
  const range=t.motionRange||t,d=Math.min(t.animationMs??500,(range.endMs-range.startMs)/2);
  const p=Math.max(0,Math.min(1,(ms-range.startMs)/d,(range.endMs-ms)/d));
  return {opacity:p,x:mode==='slide'?-(1-p)*.2:0,y:mode==='rise'?(1-p)*.1:0};
}
export function titleMotionExpr(t) {
  if(!t.animation||t.animation==='none')return {x:'w*'+t.x+'-tw/2',y:'h*'+t.y+'-th/2',alpha:''};
  const range=t.motionRange||t,d=Math.min(t.animationMs??500,(range.endMs-range.startMs)/2)/1000;
  const p='clip(min((t-('+range.startMs/1000+'))/'+d+',('+range.endMs/1000+'-t)/'+d+'),0,1)';
  return {x:'w*'+t.x+'-tw/2'+(t.animation==='slide'?'-w*0.2*(1-'+p+')':''),
    y:'h*'+t.y+'-th/2'+(t.animation==='rise'?'+h*0.1*(1-'+p+')':''),alpha:p};
}
