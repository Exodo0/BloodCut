const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function validTrackingAnchors(a,minMs,maxMs) {
  return Array.isArray(a)&&a.length>=1&&a.length<=16&&a.every((p,i)=>p&&Number.isSafeInteger(p.sourceMs)&&p.sourceMs>=minMs&&p.sourceMs<maxMs&&
    (!i||p.sourceMs>a[i-1].sourceMs)&&[p.x,p.y,p.width,p.height].every(Number.isInteger)&&p.x>=0&&p.y>=0&&p.width>=30&&p.height>=30&&
    p.x+p.width<=1000&&p.y+p.height<=1000);
}
export function validTrackingFrames(a,maxMs) {
  return Array.isArray(a)&&a.length>=1&&a.length<=100&&a.every((p,i)=>p&&Number.isSafeInteger(p.sourceMs)&&p.sourceMs>=0&&p.sourceMs<maxMs&&
    (!i||p.sourceMs>a[i-1].sourceMs)&&[p.x,p.y,p.width,p.height,p.confidence].every(Number.isFinite)&&
    p.x>=-1e-6&&p.y>=-1e-6&&p.width>0&&p.height>0&&p.x+p.width<=1000+1e-6&&p.y+p.height<=1000+1e-6&&p.confidence>=0&&p.confidence<=1);
}
function pixels(box,w,h) {
  const bw=clamp(box.width*w/1000,Math.min(6,w),w),bh=clamp(box.height*h/1000,Math.min(6,h),h);
  return {x:clamp((box.x+box.width/2)*w/1000,bw/2,w-bw/2),y:clamp((box.y+box.height/2)*h/1000,bh/2,h-bh/2),w:bw,h:bh};
}
function patch(frame,w,h,b) {
  const values=new Float32Array(144);let sum=0,sum2=0;
  for(let y=0,k=0;y<12;y++)for(let x=0;x<12;x++,k++) {
    const px=clamp(Math.round(b.x+((x+.5)/12-.5)*b.w),0,w-1),py=clamp(Math.round(b.y+((y+.5)/12-.5)*b.h),0,h-1);
    const v=frame[py*w+px];values[k]=v;sum+=v;sum2+=v*v;
  }
  const mean=sum/144,norm=Math.sqrt(Math.max(0,sum2-sum*mean));
  if(norm<12)return null;
  for(let i=0;i<144;i++)values[i]=(values[i]-mean)/norm;
  return values;
}
function score(frame,w,h,b,template) {
  let sum=0,sum2=0,dot=0;
  for(let y=0,k=0;y<12;y++)for(let x=0;x<12;x++,k++) {
    const px=clamp(Math.round(b.x+((x+.5)/12-.5)*b.w),0,w-1),py=clamp(Math.round(b.y+((y+.5)/12-.5)*b.h),0,h-1);
    const v=frame[py*w+px];sum+=v;sum2+=v*v;dot+=v*template[k];
  }
  const norm=Math.sqrt(Math.max(0,sum2-sum*sum/144));return norm<12?0:clamp(dot/norm,-1,1);
}
function bounded(x,y,bw,bh,w,h) {
  bw=clamp(bw,Math.min(6,w),w);bh=clamp(bh,Math.min(6,h),h);
  return {x:clamp(x,bw/2,w-bw/2),y:clamp(y,bh/2,h-bh/2),w:bw,h:bh};
}
function find(frame,w,h,previous,template) {
  let best=previous,bestScore=score(frame,w,h,best,template);
  const consider=(x,y,bw=previous.w,bh=previous.h)=>{
    const b=bounded(x,y,bw,bh,w,h),s=score(frame,w,h,b,template);
    if(s>bestScore){best=b;bestScore=s;}
  };
  const radius=clamp(Math.max(previous.w,previous.h)*.9,12,40);
  for(let dy=-Math.ceil(radius);dy<=radius;dy++)for(let dx=-Math.ceil(radius);dx<=radius;dx++)consider(previous.x+dx,previous.y+dy);
  if(bestScore<.65) {
    const globalStep=2;
    for(let y=previous.h/2;y<=h-previous.h/2;y+=globalStep)for(let x=previous.w/2;x<=w-previous.w/2;x+=globalStep)consider(x,y);
  }
  const refined=best;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)consider(refined.x+dx,refined.y+dy);
  const origin=best;
  for(const factor of [.9,1.1])consider(origin.x,origin.y,origin.w*factor,origin.h*factor);
  return {box:best,confidence:Math.max(0,bestScore)};
}
// Anchor indices refer to the uniformly sampled source frames.
export function trackSubject(frames,w,h,anchors,onProgress=()=>{}) {
  const seeds=anchors.map(a=>({index:a.index,box:pixels(a,w,h)}));
  let processed=0;const total=Math.max(1,2*frames.length);
  const run=(seed,end)=>{
    const result=new Map([[seed.index,{box:seed.box,confidence:1}]]),template=patch(frames[seed.index],w,h,seed.box);
    let last=seed.box;const dir=end>=seed.index?1:-1;
    for(let i=seed.index+dir;i!==end+dir;i+=dir) {
      const found=template?find(frames[i],w,h,last,template):{box:last,confidence:0};
      if(found.confidence>=.45)last=found.box;
      result.set(i,{box:last,confidence:found.confidence});
      if(++processed%10===0)onProgress(Math.min(1,processed/total));
    }
    return result;
  };
  const out=Array(frames.length);
  const first=run(seeds[0],0);for(const [i,v] of first)out[i]=v;
  for(let s=0;s<seeds.length;s++) {
    const a=seeds[s],b=seeds[s+1],forward=run(a,b?.index??frames.length-1);
    if(!b){for(const [i,v] of forward)out[i]=v;break;}
    const backward=run(b,a.index);
    for(let i=a.index;i<=b.index;i++) {
      const f=forward.get(i),r=backward.get(i),p=(i-a.index)/(b.index-a.index);
      const mix=(u,v)=>u+(v-u)*p;
      out[i]={box:{x:mix(f.box.x,r.box.x),y:mix(f.box.y,r.box.y),w:mix(f.box.w,r.box.w),h:mix(f.box.h,r.box.h)},confidence:mix(f.confidence,r.confidence)};
    }
  }
  onProgress(1);
  const fixed=new Set(seeds.map(s=>s.index));
  const smooth=out.map((v,i)=>{
    if(fixed.has(i)||i===0||i===out.length-1)return v;
    const a=out[i-1].box,b=v.box,c=out[i+1].box;
    return {...v,box:{x:(a.x+2*b.x+c.x)/4,y:(a.y+2*b.y+c.y)/4,w:(a.w+2*b.w+c.w)/4,h:(a.h+2*b.h+c.h)/4}};
  });
  return smooth.map(({box:b,confidence})=>({x:clamp((b.x-b.w/2)*1000/w,0,1000),y:clamp((b.y-b.h/2)*1000/h,0,1000),
    width:b.w*1000/w,height:b.h*1000/h,confidence}));
}
