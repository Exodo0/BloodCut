// Speed points are expressed in thousandths of the source clip and percent rate.
export function validCurve(points) {
  return points==null||(Array.isArray(points)&&points.length>=2&&points.length<=12&&
    points[0]?.at===0&&points.at(-1)?.at===1000&&points.every((p,i)=>p&&Number.isFinite(p.at)&&
      p.at>=0&&p.at<=1000&&(!i||p.at>points[i-1].at)&&Number.isFinite(p.rate)&&p.rate>=25&&p.rate<=400&&
      (p.easing==null||p.easing==='smooth')&&
      ((p.easeFrom==null&&p.easeTo==null)||(p.easing==='smooth'&&Number.isFinite(p.easeFrom)&&Number.isFinite(p.easeTo)&&
        p.easeFrom>=0&&p.easeTo<=1&&p.easeFrom<p.easeTo))));
}
const smooth=t=>{
  const n=16,x=Math.max(0,Math.min(n,t*n)),i=Math.min(n-1,Math.floor(x)),u=x-i;
  const value=j=>{const p=j/n;return p*p*(3-2*p);};
  return value(i)+(value(i+1)-value(i))*u;
};
function segmentRate(a,b,u) {
  if(a.easing!=='smooth')return a.rate+(b.rate-a.rate)*u;
  const lo=a.easeFrom??0,hi=a.easeTo??1,base=smooth(lo),span=smooth(hi)-base;
  const f=span>1e-12?(smooth(lo+(hi-lo)*u)-base)/span:u;
  return a.rate+(b.rate-a.rate)*f;
}
// Compile smooth segments to linear rates. The same knots drive integration
// and FFmpeg timestamps, keeping preview and export on the same clock.
const compiled=new WeakMap();
function knots(curve) {
  const signature=JSON.stringify(curve),cached=compiled.get(curve);
  if(cached?.signature===signature)return cached.points;
  const result=[{at:curve[0].at,rate:curve[0].rate}];
  for(let i=1;i<curve.length;i++) {
    const a=curve[i-1],b=curve[i],lo=a.easeFrom??0,hi=a.easeTo??1,steps=[];
    if(a.easing==='smooth'&&a.rate!==b.rate)
      for(let j=1;j<16;j++)if(j/16>lo&&j/16<hi)steps.push((j/16-lo)/(hi-lo));
    steps.push(1);
    for(const u of steps)result.push({at:a.at+(b.at-a.at)*u,rate:segmentRate(a,b,u)});
  }
  compiled.set(curve,{signature,points:result});return result;
}
function points(c) {
  const len=c.outMs-c.inMs;
  return c.speedCurve?.length?knots(c.speedCurve).map(p=>({x:len*p.at/1000,r:p.rate/100})):
    [{x:0,r:(c.speedPct??100)/100},{x:len,r:(c.speedPct??100)/100}];
}
function integral(dx,r0,r1,span) {
  const slope=(r1-r0)/span;
  return Math.abs(slope)<1e-12?dx/r0:Math.log1p(slope*dx/r0)/slope;
}
export function rateAtSource(c,x) {
  const p=points(c);
  if(x<=0)return p[0].r;
  for(let i=1;i<p.length;i++)if(x<=p[i].x) {
    const a=p[i-1],b=p[i];return a.r+(b.r-a.r)*(x-a.x)/(b.x-a.x);
  }
  return p.at(-1).r;
}
export function sourceToTime(c,x) {
  const p=points(c);if(x<0)return x/p[0].r;
  let t=0;
  for(let i=1;i<p.length;i++) {
    const a=p[i-1],b=p[i],span=b.x-a.x,dx=Math.min(span,Math.max(0,x-a.x));
    t+=integral(dx,a.r,b.r,span);
    if(x<=b.x)return t;
  }
  return t+(x-p.at(-1).x)/p.at(-1).r;
}
export function timeToSource(c,t) {
  const p=points(c);if(t<0)return t*p[0].r;
  for(let i=1;i<p.length;i++) {
    const a=p[i-1],b=p[i],span=b.x-a.x,dt=integral(span,a.r,b.r,span);
    if(t<=dt) {
      const slope=(b.r-a.r)/span;
      return a.x+(Math.abs(slope)<1e-12?t*a.r:a.r*Math.expm1(slope*t)/slope);
    }
    t-=dt;
  }
  return p.at(-1).x+t*p.at(-1).r;
}
export function sliceCurve(c,from,to) {
  if(!c.speedCurve?.length)return null;
  const precision=n=>Math.round(n*1e4)/1e4;
  const len=c.outMs-c.inMs,entries=new Map([[0,{x:from,rate:precision(rateAtSource(c,from)*100)}]]);
  for(const p of c.speedCurve) {
    const x=len*p.at/1000;
    if(x>from&&x<to) {
      const at=(x-from)/(to-from)*1000;
      if(at>0&&at<1000)entries.set(at,{x,rate:p.rate});
    }
  }
  entries.set(1000,{x:to,rate:precision(rateAtSource(c,to)*100)});
  const list=[...entries].sort((a,b)=>a[0]-b[0]);
  return list.map(([at,v],i)=>{
    if(i===list.length-1)return {at,rate:v.rate};
    const mid=(v.x+list[i+1][1].x)/2;
    const index=c.speedCurve.findIndex((p,j)=>j<c.speedCurve.length-1&&mid<len*c.speedCurve[j+1].at/1000);
    const a=c.speedCurve[index],b=c.speedCurve[index+1];
    if(a?.easing!=='smooth'||!b)return {at,rate:v.rate};
    const lo=a.easeFrom??0,hi=a.easeTo??1,x0=len*a.at/1000,x1=len*b.at/1000;
    const map=x=>lo+(hi-lo)*Math.max(0,Math.min(1,(x-x0)/(x1-x0)));
    const f=map(v.x),t=map(list[i+1][1].x);
    return t>f?{at,rate:v.rate,easing:'smooth',...(f>0||t<1?{easeFrom:f,easeTo:t}:{})}:{at,rate:v.rate};
  });
}
// FFmpeg setpts expression for the integral of the source speed curve.
export function ptsExpression(c) {
  const p=points(c).map(a=>({x:a.x/1000,r:a.r})),t='((PTS-STARTPTS)*TB)';
  const values=[];let before=0;
  for(let i=1;i<p.length;i++) {
    const a=p[i-1],b=p[i],span=b.x-a.x,slope=(b.r-a.r)/span;
    const part=Math.abs(slope)<1e-12?'('+t+'-'+a.x+')/'+a.r:
      'log(1+('+slope+')*('+t+'-'+a.x+')/'+a.r+')/('+slope+')';
    values.push('('+before+'+'+part+')');before+=integral(span,a.r,b.r,span);
  }
  function branch(lo,hi) {
    if(hi-lo===1)return values[lo];
    const mid=Math.floor((lo+hi)/2);
    return 'if(lt('+t+','+p[mid].x+'),'+branch(lo,mid)+','+branch(mid,hi)+')';
  }
  return branch(0,values.length)+'/TB';
}
