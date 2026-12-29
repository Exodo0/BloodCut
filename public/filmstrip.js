import {duration} from './editing.js';
import {timeToSource} from './retiming.js';
import {IntervalIndex} from './timeline-index.js';

const steps=[100,250,500,1000,2000,5000,10000,30000,60000,300000,900000,3600000];
export function filmstripTimes(clip,medium,count,from=0,to=1) {
  const len=duration(clip),n=Math.max(1,Math.min(16,Math.round(count)||1));
  if(!Number.isFinite(len)||len<=0||!Number.isFinite(medium.durationMs)||medium.durationMs<=0)return [];
  from=Math.max(0,Math.min(1,from));to=Math.max(from,Math.min(1,to));
  const span=timeToSource(clip,len*to)-timeToSource(clip,len*from),step=steps.find(s=>s>=span/(n*3))||steps.at(-1);
  return Array.from({length:n},(_,i)=>{
    const source=clip.inMs+timeToSource(clip,len*(from+(to-from)*(i+.5)/n));
    return Math.max(0,clip.inMs,Math.min(clip.outMs-1,Math.floor(medium.durationMs)-1,Math.round(source/step)*step));
  });
}

// Share decoded images across timeline redraws and limit simultaneous requests.
export function createFilmstripRenderer(getViewport=()=>({left:0,right:window.innerWidth})) {
  const cache=new Map(),queue=[],inFlight=new Set();let active=0;
  const entries=new Map();let visible=new Set(),index=null,dirty=true,scheduled=0;
  const drain=()=>{
    while(active<3&&queue.length) {
      const job=queue.shift();active++;inFlight.add(job.url);
      const img=new Image();
      const finish=ok=>{
        img.onload=img.onerror=null;active--;inFlight.delete(job.url);
        if(!ok)cache.delete(job.url);
        job.resolve(ok?img:null);drain();
      };
      img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=job.url;
    }
  };
  const load=url=>{
    if(cache.has(url)){const p=cache.get(url);cache.delete(url);cache.set(url,p);return p;}
    if(queue.length>=256) {
      const stale=queue.shift();cache.delete(stale.url);stale.resolve(null);
    }
    const promise=new Promise(resolve=>queue.push({url,resolve}));cache.set(url,promise);
    // Keep in-flight requests available for deduplication.
    if(cache.size>256)for(const [key] of cache) {
      if(cache.size<=256)break;
      if(!inFlight.has(key)&&!queue.some(j=>j.url===key)&&key!==url)cache.delete(key);
    }
    drain();return promise;
  };
  const draw=async(canvas,viewport,rect)=>{
    if(!canvas.isConnected)return;
    const entry=entries.get(canvas);if(!entry)return;
    const {clip,medium}=entry;
    const left=Math.max(rect.left,viewport.left),right=Math.min(rect.right,viewport.right);
    if(right<=left||rect.width<=0)return;
    const width=Math.max(1,Math.min(4096,Math.round(right-left))),height=Math.max(1,Math.round(rect.height));
    const from=Math.max(0,(left-rect.left)/rect.width),to=Math.min(1,(right-rect.left)/rect.width);
    const signature=[Math.round(left-rect.left),width,height,from.toFixed(8),to.toFixed(8)].join(':');
    if(entry.signature===signature)return;
    entry.signature=signature;const generation=++entry.generation;
    canvas.style.left=Math.max(0,left-rect.left)+'px';canvas.style.width=(right-left)+'px';
    const tiles=Math.max(1,Math.min(256,Math.ceil(width/(height*16/9))));
    const count=Math.min(16,tiles);
    const times=filmstripTimes(clip,medium,count,from,to);
    const version=encodeURIComponent(medium.sha256||'');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    await Promise.all(times.map(async(at,index)=>{
      const img=await load('/api/film-frame/'+encodeURIComponent(medium.id)+'?at='+(medium.hasImage?0:at)+'&v='+version);
      if(!img||!canvas.isConnected||entry.generation!==generation)return;
      for(let i=0;i<tiles;i++) {
        if(Math.floor(i*times.length/tiles)!==index)continue;
        const x=Math.round(i*width/tiles),right=Math.round((i+1)*width/tiles),w=right-x;
        if(w<=0)continue;
        const ratio=w/height,sourceRatio=img.naturalWidth/img.naturalHeight;
        const sw=sourceRatio>ratio?img.naturalHeight*ratio:img.naturalWidth;
        const sh=sourceRatio>ratio?img.naturalHeight:img.naturalWidth/ratio;
        ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,0,w,height);
      }
    }));
  };
  const refresh=()=>{
    const viewport=getViewport();
    if(dirty) {
      index=new IntervalIndex([...entries].map(([canvas,{clip}])=>({id:clip.id,canvas,startMs:clip.startMs,endMs:clip.startMs+duration(clip)})));
      dirty=false;
    }
    const start=viewport.startMs??0,end=viewport.endMs??Infinity,next=new Set();
    for(const {canvas} of index.overlapping(start,end)) {
      if(!canvas.isConnected)continue;
      const rect=canvas.parentElement.getBoundingClientRect();
      if(rect.right<=viewport.left||rect.left>=viewport.right||rect.bottom<=(viewport.top??0)||rect.top>=(viewport.bottom??Infinity))continue;
      next.add(canvas);draw(canvas,viewport,rect);
    }
    for(const canvas of visible)if(!next.has(canvas)) {
      const entry=entries.get(canvas);if(entry){entry.generation++;entry.signature='';}
    }
    visible=next;
  };
  return {
    reset(){entries.clear();visible.clear();index=null;dirty=true;},
    refresh,
    observe(canvas,clip,medium) {
      entries.set(canvas,{clip,medium,generation:0,signature:''});
      dirty=true;
      if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;refresh();});
    },
    clear(){cache.clear();}
  };
}
