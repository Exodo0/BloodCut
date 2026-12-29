import {duration,cropAt} from './editing.js';
import {timeToSource,sourceToTime} from './retiming.js';
import {transitionMotion} from './transitions.js';
import {sampleTransform} from './visual-transform.js';
import {clipMotionAt} from './clip-motion.js';
import {sourceCropPixels} from './source-crop.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function subjectAt(frames,ms) {
  const a=frames.filter(k=>k.sourceMs<=ms).at(-1)||frames[0],b=frames.find(k=>k.sourceMs>ms)||a;
  const f=a.sourceMs===b.sourceMs?0:clamp((ms-a.sourceMs)/(b.sourceMs-a.sourceMs),0,1);
  return {x:a.x+a.width/2+(b.x+b.width/2-a.x-a.width/2)*f,y:a.y+a.height/2+(b.y+b.height/2-a.y-a.height/2)*f};
}
export function subjectPosition(source,medium,canvas,elapsed) {
  const ms=source.inMs+timeToSource(source,elapsed),p=subjectAt(source.trackingFrames,ms);
  const roi=sourceCropPixels(source.sourceCrop,medium.width,medium.height);
  const aspect=roi.width/roi.height,target=canvas.width/canvas.height,cover=source.fit==='cover';
  const w=cover?Math.max(1,aspect/target):Math.min(1,aspect/target),h=cover?Math.max(1,target/aspect):Math.min(1,target/aspect);
  const crop=cropAt(source,elapsed),cx=cover?crop.x/100:.5,cy=cover?crop.y/100:.5;
  let x=((1-w)*cx+(p.x/1000*medium.width-roi.x)/roi.width*w-.5)*(source.flipX?-1:1)*canvas.width;
  let y=((1-h)*cy+(p.y/1000*medium.height-roi.y)/roi.height*h-.5)*(source.flipY?-1:1)*canvas.height;
  const tr=sampleTransform(source.keyframes,elapsed,source.rotation||0),motion=transitionMotion(source,elapsed);
  const animation=clipMotionAt(source.clipMotion,elapsed,duration(source));
  const angle=(tr.rotation+motion.rotation)*Math.PI/180,rx=x*Math.cos(angle)-y*Math.sin(angle),ry=x*Math.sin(angle)+y*Math.cos(angle);
  return {x:rx/canvas.width*tr.scale*motion.scale*animation.scale+tr.x+motion.x+animation.x,
    y:ry/canvas.height*tr.scale*motion.scale*animation.scale+tr.y+motion.y+animation.y};
}
export function subjectOverlayFrames(source,overlay,medium,canvas,offsetX=0,offsetY=0) {
  const len=duration(overlay),shift=overlay.startMs-source.startMs;
  const times=new Set([0,len]);
  const add=t=>{const n=Math.round(t-shift);if(n>0&&n<len)times.add(n);};
  for(const f of source.trackingFrames)add(sourceToTime(source,f.sourceMs-source.inMs));
  for(const f of [...(source.keyframes||[]),...(source.cropFrames||[])])add(f.timeMs);
  for(const f of overlay.keyframes||[])if(f.timeMs>0&&f.timeMs<len)times.add(f.timeMs);
  const sorted=[...times].sort((a,b)=>a-b),reduced=sorted.length<=100?sorted:Array.from({length:100},(_,i)=>sorted[Math.round(i*(sorted.length-1)/99)]);
  return reduced.map(timeMs=>{
    const p=subjectPosition(source,medium,canvas,shift+timeMs),tr=sampleTransform(overlay.keyframes,timeMs,overlay.rotation||0);
    return {timeMs,scale:tr.scale,x:p.x+offsetX,y:p.y+offsetY,...(overlay.keyframes?.some(k=>k.rotation!=null)?{rotation:tr.rotation}:{})};
  });
}
