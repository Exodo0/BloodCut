export const easings=['linear','easeIn','easeOut','easeInOut'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function bezierControls(values) {
  return values?.length===4?values:[1/3,values?.[0]??1/3,2/3,values?.[1]??2/3];
}
const cubic=(t,a,b)=>3*(1-t)*(1-t)*t*a+3*(1-t)*t*t*b+t*t*t;
function bezierParameter(x,x1,x2) {
  if(x<=0)return 0;if(x>=1)return 1;
  let lo=0,hi=1;
  for(let i=0;i<36;i++){const mid=(lo+hi)/2;if(cubic(mid,x1,x2)<x)lo=mid;else hi=mid;}
  return (lo+hi)/2;
}
function shape(type,p,bezier) {
  if(type==='easeIn')return p*p;
  if(type==='easeOut')return 1-(1-p)*(1-p);
  if(type==='easeInOut')return p*p*(3-2*p);
  if(type==='bezier'&&bezier){const [x1,y1,x2,y2]=bezierControls(bezier);
    return cubic(Math.abs(x1-1/3)<1e-12&&Math.abs(x2-2/3)<1e-12?p:bezierParameter(p,x1,x2),y1,y2);}
  return p;
}
export function validInterpolation(k) {
  if(!k||typeof k!=='object')return false;
  if(k.easing!=null&&!easings.includes(k.easing)&&k.easing!=='bezier')return false;
  if(k.easing==='bezier') {
    if(!Array.isArray(k.bezier)||![2,4].includes(k.bezier.length)||k.bezier.some(v=>!Number.isFinite(v)))return false;
    if(k.bezier.length===2&&k.bezier.some(v=>v<0||v>1))return false;
    if(k.bezier.length===4&&(!monotoneControls(k.bezier[0],k.bezier[2])||!monotoneControls(k.bezier[1],k.bezier[3])))return false;
  }
  return (k.easeFrom==null&&k.easeTo==null)||(Number.isFinite(k.easeFrom)&&Number.isFinite(k.easeTo)&&k.easeFrom>=0&&k.easeTo<=1&&k.easeFrom<k.easeTo);
}
// A subdivided monotone cubic can have handles outside its new bounds.
function monotoneControls(a,b) {
  const q=1+3*a-3*b,r=2*(b-2*a),s=a;
  const t=q>0?clamp(-r/(2*q),0,1):0;
  return a>=-1e-10&&1-b>=-1e-10&&q*t*t+r*t+s>=-1e-10;
}
export const transformChannels=['scale','x','y','rotation'];
export const curveFor=(key,channel)=>key?.channelEasings?.[channel]||key;
export function validTransformInterpolation(k) {
  return validInterpolation(k)&&(k.channelEasings==null||(typeof k.channelEasings==='object'&&!Array.isArray(k.channelEasings)&&
    Object.entries(k.channelEasings).every(([name,v])=>transformChannels.includes(name)&&validInterpolation(v))));
}
export function sliceInterpolation(k,from,to) {
  const lo=k?.easeFrom??0,hi=k?.easeTo??1;
  return {easing:k?.easing||'linear',...(k?.easing==='bezier'?{bezier:[...k.bezier]}:{}),
    easeFrom:lo+(hi-lo)*from,easeTo:lo+(hi-lo)*to};
}
export function interpolationFactor(key,p) {
  p=Math.max(0,Math.min(1,p));
  const a=key?.easeFrom??0,b=key?.easeTo??1,type=key?.easing||'linear';
  const lo=shape(type,a,key?.bezier),hi=shape(type,b,key?.bezier);
  return hi===lo?p:(shape(type,a+(b-a)*p,key?.bezier)-lo)/(hi-lo);
}
function splitCubic(points,t) {
  const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*t),a=mix(points[0],points[1]),b=mix(points[1],points[2]),c=mix(points[2],points[3]);
  const d=mix(a,b),e=mix(b,c),f=mix(d,e);return [[points[0],a,d,f],[f,e,c,points[3]]];
}
export function effectiveBezier(key) {
  const type=key?.easing||'linear';
  if(type!=='bezier') {
    const e=1e-5,a=interpolationFactor(key,e)/e,b=(1-interpolationFactor(key,1-e))/e;
    return [1/3,clamp(a/3,0,1),2/3,clamp(1-b/3,0,1)];
  }
  const [x1,y1,x2,y2]=bezierControls(key.bezier),from=key.easeFrom??0,to=key.easeTo??1;
  if(from===0&&to===1)return [x1,y1,x2,y2];
  const a=bezierParameter(from,x1,x2),b=bezierParameter(to,x1,x2);
  if(b-a<1e-12)return [1/3,1/3,2/3,2/3];
  const left=splitCubic([[0,0],[x1,y1],[x2,y2],[1,1]],b)[0];
  const part=splitCubic(left,a/b)[1],dx=part[3][0]-part[0][0],dy=part[3][1]-part[0][1];
  if(dx<1e-12||dy<1e-12)return [1/3,1/3,2/3,2/3];
  return [(part[1][0]-part[0][0])/dx,(part[1][1]-part[0][1])/dy,
    (part[2][0]-part[0][0])/dx,(part[2][1]-part[0][1])/dy];
}
// FFmpeg evaluates expressions per pixel for opacity. Approximate the inverse
// time mapping with adaptive cubic Hermite pieces, computed once per curve.
const expressionPieces=new Map();
function bezierPieces(controls) {
  const id=controls.join('/');if(expressionPieces.has(id))return expressionPieces.get(id);
  const [x1,y1,x2,y2]=controls,at=x=>{const u=bezierParameter(x,x1,x2);return cubic(u,y1,y2);};
  const slope=x=>{
    const u=bezierParameter(x,x1,x2),v=1-u;
    const d=(a,b)=>3*(v*v*a+2*v*u*(b-a)+u*u*(1-b));
    const dx=d(x1,x2);return dx<1e-12?Infinity:d(y1,y2)/dx;
  };
  function piece(l,r,yl,yr,depth) {
    const h=r-l,dy=yr-yl,limit=3*Math.max(0,dy),m0=clamp(slope(l)*h,0,limit),m1=clamp(slope(r)*h,0,limit);
    const c2=3*dy-2*m0-m1,c3=-2*dy+m0+m1;
    const evalAt=z=>yl+z*(m0+z*(c2+z*c3));
    const error=Math.max(...[.25,.5,.75].map(z=>Math.abs(evalAt(z)-at(l+h*z))));
    if(error>1e-6&&depth<16) {const mid=(l+r)/2,ym=at(mid);return [piece(l,mid,yl,ym,depth+1),piece(mid,r,ym,yr,depth+1)];}
    return {l,r,y:yl,m:m0,c2,c3};
  }
  const tree=piece(0,1,0,1,0);
  if(expressionPieces.size>=128)expressionPieces.clear();expressionPieces.set(id,tree);return tree;
}
function pieceExpression(tree) {
  const n=v=>String(Number(v.toPrecision(12)));
  if(Array.isArray(tree)) {
    let right=tree[1];while(Array.isArray(right))right=right[0];
    return 'if(lt(ld(8),'+n(right.l)+'),'+pieceExpression(tree[0])+','+pieceExpression(tree[1])+')';
  }
  return '(st(9,(ld(8)-'+n(tree.l)+')/'+n(tree.r-tree.l)+');'+n(tree.y)+'+ld(9)*('+n(tree.m)+'+ld(9)*('+n(tree.c2)+'+ld(9)*'+n(tree.c3)+')))';
}
export function interpolationExpression(key,p) {
  const type=key?.easing||'linear';if(type==='linear')return p;
  const a=key.easeFrom??0,b=key.easeTo??1;
  const controls=type==='bezier'?bezierControls(key.bezier):null;
  if(controls&&(Math.abs(controls[0]-1/3)>1e-12||Math.abs(controls[2]-2/3)>1e-12)) {
    const lo=shape(type,a,key.bezier),hi=shape(type,b,key.bezier);if(Math.abs(hi-lo)<1e-12)return p;
    const expr=pieceExpression(bezierPieces(controls));
    return '(((st(8,clip('+a+'+('+b+'-'+a+')*('+p+'),0,1));'+expr+'))-('+lo+'))/('+hi+'-('+lo+'))';
  }
  const expr=x=>type==='bezier'&&controls?'(3*(1-('+x+'))*(1-('+x+'))*('+x+')*'+controls[1]+'+3*(1-('+x+'))*('+x+')*('+x+')*'+controls[3]+'+('+x+')*('+x+')*('+x+'))':
    type==='easeIn'?'('+x+')*('+x+')':type==='easeOut'?'(1-(1-('+x+'))*(1-('+x+')))':
    '(('+x+')*('+x+')*(3-2*('+x+')))';
  const lo=shape(type,a,key.bezier),hi=shape(type,b,key.bezier);
  const inner=expr(a+'+('+b+'-'+a+')*('+p+')');
  return hi===lo?p:'(('+inner+')-('+lo+'))/(('+hi+')-('+lo+'))';
}
