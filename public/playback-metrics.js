export class PlaybackMetrics {
  constructor(limit=300){this.limit=limit;this.reset();}
  reset(){this.intervals=[];this.next=0;this.video=new WeakMap();this.total=0;this.dropped=0;this.lastQuality=-Infinity;}
  frame(ms) {
    if(!Number.isFinite(ms)||ms<=0)return;
    if(this.intervals.length<this.limit)this.intervals.push(ms);
    else {this.intervals[this.next]=ms;this.next=(this.next+1)%this.limit;}
  }
  sampleVideos(videos,now) {
    if(now-this.lastQuality<500)return;
    this.lastQuality=now;
    for(const video of videos) {
      if(typeof video.getVideoPlaybackQuality!=='function')continue;
      const q=video.getVideoPlaybackQuality(),prev=this.video.get(video);
      if(prev&&q.totalVideoFrames>=prev.total&&q.droppedVideoFrames>=prev.dropped) {
        this.total+=q.totalVideoFrames-prev.total;this.dropped+=q.droppedVideoFrames-prev.dropped;
      }
      this.video.set(video,{total:q.totalVideoFrames,dropped:q.droppedVideoFrames});
    }
  }
  stats() {
    const sorted=[...this.intervals].sort((a,b)=>a-b),n=sorted.length;
    if(!n)return null;
    return {hz:1000*n/this.intervals.reduce((a,b)=>a+b,0),p95Ms:sorted[Math.ceil(n*.95)-1],
      longFrames:sorted.filter(ms=>ms>33.4).length,samples:n,videoFrames:this.total,dropped:this.dropped};
  }
}
