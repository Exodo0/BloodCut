import {bezierAt,bezierPath,rasterizeBezier} from './bezier.js';
import {boundsAt,boundsExpression} from './mask-bounds.js';
import {transitionExpression,transitionFactor} from './transitions.js';
// Masks use canvas coordinates before clip transforms.
export const defaultPolygon=()=>[{x:150,y:150},{x:850,y:150},{x:850,y:850},{x:150,y:850}];
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
export function validPolygon(points) {
  if(!Array.isArray(points)||points.length<3||points.length>16||points.some(p=>!p||!Number.isInteger(p.x)||!Number.isInteger(p.y)||p.x<0||p.x>1000||p.y<0||p.y>1000)||new Set(points.map(p=>p.x+','+p.y)).size!==points.length)return false;
  const on=(a,b,c)=>cross(a,b,c)===0&&c.x>=Math.min(a.x,b.x)&&c.x<=Math.max(a.x,b.x)&&c.y>=Math.min(a.y,b.y)&&c.y<=Math.max(a.y,b.y);
  const intersects=(a,b,c,d)=>{
    const ab1=cross(a,b,c),ab2=cross(a,b,d),cd1=cross(c,d,a),cd2=cross(c,d,b);
    return (ab1*ab2<0&&cd1*cd2<0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
  };
  let area=0;
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length];area+=a.x*b.y-b.x*a.y;
    for(let j=i+1;j<points.length;j++) {
      if(j===i+1||(i===0&&j===points.length-1))continue;
      if(intersects(a,b,points[j],points[(j+1)%points.length]))return false;
    }
  }
  return Math.abs(area)>=100;
}
// Fill by scanline, then feather inward using distance to the nearest edge.
export function rasterizePolygon(points,feather,width,height) {
  const out=new Uint8Array(width*height),p=points.map(v=>({x:v.x/1000,y:v.y/1000}));
  const edges=p.map((a,i)=>{const b=p[(i+1)%p.length],dx=b.x-a.x,dy=b.y-a.y;return {a,b,dx,dy,inv:1/(dx*dx+dy*dy)};});
  const f=feather/100*.25;
  for(let y=0;y<height;y++) {
    const py=(y+.5)/height,intersections=[];
    for(const {a,b,dx,dy} of edges)if((a.y>py)!==(b.y>py))intersections.push(a.x+(py-a.y)*dx/dy);
    intersections.sort((a,b)=>a-b);
    for(let j=0;j+1<intersections.length;j+=2) {
      const left=Math.max(0,Math.ceil(intersections[j]*width-.5)),right=Math.min(width,Math.ceil(intersections[j+1]*width-.5));
      if(!f){out.fill(255,y*width+left,y*width+right);continue;}
      for(let x=left;x<right;x++) {
        const px=(x+.5)/width;let dist=Infinity;
        for(const {a,dx,dy,inv} of edges) {
          const t=Math.max(0,Math.min(1,((px-a.x)*dx+(py-a.y)*dy)*inv));
          const ex=px-a.x-t*dx,ey=py-a.y-t*dy;dist=Math.min(dist,ex*ex+ey*ey);
        }
        out[y*width+x]=Math.round(255*Math.min(1,Math.sqrt(dist)/f));
      }
    }
  }
  return out;
}
const maskUrls=new Map();
function polygonUrl(s) {
  const points=s.maskPoints||defaultPolygon(),key=JSON.stringify([points,s.maskFeather||0]);
  if(!maskUrls.has(key)) {
    const size=512,values=rasterizePolygon(points,s.maskFeather||0,size,size),canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size);
    for(let i=0;i<values.length;i++){img.data[i*4+3]=values[i];}ctx.putImageData(img,0,0);
    if(maskUrls.size>=32)maskUrls.delete(maskUrls.keys().next().value);
    maskUrls.set(key,canvas.toDataURL());
  }
  return 'url("'+maskUrls.get(key)+'")';
}
function bezierUrl(s,time) {
  const value=bezierAt(s,time),key=JSON.stringify(value);
  if(!maskUrls.has(key)) {
    let url;
    if(!value.feather) {
      const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path fill="white" fill-rule="evenodd" d="'+bezierPath(value.points)+'"/></svg>';
      url='data:image/svg+xml,'+encodeURIComponent(svg);
    } else {
      const size=384,alpha=rasterizeBezier(value.points,value.feather,size,size),canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size);
      for(let i=0;i<alpha.length;i++)img.data[i*4+3]=alpha[i];
      ctx.putImageData(img,0,0);url=canvas.toDataURL();
    }
    if(maskUrls.size>=16)maskUrls.delete(maskUrls.keys().next().value);
    maskUrls.set(key,url);
  }
  return 'url("'+maskUrls.get(key)+'")';
}
function normalMaskStyle(s,time=0) {
  if(!s.maskType||s.maskType==='none')return {image:'none',composite:'add'};
  if(s.maskType==='polygon')return {image:polygonUrl(s),composite:'add'};
  if(s.maskType==='bezier')return {image:bezierUrl(s,time),composite:'add'};
  const bounds=boundsAt(s,time),x=bounds.x,y=bounds.y,rx=bounds.width/2,ry=bounds.height/2,f=bounds.feather/100;
  if(s.maskType==='ellipse')return {
    image:'radial-gradient(ellipse '+rx+'% '+ry+'% at '+x+'% '+y+'%, black '+(1-f)*100+'%, transparent 100%)',
    composite:'add'
  };
  const axis=(direction,center,radius)=>'linear-gradient(to '+direction+', transparent '+(center-radius)+'%, black '+(center-radius+radius*f)+'%, black '+(center+radius-radius*f)+'%, transparent '+(center+radius)+'%)';
  return {image:axis('right',x,rx)+', '+axis('bottom',y,ry),composite:'intersect'};
}
export function maskStyle(s,time=0) {
  const style=normalMaskStyle(s,time);
  if(!s.maskInverted||style.image==='none')return style;
  // Subtract the complete shape from an opaque layer. Rectangles have two axes.
  return {image:'linear-gradient(black, black), '+style.image,
    composite:s.maskType==='rectangle'?'subtract, intersect, add':'subtract, add'};
}
export function maskFilter(s) {
  if(!s.maskType||['none','polygon','bezier'].includes(s.maskType))return '';
  const keys=s.maskBoundsKeys;
  const value=(field,base,div)=>keys?.length?'(('+boundsExpression(keys,field,base)+')/'+div+')':base/div;
  const x=value('x',s.maskX,100),y=value('y',s.maskY,100),rx=value('width',s.maskWidth,200),ry=value('height',s.maskHeight,200);
  const f=keys?.length?value('feather',s.maskFeather,100):s.maskFeather/100;
  const dx='abs((X/W-'+x+')/'+rx+')',dy='abs((Y/H-'+y+')/'+ry+')';
  const edge=d=>keys?.length?'if(gt('+f+',0),clip((1-('+d+'))/max(0.000001,'+f+'),0,1),lte('+d+',1))':
    f?'clip((1-('+d+'))/'+f+',0,1)':'lte('+d+',1)';
  const alpha=s.maskType==='ellipse'?edge('sqrt('+dx+'^2+'+dy+'^2)'):'('+edge(dx)+')*('+edge(dy)+')';
  return "geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='alpha(X,Y)*("+(s.maskInverted?'1-('+alpha+')':alpha)+")'";
}
export function wipeFilter(s) {
  if(!s.fadeInMs||!['wipeLeft','wipeRight'].includes(s.transitionType))return '';
  const p=transitionExpression(s,'T'),coordinate=s.transitionType==='wipeLeft'?'X/W':'1-X/W';
  const alpha='clip(('+p+'-('+coordinate+'))*100,0,1)';
  return "geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='alpha(X,Y)*("+alpha+")'";
}
export function previewWipe(s,elapsed) {
  if(!s.fadeInMs||!['wipeLeft','wipeRight'].includes(s.transitionType))return null;
  const p=transitionFactor(s,elapsed)*101;
  return 'linear-gradient(to '+(s.transitionType==='wipeLeft'?'right':'left')+', black '+Math.max(0,p-1)+'%, transparent '+p+'%)';
}
