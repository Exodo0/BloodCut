import {duration} from './editing.js';
export class IntervalIndex {
  constructor(items,endOf=item=>item.endMs) {
    this.entries=items.map((clip,order)=>({clip,order,start:clip.startMs,end:endOf(clip)})).sort((a,b)=>a.start-b.start);
    this.order=new Map(items.map((item,i)=>[item.id,i]));
    let size=1;while(size<this.entries.length)size*=2;
    this.size=size;this.maxEnd=new Float64Array(size*2);
    for(let i=0;i<this.entries.length;i++)this.maxEnd[size+i]=this.entries[i].end;
    for(let i=size-1;i>0;i--)this.maxEnd[i]=Math.max(this.maxEnd[i*2],this.maxEnd[i*2+1]);
    this.end=this.maxEnd[1];
  }
  after(time) {
    let lo=0,hi=this.entries.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(this.entries[mid].start<=time)lo=mid+1;else hi=mid;}
    return lo;
  }
  active(time) {
    const out=[],limit=this.after(time);
    // Subtrees ending before the playhead can be skipped even when a long clip
    // overlaps thousands of shorter clips.
    const visit=(node,left,right)=>{
      if(left>=limit||this.maxEnd[node]<=time)return;
      if(right-left===1){out.push(this.entries[left].clip);return;}
      const mid=(left+right)>>>1;
      visit(node*2,left,mid);visit(node*2+1,mid,right);
    };
    if(limit)visit(1,0,this.size);
    return out;
  }
  activeInOrder(time) {
    return this.active(time).sort((a,b)=>this.order.get(a.id)-this.order.get(b.id));
  }
  overlapping(start,end) {
    if(end<=start)return [];
    const out=[],limit=this.after(end);
    const visit=(node,left,right)=>{
      if(left>=limit||this.maxEnd[node]<=start)return;
      if(right-left===1){const entry=this.entries[left];if(entry.start<end)out.push(entry.clip);return;}
      const mid=(left+right)>>>1;visit(node*2,left,mid);visit(node*2+1,mid,right);
    };
    if(limit)visit(1,0,this.size);
    return out;
  }
  upcoming(time,lookahead) {
    const out=[];
    for(let i=this.after(time);i<this.entries.length&&this.entries[i].start<=time+lookahead;i++)out.push(this.entries[i].clip);
    return out;
  }
}
export class TimelineIndex extends IntervalIndex {
  constructor(clips) {
    super(clips,c=>c.startMs+duration(c));
    this.lengths=new Map(this.entries.map(e=>[e.clip.id,e.end-e.start]));
  }
}
