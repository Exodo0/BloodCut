import {duration} from './editing.js';
import {timeToSource} from './retiming.js';

const steps=[100,250,500,1000,2000,5000,10000,30000,60000,300000,900000,3600000];
export function filmstripTimes(clip,medium,count) {
  const len=duration(clip),n=Math.max(1,Math.min(16,Math.round(count)||1));
  if(!Number.isFinite(len)||len<=0||!Number.isFinite(medium.durationMs)||medium.durationMs<=0)return [];
  const span=clip.outMs-clip.inMs,step=steps.find(s=>s>=span/(n*3))||steps.at(-1);
  return Array.from({length:n},(_,i)=>{
    const source=clip.inMs+timeToSource(clip,len*(i+.5)/n);
    return Math.max(0,clip.inMs,Math.min(clip.outMs-1,Math.floor(medium.durationMs)-1,Math.round(source/step)*step));
  });
}

// Share decoded images across timeline redraws and limit simultaneous requests.
export function createFilmstripRenderer() {
  const cache=new Map(),queue=[],inFlight=new Set();let active=0;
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
  const draw=async(canvas,clip,medium)=>{
    if(!canvas.isConnected)return;
    const rect=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(rect.width)),height=Math.max(1,Math.round(rect.height));
    const tiles=Math.max(1,Math.min(256,Math.ceil(width/(height*16/9))));
    const count=Math.min(16,tiles);
    const times=filmstripTimes(clip,medium,count);
    const version=encodeURIComponent(medium.sha256||'');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    await Promise.all(times.map(async(at,index)=>{
      const img=await load('/api/film-frame/'+encodeURIComponent(medium.id)+'?at='+(medium.hasImage?0:at)+'&v='+version);
      if(!img||!canvas.isConnected)return;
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
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting) {
      observer.unobserve(entry.target);
      const {clip,medium}=entry.target.filmstripData;draw(entry.target,clip,medium);
      delete entry.target.filmstripData;
    }
  },{rootMargin:'100px'});
  return {
    reset(){observer?.disconnect();},
    observe(canvas,clip,medium) {
      if(observer){canvas.filmstripData={clip,medium};observer.observe(canvas);}
      else requestAnimationFrame(()=>draw(canvas,clip,medium));
    },
    clear(){observer?.disconnect();cache.clear();}
  };
}
