// Keep a small number of upcoming clips decoded near their in-points.
export class PreviewCache {
  constructor(createVideo=()=>document.createElement('video'),limit=3) {
    this.createVideo=createVideo;this.limit=limit;this.entries=new Map();this.lastUpdate=-Infinity;
  }
  release(video) {
    video.pause();video.removeAttribute('src');video.load();
  }
  update(candidates,now=performance.now()) {
    if(now-this.lastUpdate<200)return;this.lastUpdate=now;
    const wanted=candidates.slice(0,this.limit),ids=new Set(wanted.map(c=>c.id));
    for(const [id,e] of this.entries)if(!ids.has(id)){this.release(e.video);this.entries.delete(id);}
    for(const c of wanted) {
      const old=this.entries.get(c.id);
      if(old&&old.url===c.url&&old.time===c.time)continue;
      if(old){this.release(old.video);this.entries.delete(c.id);}
      const video=this.createVideo();video.muted=true;video.playsInline=true;video.preload='auto';
      video.addEventListener('loadedmetadata',()=>{try{video.currentTime=c.time;}catch{}},{once:true});
      video.src=c.url;this.entries.set(c.id,{video,url:c.url,time:c.time});
    }
  }
  take(id,url) {
    const e=this.entries.get(id);if(!e)return null;
    this.entries.delete(id);if(e.url!==url){this.release(e.video);return null;}return e.video;
  }
  clear(){for(const e of this.entries.values())this.release(e.video);this.entries.clear();this.lastUpdate=-Infinity;}
}
