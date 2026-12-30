export const channels=['master','r','g','b'];
export const identityCurve=()=>[{x:0,y:0},{x:255,y:255}];
export const defaultCurves=()=>Object.fromEntries(channels.map(c=>[c,identityCurve()]));
export function validColorCurves(curves) {
  return curves==null||(typeof curves==='object'&&channels.every(c=>{
    const p=curves[c];return Array.isArray(p)&&p.length>=2&&p.length<=8&&p[0]?.x===0&&p.at(-1)?.x===255&&
      p.every((v,i)=>v&&Number.isInteger(v.x)&&Number.isInteger(v.y)&&v.y>=0&&v.y<=255&&(!i||v.x>p[i-1].x)&&v.x<=255);
  }));
}
// Monotone cubic interpolation keeps the curve within neighboring values.
export function curveSegments(points) {
  const d=points.slice(1).map((p,i)=>(p.y-points[i].y)/(p.x-points[i].x));
  const m=points.map((_,i)=>i===0?d[0]:i===points.length-1?d.at(-1):d[i-1]*d[i]<=0?0:2/(1/d[i-1]+1/d[i]));
  return points.slice(0,-1).map((p,i)=>{
    const q=points[i+1],h=q.x-p.x,a=2*p.y-2*q.y+h*(m[i]+m[i+1]),b=-3*p.y+3*q.y-h*(2*m[i]+m[i+1]);
    return {x:p.x,end:q.x,a,b,c:h*m[i],d:p.y};
  });
}
export function curveValue(segments,x) {
  const s=segments.find(v=>x<=v.end)||segments.at(-1),t=(x-s.x)/(s.end-s.x);
  return Math.max(0,Math.min(255,Math.round(((s.a*t+s.b)*t+s.c)*t+s.d)));
}
export function curveLuts(curves) {
  const seg=Object.fromEntries(channels.map(c=>[c,curveSegments(curves[c])]));
  return Object.fromEntries(['r','g','b'].map(c=>[c,Array.from({length:256},(_,i)=>curveValue(seg[c],curveValue(seg.master,i)))]));
}
function expression(points) {
  const segments=curveSegments(points);
  let result=String(points.at(-1).y);
  const n=v=>Number(v.toFixed(8)).toString();
  for(const s of [...segments].reverse()) {
    const t='((val-'+s.x+')/'+(s.end-s.x)+')';
    const polynomial='(('+n(s.a)+'*'+t+'+'+n(s.b)+')*'+t+'+'+n(s.c)+')*'+t+'+'+n(s.d);
    result='if(lte(val,'+s.end+'),'+polynomial+','+result+')';
  }
  return 'clip(floor(('+result+')+0.5),0,255)';
}
export function colorCurveFilter(curves) {
  if(!curves)return '';
  const lut=keys=>'lutrgb='+keys.map(([c,p])=>c+"='"+expression(p)+"'").join(':');
  return 'format=rgba,'+lut(['r','g','b'].map(c=>[c,curves.master]))+','+lut(['r','g','b'].map(c=>[c,curves[c]]));
}
const svgNS='http://www.w3.org/2000/svg',filters=new Map();let sequence=0;
const staticLuts=new WeakMap();
export function colorCurveCss(curves) {
  if(!curves)return '';
  const signature=JSON.stringify(curves),old=staticLuts.get(curves);
  if(old?.signature===signature)return colorLutCss(old.luts);
  const luts=curveLuts(curves);staticLuts.set(curves,{signature,luts});return colorLutCss(luts);
}
export function colorLutCss(luts) {
  const key=JSON.stringify(luts);
  if(!filters.has(key)) {
    let svg=document.getElementById('color-curve-filters');
    if(!svg){svg=document.createElementNS(svgNS,'svg');svg.id='color-curve-filters';svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.position='absolute';document.body.append(svg);}
    const f=document.createElementNS(svgNS,'filter'),id='color-curve-'+sequence++;
    f.id=id;f.setAttribute('color-interpolation-filters','sRGB');
    const transfer=document.createElementNS(svgNS,'feComponentTransfer');
    for(const c of ['r','g','b']){const fn=document.createElementNS(svgNS,'feFunc'+c.toUpperCase());fn.setAttribute('type','table');fn.setAttribute('tableValues',luts[c].map(v=>(v/255).toFixed(5)).join(' '));transfer.append(fn);}
    f.append(transfer);svg.append(f);
    if(filters.size>=64){const old=filters.keys().next().value;filters.get(old).node.remove();filters.delete(old);}
    filters.set(key,{id,node:f});
  }
  return 'url(#'+filters.get(key).id+')';
}
