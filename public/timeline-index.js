import {duration} from './editing.js';
export class TimelineIndex {
  constructor(clips) {
    this.entries=clips.map(clip=>({clip,start:clip.startMs,end:clip.startMs+duration(clip)})).sort((a,b)=>a.start-b.start);
    let max=0;this.prefix=this.entries.map(e=>max=Math.max(max,e.end));this.end=max;
    this.lengths=new Map(this.entries.map(e=>[e.clip.id,e.end-e.start]));
  }
  after(time) {
    let lo=0,hi=this.entries.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(this.entries[mid].start<=time)lo=mid+1;else hi=mid;}
    return lo;
  }
  active(time) {
    const out=[];
    for(let i=this.after(time)-1;i>=0&&this.prefix[i]>time;i--)if(this.entries[i].end>time)out.push(this.entries[i].clip);
    return out.reverse();
  }
  upcoming(time,lookahead) {
    const out=[];
    for(let i=this.after(time);i<this.entries.length&&this.entries[i].start<=time+lookahead;i++)out.push(this.entries[i].clip);
    return out;
  }
}
