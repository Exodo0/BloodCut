// A byte-bounded LRU for processed preview pixels. Export never uses this cache.
export class ProcessedFrameCache {
  constructor(maxBytes=48*1024*1024,maxEntries=128) {
    this.maxBytes=maxBytes;this.maxEntries=maxEntries;this.entries=new Map();this.clear();
  }
  get(key) {
    const entry=this.entries.get(key);
    if(!entry){this.misses++;return null;}
    this.entries.delete(key);this.entries.set(key,entry);this.hits++;
    return entry.image;
  }
  set(key,image) {
    const bytes=image?.data?.byteLength||0;
    if(!bytes||bytes>this.maxBytes||this.maxEntries<1)return;
    const old=this.entries.get(key);
    if(old){this.bytes-=old.bytes;this.entries.delete(key);}
    while(this.entries.size&&(this.bytes+bytes>this.maxBytes||this.entries.size>=this.maxEntries)) {
      const first=this.entries.keys().next().value;
      this.bytes-=this.entries.get(first).bytes;this.entries.delete(first);this.evictions++;
    }
    this.entries.set(key,{image,bytes});this.bytes+=bytes;
  }
  clear(){this.entries.clear();this.bytes=0;this.hits=0;this.misses=0;this.evictions=0;}
  stats(){return {entries:this.entries.size,bytes:this.bytes,hits:this.hits,misses:this.misses,evictions:this.evictions};}
}

export function processedFrameKey(source,settings) {
  const url=source.currentSrc||source.src;
  if(!url)return null;
  if(source.tagName==='VIDEO'&&(!source.paused||source.seeking||source.readyState<2))return null;
  const time=source.tagName==='VIDEO'?source.currentTime:null;
  if(time!==null&&!Number.isFinite(time))return null;
  return JSON.stringify([url,time,source.videoWidth||source.naturalWidth||source.width,source.videoHeight||source.naturalHeight||source.height,settings]);
}
