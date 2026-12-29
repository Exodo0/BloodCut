import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),rate=2000;

function fft(re,im,inverse=false) {
  const n=re.length;
  for(let i=1,j=0;i<n;i++) {
    let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
    if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}
  }
  for(let len=2;len<=n;len*=2) {
    const angle=(inverse?2:-2)*Math.PI/len,wr0=Math.cos(angle),wi0=Math.sin(angle);
    for(let i=0;i<n;i+=len) {
      let wr=1,wi=0;
      for(let j=0;j<len/2;j++) {
        const a=i+j,b=a+len/2,tr=wr*re[b]-wi*im[b],ti=wr*im[b]+wi*re[b];
        re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;
        const next=wr*wr0-wi*wi0;wi=wr*wi0+wi*wr0;wr=next;
      }
    }
  }
  if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}
}
function prepare(samples) {
  const out=new Float64Array(samples.length),energy=new Float64Array(samples.length+1);
  for(let i=1;i<samples.length;i++)out[i]=samples[i]-.85*samples[i-1];
  for(let i=0;i<out.length;i++)energy[i+1]=energy[i]+out[i]*out[i];
  return {out,energy};
}

// Positive offset means the candidate starts later on the reference timeline.
export function correlateAudio(reference,candidate) {
  if(reference.length<rate/2||candidate.length<rate/2||reference.length>rate*30||candidate.length>rate*30)
    throw Error('Se requieren entre 0,5 y 30 segundos de audio');
  const a=prepare(reference),b=prepare(candidate),n=2**Math.ceil(Math.log2(a.out.length+b.out.length-1));
  const ar=new Float64Array(n),ai=new Float64Array(n),br=new Float64Array(n),bi=new Float64Array(n);
  ar.set(a.out);for(let i=0;i<b.out.length;i++)br[i]=b.out[b.out.length-1-i];
  fft(ar,ai);fft(br,bi);
  for(let i=0;i<n;i++){const r=ar[i]*br[i]-ai[i]*bi[i];ai[i]=ar[i]*bi[i]+ai[i]*br[i];ar[i]=r;}
  fft(ar,ai,true);
  const minOverlap=Math.max(rate/2,Math.ceil(Math.min(a.out.length,b.out.length)*.35));
  const scores=[];let best=null;
  for(let lag=Math.max(-rate*10,1-b.out.length);lag<=Math.min(rate*10,a.out.length-1);lag++) {
    const from=Math.max(0,lag),to=Math.min(a.out.length,lag+b.out.length),count=to-from;
    if(count<minOverlap)continue;
    const ea=a.energy[to]-a.energy[from],eb=b.energy[to-lag]-b.energy[from-lag];
    if(ea<1e-8||eb<1e-8)continue;
    const correlation=Math.min(1,Math.abs(ar[lag+b.out.length-1])/Math.sqrt(ea*eb));
    const score=correlation*Math.pow(count/Math.min(a.out.length,b.out.length),.15);
    const entry={lag,score,correlation};scores.push(entry);if(!best||score>best.score)best=entry;
  }
  if(!best||best.correlation<.45)throw Error('No se encontró una coincidencia de audio fiable');
  const rival=scores.reduce((v,s)=>Math.abs(s.lag-best.lag)>rate*.1?Math.max(v,s.score):v,0);
  if(best.score-rival<.035)throw Error('El audio tiene coincidencias ambiguas');
  return {offsetMs:Math.round(best.lag*1000/rate),confidence:best.correlation};
}

export async function syncClipsByAudio(project,ids) {
  if(!Array.isArray(ids)||ids.length<2||ids.length>4||new Set(ids).size!==ids.length)throw Error('Selecciona de dos a cuatro videos');
  const clips=ids.map(id=>project.clips.find(c=>c.id===id));
  const tracks=clips.map(c=>project.tracks.find(t=>t.id===c?.trackId));
  if(clips.some((c,i)=>!c||tracks[i]?.kind!=='video'||tracks[i].locked||tracks[i].hidden||tracks[i].magnetic||
    c.linkId||c.subjectLink||c.speedCurve?.length||(c.speedPct??100)!==100||c.outMs-c.inMs<500||
    !project.media.find(m=>m.id===c.mediaId)?.hasAudio||project.media.find(m=>m.id===c.mediaId)?.offline||
    project.clips.some(x=>x.subjectLink?.sourceClipId===c.id))||new Set(tracks.map(t=>t?.id)).size!==clips.length)
    throw Error('Usa videos con audio, velocidad fija al 100 %, sin vínculos y en pistas distintas desbloqueadas');
  async function decode(c) {
    const m=project.media.find(x=>x.id===c.mediaId);
    const {stdout}=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String(c.inMs/1000),'-t',String(Math.min(30000,c.outMs-c.inMs)/1000),
      '-i',m.path,'-vn','-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{encoding:'buffer',maxBuffer:1024*1024,timeout:30000,windowsHide:true});
    const samples=new Float32Array(Math.floor(stdout.length/4));
    for(let i=0;i<samples.length;i++)samples[i]=stdout.readFloatLE(i*4);
    return samples;
  }
  const reference=await decode(clips[0]),starts=[clips[0].startMs];
  for(const clip of clips.slice(1)) {
    const match=correlateAudio(reference,await decode(clip));starts.push(clips[0].startMs+match.offsetMs);
  }
  const shift=Math.max(0,-Math.min(...starts));
  const moved=clips.map((c,i)=>({...c,startMs:starts[i]+shift}));
  if(moved.some(c=>project.clips.some(x=>!ids.includes(x.id)&&x.trackId===c.trackId&&
    x.startMs<c.startMs+c.outMs-c.inMs&&x.startMs+x.outMs-x.inMs>c.startMs)))throw Error('La sincronización solaparía otros clips de la pista');
  const byId=new Map(moved.map(c=>[c.id,c]));
  return {...project,clips:project.clips.map(c=>byId.get(c.id)||c)};
}
