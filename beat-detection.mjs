import {spawn} from 'node:child_process';
import {sourceToTime} from './public/retiming.js';
import {duration} from './public/editing.js';

const rate=22050,N=1024,hop=256;
function spectrum(samples,offset,re,im,window) {
  for(let i=0,j=0;i<N;i++) {
    re[j]=samples[(offset+i)%N]*window[i];im[j]=0;
    let bit=N>>1;while(j&bit){j^=bit;bit>>=1;}j^=bit;
  }
  for(let len=2;len<=N;len*=2) {
    const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);
    for(let start=0;start<N;start+=len) {
      let r=1,v=0;
      for(let j=0;j<len/2;j++) {
        const x=start+j,y=x+len/2,tr=r*re[y]-v*im[y],ti=r*im[y]+v*re[y];
        re[y]=re[x]-tr;im[y]=im[x]-ti;re[x]+=tr;im[x]+=ti;
        const next=r*wr-v*wi;v=r*wi+v*wr;r=next;
      }
    }
  }
}
export function beatPeaks(flux,sensitivity,minGapMs) {
  const peaks=[],step=hop/rate*1000;
  for(let i=2;i<flux.length-2;i++) {
    const local=flux.slice(Math.max(0,i-16),Math.min(flux.length,i+17)).sort((a,b)=>a-b);
    const median=local[Math.floor(local.length/2)],threshold=median*(2.8-1.8*sensitivity)+.015;
    if(flux[i]<threshold||flux[i]<flux[i-1]||flux[i]<=flux[i+1])continue;
    const time=Math.max(0,Math.round(i*step+N/rate*500));
    if(peaks.length&&time-peaks.at(-1).time<minGapMs) {
      if(flux[i]>peaks.at(-1).strength)peaks[peaks.length-1]={time,strength:flux[i]};
    } else peaks.push({time,strength:flux[i]});
  }
  return peaks;
}
export function detectBeats({file,clip,sensitivity,minGapMs,onChild,onProgress}) {
  return new Promise((resolve,reject)=>{
    const child=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String(clip.inMs/1000),'-t',String((clip.outMs-clip.inMs)/1000),
      '-i',file,'-vn','-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{windowsHide:true});
    onChild(child);
    const ring=new Float64Array(N),re=new Float64Array(N),im=new Float64Array(N),prev=new Float64Array(N/2);
    const window=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N)),flux=[];
    let count=0,carry=Buffer.alloc(0),error='';
    child.stdout.on('data',chunk=>{
      const b=carry.length?Buffer.concat([carry,chunk]):chunk,end=b.length-b.length%4;
      for(let i=0;i<end;i+=4) {
        ring[count%N]=b.readFloatLE(i);count++;
        if(count<N||(count-N)%hop)continue;
        spectrum(ring,count%N,re,im,window);
        let sum=0;for(let k=1;k<N/2;k++){const mag=Math.log1p(Math.hypot(re[k],im[k]));sum+=Math.max(0,mag-prev[k]);prev[k]=mag;}
        flux.push(sum/(N/2));
      }
      carry=b.subarray(end);onProgress(Math.min(.99,count/rate*1000/(clip.outMs-clip.inMs)));
    });
    child.stderr.on('data',d=>error=(error+d).slice(-1500));child.on('error',reject);
    child.on('close',code=>{
      if(code!==0)return reject(Error(error||'Análisis de ritmo interrumpido'));
      const peaks=beatPeaks(flux,sensitivity,0),cuts=[];
      for(const p of peaks) {
        const at=clip.startMs+Math.round(sourceToTime(clip,p.time));
        if(at>=clip.startMs&&at<clip.startMs+duration(clip)&&(!cuts.length||at-cuts.at(-1)>=minGapMs))cuts.push(at);
      }
      const intervals=cuts.slice(1).map((t,i)=>t-cuts[i]).sort((a,b)=>a-b);
      const median=intervals[Math.floor(intervals.length/2)];
      resolve({times:cuts.slice(0,1000),truncated:cuts.length>1000,bpm:median?Math.round(60000/median):null});
    });
  });
}
