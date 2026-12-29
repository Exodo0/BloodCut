import {duration,volumeAt,fadeLevel} from './editing.js';
import {timeToSource} from './retiming.js';
// Build a volume envelope from the foreground clip's measured peak waveform.
export function duckEnvelope(music,voice,medium,bins,depth) {
  const len=duration(music),voiceEnd=voice.startMs+duration(voice),step=Math.max(50,Math.ceil(len/5000));
  const first=music.startMs-Math.ceil(500/step)*step,end=music.startMs+len;
  let strength=0;const samples=[];
  for(let t=first;t<end;t+=step) {
    const elapsed=t-voice.startMs;
    let level=0;
    if(elapsed>=0&&t<voiceEnd) {
      const src=voice.inMs+timeToSource(voice,elapsed);
      const peak=bins[Math.max(0,Math.min(bins.length-1,Math.floor(src/medium.durationMs*bins.length)))]||0;
      level=peak*volumeAt(voice,elapsed)/100*Math.pow(10,(voice.gainDb||0)/20)*fadeLevel(voice,elapsed,true);
    }
    const active=level>=.025,delta=step/(active?120:500);
    strength=active?Math.min(1,strength+delta):Math.max(0,strength-delta);
    if(t>=music.startMs)samples.push({timeMs:t-music.startMs,volumePct:100*Math.pow(10,-depth*strength/20)});
  }
  if(!samples.length||samples[0].timeMs!==0)samples.unshift({timeMs:0,volumePct:100});
  samples.push({timeMs:len,volumePct:samples.at(-1).volumePct});
  function simplify(tolerance) {
    const keep=new Set([0,samples.length-1]),stack=[[0,samples.length-1]];
    while(stack.length) {
      const [a,b]=stack.pop();let worst=tolerance,index=-1;
      for(let i=a+1;i<b;i++) {
        const f=(samples[i].timeMs-samples[a].timeMs)/(samples[b].timeMs-samples[a].timeMs);
        const error=Math.abs(samples[i].volumePct-(samples[a].volumePct+(samples[b].volumePct-samples[a].volumePct)*f));
        if(error>worst){worst=error;index=i;}
      }
      if(index!==-1){keep.add(index);stack.push([a,index],[index,b]);}
    }
    return [...keep].sort((a,b)=>a-b).map(i=>({timeMs:samples[i].timeMs,volumePct:Math.round(samples[i].volumePct)}));
  }
  let tolerance=1,keys=simplify(tolerance);
  while(keys.length>100&&tolerance<32){tolerance*=2;keys=simplify(tolerance);}
  if(keys.length>100)keys=Array.from({length:100},(_,i)=>keys[Math.round(i*(keys.length-1)/99)]);
  return keys;
}
