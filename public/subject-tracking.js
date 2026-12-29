const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function validTrackingAnchors(a,minMs,maxMs) {
  return Array.isArray(a)&&a.length>=1&&a.length<=16&&a.every((p,i)=>p&&Number.isSafeInteger(p.sourceMs)&&p.sourceMs>=minMs&&p.sourceMs<maxMs&&
    (!i||p.sourceMs>a[i-1].sourceMs)&&[p.x,p.y,p.width,p.height].every(Number.isInteger)&&p.x>=0&&p.y>=0&&p.width>=30&&p.height>=30&&
    p.x+p.width<=1000&&p.y+p.height<=1000);
}
export function validTrackingFrames(a,maxMs) {
  return Array.isArray(a)&&a.length>=1&&a.length<=100&&a.every((p,i)=>p&&Number.isSafeInteger(p.sourceMs)&&p.sourceMs>=0&&p.sourceMs<maxMs&&
    (!i||p.sourceMs>a[i-1].sourceMs)&&[p.x,p.y,p.width,p.height,p.confidence].every(Number.isFinite)&&
    p.x>=-1e-6&&p.y>=-1e-6&&p.width>0&&p.height>0&&p.x+p.width<=1000+1e-6&&p.y+p.height<=1000+1e-6&&p.confidence>=0&&p.confidence<=1&&
    (p.status==null||['anchor','tracked','occluded','reacquired'].includes(p.status)));
}
export function trackingReviewRanges(frames,minMs,maxMs) {
  const ranges=[];let current=null;
  for(const f of frames||[]) {
    if(f.sourceMs<minMs||f.sourceMs>=maxMs)continue;
    if(f.status==='occluded'||f.confidence<.6) {
      if(!current){current={startMs:f.sourceMs,endMs:f.sourceMs,frame:f,count:0};ranges.push(current);}
      current.endMs=f.sourceMs;current.count++;
      if(f.confidence<current.frame.confidence)current.frame=f;
    } else current=null;
  }
  return ranges;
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
function score(frame,w,h,b,templates) {
  let sum=0,sum2=0,dot=0,adaptive=0;
  for(let y=0,k=0;y<12;y++)for(let x=0;x<12;x++,k++) {
    const px=clamp(Math.round(b.x+((x+.5)/12-.5)*b.w),0,w-1),py=clamp(Math.round(b.y+((y+.5)/12-.5)*b.h),0,h-1);
    const v=frame[py*w+px];sum+=v;sum2+=v*v;dot+=v*templates[0][k];adaptive+=v*templates[1][k];
  }
  const norm=Math.sqrt(Math.max(0,sum2-sum*sum/144));
  return norm<12?0:clamp(Math.max(dot,adaptive*.98)/norm,-1,1);
}
function smallTemplates(templates) {
  return templates.map(template=>{
    const values=[];
    for(let y=1;y<12;y+=2)for(let x=1;x<12;x+=2)values.push(template[y*12+x]);
    const mean=values.reduce((a,b)=>a+b,0)/values.length;
    const norm=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0))||1;
    return values.map(v=>(v-mean)/norm);
  });
}
function coarseScore(frame,w,h,b,templates) {
  let sum=0,sum2=0,dot=0,adaptive=0,k=0;
  for(let y=1;y<12;y+=2)for(let x=1;x<12;x+=2,k++) {
    const px=clamp(Math.round(b.x+((x+.5)/12-.5)*b.w),0,w-1),py=clamp(Math.round(b.y+((y+.5)/12-.5)*b.h),0,h-1);
    const v=frame[py*w+px];sum+=v;sum2+=v*v;dot+=v*templates[0][k];adaptive+=v*templates[1][k];
  }
  const norm=Math.sqrt(Math.max(0,sum2-sum*sum/36));
  return norm<6?0:clamp(Math.max(dot,adaptive*.98)/norm,-1,1);
}
function bounded(x,y,bw,bh,w,h) {
  bw=clamp(bw,Math.min(6,w),w);bh=clamp(bh,Math.min(6,h),h);
  return {x:clamp(x,bw/2,w-bw/2),y:clamp(y,bh/2,h-bh/2),w:bw,h:bh};
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function search(frame,w,h,center,templates,global=false) {
  const peaks=[],separation=Math.max(4,Math.min(center.w,center.h)*.65);
  const small=global?smallTemplates(templates):null;
  const consider=(x,y,bw=center.w,bh=center.h,coarse=false)=>{
    const box=bounded(x,y,bw,bh,w,h),confidence=Math.max(0,coarse?coarseScore(frame,w,h,box,small):score(frame,w,h,box,templates));
    const near=peaks.findIndex(p=>distance(p.box,box)<separation);
    if(near>=0){if(confidence<=peaks[near].confidence)return;peaks.splice(near,1);}
    if(peaks.length<4||confidence>peaks.at(-1).confidence) {
      peaks.push({box,confidence});peaks.sort((a,b)=>b.confidence-a.confidence);
      if(peaks.length>4)peaks.pop();
    }
  };
  const step=1;
  if(global) {
    for(let y=center.h/2;y<=h-center.h/2;y+=step)
      for(let x=center.w/2;x<=w-center.w/2;x+=step)consider(x,y,center.w,center.h,true);
  } else {
    const radius=Math.ceil(clamp(Math.max(center.w,center.h)*.7,10,32));
    consider(center.x,center.y);
    for(let dy=-radius;dy<=radius;dy+=step)for(let dx=-radius;dx<=radius;dx+=step)consider(center.x+dx,center.y+dy);
  }
  // Refine distinct peaks so a nearby sample cannot hide a competing subject.
  const candidates=[...peaks];if(global)peaks.length=0;
  for(const peak of candidates) {
    const r=2;
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)consider(peak.box.x+dx,peak.box.y+dy);
    for(const factor of [.9,1.1])consider(peak.box.x,peak.box.y,peak.box.w*factor,peak.box.h*factor);
  }
  return {...peaks[0],margin:Math.max(0,(peaks[0]?.confidence||0)-(peaks[1]?.confidence||0))};
}
function adapt(previous,next) {
  const out=new Float32Array(previous.length);let norm=0;
  for(let i=0;i<out.length;i++){out[i]=previous[i]*.75+next[i]*.25;norm+=out[i]*out[i];}
  norm=Math.sqrt(norm)||1;for(let i=0;i<out.length;i++)out[i]/=norm;
  return out;
}
// Anchor indices refer to the uniformly sampled source frames.
export function trackSubject(frames,w,h,anchors,onProgress=()=>{}) {
  const seeds=anchors.map(a=>({index:a.index,box:pixels(a,w,h)}));
  let processed=0;const total=Math.max(1,2*frames.length);
  const run=(seed,end)=>{
    const result=new Map([[seed.index,{box:seed.box,confidence:1,status:'anchor'}]]);
    const reference=patch(frames[seed.index],w,h,seed.box);
    let adaptive=reference,last=seed.box,lastIndex=seed.index,velocity={x:0,y:0},lost=false,pending=null;
    const dir=end>=seed.index?1:-1;
    for(let i=seed.index+dir;i!==end+dir;i+=dir) {
      let found=null,confirmed=false;
      if(reference) {
        const gap=Math.min(3,Math.abs(i-lastIndex));
        const predicted=bounded(last.x+velocity.x*gap,last.y+velocity.y*gap,last.w,last.h,w,h);
        const templates=[reference,adaptive];
        const local=lost?null:search(frames[i],w,h,predicted,templates);
        if(local&&local.confidence>=.65&&local.margin>=.025)found=local;
        else {
          lost=true;
          const global=search(frames[i],w,h,last,templates,true);
          if(global.confidence>=.72&&global.margin>=.06) {
            if(pending&&distance(pending.box,global.box)<=Math.max(16,Math.min(w,h)*.18)) {
              found=global;confirmed=true;
              result.set(pending.index,{box:pending.box,confidence:pending.confidence,status:'reacquired'});
            } else pending={...global,index:i};
          } else pending=null;
        }
      }
      if(found) {
        const dt=Math.max(1,Math.abs(i-lastIndex));
        velocity={x:(found.box.x-last.x)/dt,y:(found.box.y-last.y)/dt};
        last=found.box;lastIndex=i;lost=false;pending=null;
        result.set(i,{box:last,confidence:found.confidence,status:confirmed?'reacquired':'tracked'});
        if(found.confidence>=.75&&found.margin>=.05) {
          const next=patch(frames[i],w,h,last);
          if(next)adaptive=adapt(adaptive,next);
        }
      } else result.set(i,{box:last,confidence:0,status:'occluded'});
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
      if(i===a.index){out[i]=f;continue;}
      if(i===b.index){out[i]=r;continue;}
      if(f.status==='occluded'&&r.status!=='occluded'){out[i]=r;continue;}
      if(r.status==='occluded'&&f.status!=='occluded'){out[i]=f;continue;}
      out[i]={box:{x:mix(f.box.x,r.box.x),y:mix(f.box.y,r.box.y),w:mix(f.box.w,r.box.w),h:mix(f.box.h,r.box.h)},
        confidence:mix(f.confidence,r.confidence),status:f.status==='occluded'?'occluded':
          f.status==='reacquired'||r.status==='reacquired'?'reacquired':'tracked'};
    }
  }
  onProgress(1);
  const fixed=new Set(seeds.map(s=>s.index));
  const smooth=out.map((v,i)=>{
    if(fixed.has(i)||i===0||i===out.length-1||[out[i-1],v,out[i+1]].some(x=>x.status==='occluded'))return v;
    const a=out[i-1].box,b=v.box,c=out[i+1].box;
    return {...v,box:{x:(a.x+2*b.x+c.x)/4,y:(a.y+2*b.y+c.y)/4,w:(a.w+2*b.w+c.w)/4,h:(a.h+2*b.h+c.h)/4}};
  });
  return smooth.map(({box:b,confidence,status})=>({x:clamp((b.x-b.w/2)*1000/w,0,1000),y:clamp((b.y-b.h/2)*1000/h,0,1000),
    width:b.w*1000/w,height:b.h*1000/h,confidence,status}));
}
