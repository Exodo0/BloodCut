// Speed points are expressed in thousandths of the source clip and percent rate.
export function validCurve(points) {
  return points==null||(Array.isArray(points)&&points.length>=2&&points.length<=12&&
    points[0]?.at===0&&points.at(-1)?.at===1000&&points.every((p,i)=>p&&Number.isInteger(p.at)&&
      p.at>=0&&p.at<=1000&&(!i||p.at>points[i-1].at)&&Number.isInteger(p.rate)&&p.rate>=25&&p.rate<=400));
}
function points(c) {
  const len=c.outMs-c.inMs;
  return c.speedCurve?.length?c.speedCurve.map(p=>({x:len*p.at/1000,r:p.rate/100})):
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
  const len=c.outMs-c.inMs,entries=new Map([[0,Math.round(rateAtSource(c,from)*100)]]);
  for(const p of c.speedCurve) {
    const x=len*p.at/1000;
    if(x>from&&x<to) {
      const at=Math.round((x-from)/(to-from)*1000);
      if(at>0&&at<1000)entries.set(at,p.rate);
    }
  }
  entries.set(1000,Math.round(rateAtSource(c,to)*100));
  return [...entries].sort((a,b)=>a[0]-b[0]).map(([at,rate])=>({at,rate}));
}
// FFmpeg setpts expression for the integral of the source speed curve.
export function ptsExpression(c) {
  const p=points(c).map(a=>({x:a.x/1000,r:a.r})),t='((PTS-STARTPTS)*TB)';
  let expr='',elapsed=0;
  for(let i=p.length-1;i>=1;i--) {
    const a=p[i-1],b=p[i],span=b.x-a.x,slope=(b.r-a.r)/span;
    const before=sourceToTime(c,a.x*1000)/1000;
    const part=Math.abs(slope)<1e-12?'('+t+'-'+a.x+')/'+a.r:
      'log(1+('+slope+')*('+t+'-'+a.x+')/'+a.r+')/('+slope+')';
    const value='('+before+'+'+part+')';
    expr=expr?'if(lt('+t+','+b.x+'),'+value+','+expr+')':value;
  }
  return expr+'/TB';
}
