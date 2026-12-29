import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {canvases,looks,speed,duration,clipDefaults,validSettings} from './public/editing.js';
const exec = promisify(execFile);
const root = path.dirname(fileURLToPath(import.meta.url));
const data = path.resolve(process.env.BLOODCUT_DATA || path.join(root,'.bloodcut'));
const mediaDir = path.join(data,'media');
const projectFile = path.join(data,'project.json');
const port = Number(process.env.BLOODCUT_PORT || 4317);
const token = randomBytes(32).toString('hex');
const initial = () => ({version:1,revision:0,media:[],tracks:[{id:'video-1',kind:'video',name:'Video 1'},{id:'audio-1',kind:'audio',name:'Audio 1'}],clips:[],captions:[],titles:[]});
const titleColors={white:'white',yellow:'yellow',coral:'0xff806e',black:'black'};
function validTitle(t) {
  return t&&typeof t.text==='string'&&t.text.trim().length>0&&t.text.length<=500&&
    Number.isSafeInteger(t.startMs)&&Number.isSafeInteger(t.endMs)&&t.startMs>=0&&t.endMs>t.startMs&&
    Number.isInteger(t.size)&&t.size>=24&&t.size<=160&&Number.isFinite(t.x)&&t.x>=0&&t.x<=1&&
    Number.isFinite(t.y)&&t.y>=0&&t.y<=1&&Object.hasOwn(titleColors,t.color)&&typeof t.box==='boolean';
}
await fsp.mkdir(mediaDir,{recursive:true});
let project;
try { project = JSON.parse(await fsp.readFile(projectFile,'utf8')); } catch(e) { if(e.code!=='ENOENT') throw e; project=initial(); }
const history=[], future=[];
function validFrames(frames,limit=Number.MAX_SAFE_INTEGER) {
  return Array.isArray(frames)&&frames.length<=100&&frames.every(k=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=limit&&
    Number.isFinite(k.scale)&&k.scale>=0.1&&k.scale<=4&&Number.isFinite(k.x)&&Math.abs(k.x)<=2&&Number.isFinite(k.y)&&Math.abs(k.y)<=2)&&
    new Set(frames.map(k=>k.timeMs)).size===frames.length;
}
function sampleFrame(frames,time) {
  const sorted=[...frames].sort((a,b)=>a.timeMs-b.timeMs);
  const a=sorted.filter(k=>k.timeMs<=time).at(-1)||sorted[0],b=sorted.find(k=>k.timeMs>time)||a;
  if(!a)return null;
  const f=a.timeMs===b.timeMs?0:Math.max(0,Math.min(1,(time-a.timeMs)/(b.timeMs-a.timeMs)));
  return {timeMs:time,scale:a.scale+(b.scale-a.scale)*f,x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
}
function sliceFrames(frames,from,to) {
  if(!frames?.length)return undefined;
  return [sampleFrame(frames,from),...frames.filter(k=>k.timeMs>from&&k.timeMs<to),sampleFrame(frames,to)]
    .filter(Boolean).map(k=>({...k,timeMs:k.timeMs-from}));
}
let queue=Promise.resolve();
const serial = fn => { const next=queue.then(fn); queue=next.catch(()=>{}); return next; };
async function save(next, remember=true) {
  const temp=projectFile+'.tmp';
  await fsp.writeFile(temp,JSON.stringify(next,null,2)); await fsp.rename(temp,projectFile);
  if(remember) {history.push(project); if(history.length>100) history.shift(); future.length=0;}
  project=next; return project;
}
const enginePath = process.env.BLOODCUT_ENGINE || path.join(root,'blood','bloodcut-engine.exe');
function runEngine(command) {
  return new Promise((resolve,reject)=>{
    const p=spawn(enginePath,[],{windowsHide:true}); let out='',err='';
    p.stdout.on('data',d=>out+=d); p.stderr.on('data',d=>err+=d);
    p.on('error',()=>reject(Error('Motor Blood no disponible. Compílalo según blood/README.md.')));
    p.on('close',code=>{try {const result=JSON.parse(out); if(code||result.error) throw Error(result.error||err||'Error del motor'); resolve(result.project);} catch(e){reject(e);}});
    p.stdin.on('error',()=>{}); p.stdin.end(JSON.stringify({project,command}));
  });
}
async function command(c) {
  return serial(async()=>{
    if(!c || typeof c.type!=='string') throw Error('Comando inválido');
    if(c.expectedRevision!=null && c.expectedRevision!==project.revision) throw Error('Conflicto de revisión. Recarga el proyecto.');
    if(c.type==='undo') {if(!history.length) throw Error('No hay cambios para deshacer'); const prev=history.pop(); future.push(project); return save({...prev,revision:project.revision+1},false);}
    if(c.type==='redo') {if(!future.length) throw Error('No hay cambios para rehacer'); const next=future.pop(); history.push(project); return save({...next,revision:project.revision+1},false);}
    if(c.type==='setCanvas') {
      if(!Object.hasOwn(canvases,c.canvas))throw Error('Formato inválido');
      return save({...project,canvas:c.canvas,revision:project.revision+1});
    }
    if(c.type==='newProject') return save({...initial(),revision:project.revision+1});
    if(c.type==='openProject') {
      const p=c.project;
      if(!p||p.version!==1||!Array.isArray(p.media)||!Array.isArray(p.tracks)||!Array.isArray(p.clips)||!Array.isArray(p.captions)) throw Error('Proyecto inválido');
      const mediaRoot=await fsp.realpath(mediaDir);
      const media=[];
      for(const m of p.media) {
        if(!m||typeof m.id!=='string'||typeof m.path!=='string')throw Error('Medio inválido');
        const file=await fsp.realpath(m.path), rel=path.relative(mediaRoot,file);
        if(!rel||rel.startsWith('..'+path.sep)||rel==='..'||path.isAbsolute(rel))throw Error('Medio fuera de la biblioteca local');
        const info=await probe(file);media.push({...m,path:file,...info});
      }
      if(p.tracks.some(t=>!t||typeof t.id!=='string'||!['video','audio'].includes(t.kind))||
        p.clips.some(x=>!x||typeof x.id!=='string'||!p.tracks.some(t=>t.id===x.trackId)||!media.some(m=>m.id===x.mediaId&&x.outMs<=m.durationMs)||![x.startMs,x.inMs,x.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||x.outMs<=x.inMs)||
        p.clips.some(x=>!validSettings(clipDefaults(x),duration(x))||(x.keyframes!=null&&!validFrames(x.keyframes,duration(x))))||
        (p.canvas!=null&&!Object.hasOwn(canvases,p.canvas))||
        (p.titles!=null&&(!Array.isArray(p.titles)||p.titles.some(t=>typeof t.id!=='string'||!validTitle(t))))||
        p.captions.some(x=>!x||typeof x.text!=='string'||!Number.isSafeInteger(x.startMs)||!Number.isSafeInteger(x.endMs)||x.startMs<0||x.endMs<=x.startMs))throw Error('Estructura de proyecto inválida');
      return save({...p,media,revision:project.revision+1});
    }
    if(c.type==='addTrack') {
      if(!['video','audio'].includes(c.kind)) throw Error('Tipo de pista inválido');
      const count=project.tracks.filter(t=>t.kind===c.kind).length+1;
      return save({...project,revision:project.revision+1,tracks:[...project.tracks,{id:randomUUID(),kind:c.kind,name:String(c.name||((c.kind==='video'?'Video':'Audio')+' '+count)).slice(0,80)}]});
    }
    if(c.type==='setTrack') {
      const track=project.tracks.find(t=>t.id===c.trackId);
      if(!track||typeof c.muted!=='boolean'||typeof c.hidden!=='boolean')throw Error('Pista inválida');
      return save({...project,revision:project.revision+1,tracks:project.tracks.map(t=>t.id===track.id?{...t,muted:c.muted,hidden:c.hidden}:t)});
    }
    if(c.type==='title'||c.type==='updateTitle') {
      if(!validTitle(c))throw Error('Título inválido');
      const titles=project.titles||[];
      if(c.type==='updateTitle'&&!titles.some(t=>t.id===c.id))throw Error('Título no encontrado');
      const t={id:c.type==='title'?randomUUID():c.id,text:c.text,startMs:c.startMs,endMs:c.endMs,size:c.size,x:c.x,y:c.y,color:c.color,box:c.box};
      return save({...project,revision:project.revision+1,titles:c.type==='title'?[...titles,t]:titles.map(x=>x.id===t.id?t:x)});
    }
    if(c.type==='deleteTitle')return save({...project,revision:project.revision+1,titles:(project.titles||[]).filter(t=>t.id!==c.id)});
    if(c.type==='caption'||c.type==='updateCaption') {
      if(!Number.isSafeInteger(c.startMs)||!Number.isSafeInteger(c.endMs)||c.startMs<0||c.endMs<=c.startMs||typeof c.text!=='string'||c.text.length>2000) throw Error('Subtítulo inválido');
      if(c.style!=null&&!['classic','bold','highlight'].includes(c.style))throw Error('Estilo inválido');
      const value={id:c.type==='caption'?randomUUID():c.id,startMs:c.startMs,endMs:c.endMs,text:c.text,style:c.style||'classic'};
      if(c.type==='updateCaption'&&!(project.captions||[]).some(x=>x.id===c.id)) throw Error('Subtítulo no encontrado');
      const captions=c.type==='caption'?[...(project.captions||[]),value]:project.captions.map(x=>x.id===c.id?value:x);
      return save({...project,revision:project.revision+1,captions});
    }
    if(c.type==='importSrt') {
      if(typeof c.text!=='string'||c.text.length>500000) throw Error('SRT inválido');
      const time=s=>{const m=/^(\d{2,}):(\d{2}):(\d{2})[,.](\d{3})$/.exec(s);if(!m||+m[2]>59||+m[3]>59)throw Error('Tiempo SRT inválido');return ((+m[1]*60 + +m[2])*60 + +m[3])*1000 + +m[4];};
      const cues=c.text.replace(/^\uFEFF/,'').replace(/\r/g,'').trim().split(/\n\s*\n/).filter(Boolean).map(part=>{
        const lines=part.split('\n');if(/^\d+$/.test(lines[0].trim()))lines.shift();
        const times=lines.shift()?.trim().split(/\s*-->\s*/);if(times?.length!==2)throw Error('SRT inválido');
        const startMs=time(times[0]),endMs=time(times[1]),text=lines.join('\n');
        if(endMs<=startMs||!text||text.length>2000)throw Error('Subtítulo inválido');
        return {id:randomUUID(),startMs,endMs,text};
      });
      if(!cues.length)throw Error('SRT vacío');
      return save({...project,revision:project.revision+1,captions:[...(project.captions||[]),...cues]});
    }
    if(c.type==='setTransform') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||!validFrames(c.keyframes,duration(clip)))throw Error('Transformación inválida');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,keyframes:[...c.keyframes].sort((a,b)=>a.timeMs-b.timeMs)}:x)});
    }
    if(c.type==='setClipSettings') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||!c.settings||typeof c.settings!=='object')throw Error('Clip inválido');
      if(Object.keys(c.settings).some(k=>!Object.hasOwn(clipDefaults(clip),k)))throw Error('Ajuste desconocido');
      const s={...clipDefaults(clip),...c.settings};
      if(!validSettings(s,duration({...clip,...s})))throw Error('Ajustes inválidos o fundidos demasiado largos');
      const settings=Object.fromEntries(Object.keys(clipDefaults(clip)).map(k=>[k,s[k]]));
      const updated={...clip,...settings};
      if(clip.keyframes?.length && speed(clip)!==speed(updated)) {
        const ratio=speed(clip)/speed(updated), limit=duration(updated);
        updated.keyframes=[...new Map(clip.keyframes.map(k=>{const timeMs=Math.min(limit,Math.round(k.timeMs*ratio));return [timeMs,{...k,timeMs}];})).values()];
      }
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===clip.id?updated:x)});
    }
    if(c.type==='duplicate') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||typeof c.newId!=='string'||!c.newId||project.clips.some(x=>x.id===c.newId))throw Error('Duplicado inválido');
      const copy={...clip,id:c.newId,startMs:c.startMs??clip.startMs+duration(clip)};
      if(!Number.isSafeInteger(copy.startMs)||copy.startMs<0)throw Error('Posición inválida');
      const next=await runEngine({type:'addClip',clip:copy});
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='crossfade') {
      const incoming=project.clips.find(x=>x.id===c.clipId);
      const track=project.tracks.find(t=>t.id===incoming?.trackId);
      const previous=incoming&&project.clips.filter(x=>x.trackId===incoming.trackId&&x.startMs<incoming.startMs)
        .sort((a,b)=>b.startMs-a.startMs)[0];
      const ms=c.durationMs;
      if(!incoming||track?.kind!=='video'||!previous||previous.startMs+duration(previous)!==incoming.startMs||
        !Number.isSafeInteger(ms)||ms<100||ms>=duration(previous)||ms>=duration(incoming)||
        ms+Math.max(incoming.fadeOutMs||0,incoming.audioTailMs||0)>duration(incoming))throw Error('Se requieren dos clips consecutivos y un fundido válido');
      const clips=project.clips.map(x=>{
        if(x.id===previous.id)return {...x,fadeOutMs:0,audioTailMs:ms,fadeInMs:Math.min(x.fadeInMs||0,duration(x)-ms)};
        if(x.trackId===incoming.trackId&&x.startMs>=incoming.startMs)
          return {...x,startMs:x.startMs-ms,...(x.id===incoming.id?{fadeInMs:ms}:{})};
        return x;
      });
      return save({...project,clips,revision:project.revision+1});
    }
    if(c.type==='rippleDelete') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip)throw Error('Clip no encontrado');
      const end=clip.startMs+duration(clip);
      const next=await runEngine({type:'delete',clipId:clip.id});
      next.clips=next.clips.map(x=>x.trackId===clip.trackId&&x.startMs>=end?{...x,startMs:x.startMs-duration(clip)}:x);
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='deleteCaption') return save({...project,revision:project.revision+1,captions:(project.captions||[]).filter(x=>x.id!==c.id)});
    if(!['inspect','split','move','trim','delete','addClip'].includes(c.type)) throw Error('Comando desconocido');
    if(['addClip','move','trim'].includes(c.type)) {
      if(c.type==='trim'&&c.startMs!=null&&(!Number.isSafeInteger(c.startMs)||c.startMs<0))throw Error('Posición inválida');
      const existing=project.clips.find(x=>x.id===c.clipId);
      const clip=c.type==='addClip'?c.clip:existing&&{...existing,...(c.type==='move'?{trackId:c.trackId,startMs:c.startMs}:{inMs:c.inMs,outMs:c.outMs})};
      const medium=project.media.find(x=>x.id===clip?.mediaId), track=project.tracks.find(x=>x.id===clip?.trackId);
      if(!clip||!medium||!track||![clip.startMs,clip.inMs,clip.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||clip.outMs<=clip.inMs||clip.outMs>medium.durationMs||(track.kind==='video'&&!medium.hasVideo)||(track.kind==='audio'&&!medium.hasAudio)||(c.type!=='trim'&&(!validSettings(clipDefaults(clip),duration(clip))||(clip.keyframes!=null&&!validFrames(clip.keyframes,duration(clip)))))) throw Error('Clip, pista o duración inválidos');
    }
    let engineCommand=c, splitSource;
    if(c.type==='split') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||!Number.isSafeInteger(c.atMs)||c.atMs<=clip.startMs||c.atMs>=clip.startMs+duration(clip))throw Error('División inválida');
      splitSource=Math.round((c.atMs-clip.startMs)*speed(clip));
      if(splitSource<=0||splitSource>=clip.outMs-clip.inMs)throw Error('División fuera del origen');
      engineCommand={...c,atMs:clip.startMs+splitSource};
    }
    const next=await runEngine(engineCommand);
    if(c.type==='inspect') return project;
    if(!next) throw Error('Respuesta inválida del motor');
    if(c.type==='split') {
      const original=project.clips.find(x=>x.id===c.clipId);
      if(original) {
        const cut=c.atMs-original.startMs,len=duration(original);
        const left=next.clips.find(x=>x.id===c.clipId),right=next.clips.find(x=>x.id===c.newId);
        right.startMs=c.atMs;
        left.fadeInMs=Math.min(original.fadeInMs||0,duration(left));left.fadeOutMs=0;
        left.audioTailMs=0;
        right.fadeInMs=0;right.fadeOutMs=Math.min(original.fadeOutMs||0,duration(right));
        right.audioTailMs=Math.min(original.audioTailMs||0,duration(right));
        if(original.keyframes?.length) {
        if(left)left.keyframes=sliceFrames(original.keyframes,0,cut);
        if(right)right.keyframes=sliceFrames(original.keyframes,cut,len);
        }
      }
    }
    if(c.type==='trim') {
      const original=project.clips.find(x=>x.id===c.clipId),trimmed=next.clips.find(x=>x.id===c.clipId);
      if(original&&trimmed) {
        const len=duration(trimmed);
        if(c.startMs!=null)trimmed.startMs=c.startMs;
        if(original.keyframes?.length)trimmed.keyframes=[...new Map(sliceFrames(original.keyframes,(c.inMs-original.inMs)/speed(original),(c.outMs-original.inMs)/speed(original)).map(k=>{
          const timeMs=Math.max(0,Math.min(len,Math.round(k.timeMs)));return [timeMs,{...k,timeMs}];
        })).values()];
        trimmed.fadeInMs=Math.min(original.fadeInMs||0,len);
        trimmed.fadeOutMs=Math.min(original.fadeOutMs||0,len-trimmed.fadeInMs);
        trimmed.audioTailMs=Math.min(original.audioTailMs||0,len-trimmed.fadeInMs);
      }
    }
    return save({...next,revision:project.revision+1});
  });
}
async function probe(file) {
  const {stdout}=await exec(process.env.FFPROBE || 'ffprobe',['-v','error','-show_format','-show_streams','-of','json',file],{maxBuffer:8*1024*1024,windowsHide:true});
  const p=JSON.parse(stdout), v=p.streams.find(s=>s.codec_type==='video'), a=p.streams.find(s=>s.codec_type==='audio');
  const hasImage=['.png','.jpg','.jpeg','.webp'].includes(path.extname(file).toLowerCase())&&!!v;
  const durationMs=hasImage?3600000:Math.round(Number(p.format.duration||v?.duration||a?.duration)*1000);
  if(!Number.isFinite(durationMs)||durationMs<=0||(!v&&!a)) throw Error('Archivo multimedia inválido');
  return {durationMs,width:v?.width||0,height:v?.height||0,hasAudio:!!a,hasVideo:!!v,hasImage};
}
async function importMedia(req,name) {
  const id=randomUUID(), ext=path.extname(name).toLowerCase();
  if(!['.mp4','.mov','.mkv','.webm','.avi','.mp3','.wav','.m4a','.aac','.ogg','.png','.jpg','.jpeg','.webp'].includes(ext)) throw Error('Formato no permitido');
  const file=path.join(mediaDir,id+ext);
  const out=fs.createWriteStream(file,{flags:'wx'}); let size=0;
  try {for await(const chunk of req) {size+=chunk.length; if(size>2*1024**3) throw Error('Archivo demasiado grande'); if(!out.write(chunk)) await new Promise(r=>out.once('drain',r));} await new Promise((r,j)=>out.end(e=>e?j(e):r())); const info=await probe(file);
    return await serial(async()=>{const item={id,name:path.basename(name),path:file,...info}; await save({...project,revision:project.revision+1,media:[...project.media,item]}); return item;});
  } catch(e) {out.destroy(); await fsp.rm(file,{force:true}).catch(()=>{}); throw e;}
}
function json(res,status,obj) {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
async function body(req) {let s='';for await(const chunk of req){s+=chunk;if(s.length>1024*1024) throw Error('Solicitud demasiado grande');}return JSON.parse(s||'{}');}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav','.mov':'video/quicktime'};
function serveFile(req,res,file) {
  const st=fs.statSync(file);const headers={'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
  const range=req.headers.range;
  if(range) {const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(!m){res.writeHead(416);return res.end();}const start=+m[1],end=m[2]?Math.min(+m[2],st.size-1):st.size-1;if(start>end||start>=st.size){res.writeHead(416);return res.end();}res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+st.size,'Content-Length':end-start+1});fs.createReadStream(file,{start,end}).pipe(res);}
  else {res.writeHead(200,{...headers,'Content-Length':st.size});fs.createReadStream(file).pipe(res);}
}
const jobs=new Map();
const waveformJobs=new Map();
async function waveform(m) {
  if(!m.hasAudio)throw Error('El medio no contiene audio');
  const dir=path.join(data,'waveforms');await fsp.mkdir(dir,{recursive:true});
  const file=path.join(dir,createHash('sha256').update(m.id).digest('hex')+'.json');
  try{return JSON.parse(await fsp.readFile(file,'utf8'));}catch{}
  if(waveformJobs.has(m.id))return waveformJobs.get(m.id);
  const task=new Promise((resolve,reject)=>{
    const bins=Array(1024).fill(0),samples=Math.max(1,Math.round(m.durationMs*8));
    const child=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-i',m.path,'-vn','-ac','1','-ar','8000','-f','s16le','pipe:1'],{windowsHide:true});
    let count=0,carry=Buffer.alloc(0),error='';
    child.stdout.on('data',chunk=>{
      const b=carry.length?Buffer.concat([carry,chunk]):chunk;
      const end=b.length-b.length%2;
      for(let i=0;i<end;i+=2){const bin=Math.min(1023,Math.floor(count++*1024/samples));bins[bin]=Math.max(bins[bin],Math.abs(b.readInt16LE(i))/32768);}
      carry=b.subarray(end);
    });
    child.stderr.on('data',d=>{error=(error+d).slice(-1000);});
    child.on('error',reject);
    child.on('close',code=>code===0?resolve(bins):reject(Error(error||'No se pudo analizar el audio')));
  }).then(async bins=>{await fsp.writeFile(file,JSON.stringify(bins));return bins;});
  waveformJobs.set(m.id,task);
  try{return await task;}finally{waveformJobs.delete(m.id);}
}
function curve(frames,key,start,otherwise) {
  if(!frames?.length)return String(otherwise);
  const f=[...frames].sort((a,b)=>a.timeMs-b.timeMs);
  let expr=String(f.at(-1)[key]);
  for(let i=f.length-2;i>=0;i--) {
    const a=f[i],b=f[i+1],ta=start+a.timeMs/1000,tb=start+b.timeMs/1000;
    if(tb<=ta)continue;
    expr='if(lt(t,'+tb+'),('+a[key]+'+('+b[key]+'-('+a[key]+'))*(t-'+ta+')/('+(tb-ta)+')),'+expr+')';
  }
  return 'if(lt(t,'+(start+f[0].timeMs/1000)+'),'+f[0][key]+','+expr+')';
}
async function exportVideo(options={}) {
  if(!project.clips.length) throw Error('No hay clips para exportar');
  const {resolution=1080,fps=30,quality='balanced'}=options;
  if(![720,1080,2160].includes(resolution)||![24,30,60].includes(fps)||!['small','balanced','high'].includes(quality))throw Error('Ajustes de exportación inválidos');
  const snapshot=structuredClone(project), id=randomUUID(), dir=path.join(data,'exports');await fsp.mkdir(dir,{recursive:true});
  const output=path.join(dir,id+'.mp4'), args=['-hide_banner','-y'];
  const filters=[], videos=[],audios=[];let n=0, totalDuration=0;
  const canvas=canvases[snapshot.canvas]||canvases.vertical;
  const width=Math.round(canvas.width*resolution/1080),height=Math.round(canvas.height*resolution/1080);
  const ordered=[...snapshot.clips].sort((a,b)=>snapshot.tracks.findIndex(t=>t.id===a.trackId)-snapshot.tracks.findIndex(t=>t.id===b.trackId)||a.startMs-b.startMs);
  for(const clip of ordered) {
    const m=snapshot.media.find(x=>x.id===clip.mediaId);if(!m) throw Error('Medio ausente');
    const track=snapshot.tracks.find(t=>t.id===clip.trackId);
    const settings=clipDefaults(clip),len=duration(clip);if(len<=0) continue;
    const start=clip.startMs/1000, end=(clip.startMs+len)/1000;totalDuration=Math.max(totalDuration,end);
    if(track?.hidden)continue;
    if(m.hasImage)args.push('-loop','1','-framerate','30');
    args.push('-ss',String(clip.inMs/1000),'-t',String((clip.outMs-clip.inMs)/1000),'-i',m.path);
    const fadeIn=settings.fadeInMs/1000,fadeOut=settings.fadeOutMs/1000;
    if(m.hasVideo && track?.kind==='video') {
      let vf='['+n+':v]setpts=(PTS-STARTPTS)/'+speed(clip)+(m.hasImage?',format=rgba':'');
      if(settings.keyColor!=='none')vf+=',format=yuva420p,chromakey='+(settings.keyColor==='green'?'0x00ff00':'0x0000ff')+':'+settings.keySimilarity/100+':'+settings.keyBlend/100;
      if(settings.fit==='cover')vf+=',scale='+width+':'+height+':force_original_aspect_ratio=increase,crop='+width+':'+height;
      else vf+=',scale='+width+':'+height+':force_original_aspect_ratio=decrease,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2'+(m.hasImage||settings.keyColor!=='none'?':color=black@0':'');
      vf+=',setsar=1';
      const look=looks[settings.look]?.ffmpeg;if(look)vf+=','+look;
      vf+=',format=yuva420p';
      if(fadeIn)vf+=',fade=t=in:st=0:d='+fadeIn+':alpha=1';
      if(fadeOut)vf+=',fade=t=out:st='+Math.max(0,len/1000-fadeOut)+':d='+fadeOut+':alpha=1';
      vf+=',setpts=PTS+'+start+'/TB';
      if(clip.keyframes?.length) {const s=curve(clip.keyframes,'scale',start,1);vf+=",scale=w='max(2,trunc("+width+"*("+s+")/2)*2)':h='max(2,trunc("+height+"*("+s+")/2)*2)':eval=frame";}
      filters.push(vf+'[v'+n+']');videos.push({n,start,end,keyframes:clip.keyframes});
    }
    if(m.hasAudio&&!settings.muted&&!track?.muted&&settings.volumePct>0) {
      let af='['+n+':a]aresample=48000,asetpts=PTS-STARTPTS',rate=speed(clip);
      while(rate>2){af+=',atempo=2';rate/=2;}
      while(rate<0.5){af+=',atempo=0.5';rate/=0.5;}
      if(rate!==1)af+=',atempo='+rate;
      af+=',volume='+settings.volumePct/100;
      if(fadeIn)af+=',afade=t=in:st=0:d='+fadeIn;
      const audioOut=Math.max(fadeOut,settings.audioTailMs/1000);
      if(audioOut)af+=',afade=t=out:st='+Math.max(0,len/1000-audioOut)+':d='+audioOut;
      filters.push(af+',adelay='+Math.round(start*1000)+'|'+Math.round(start*1000)+'[a'+n+']');audios.push('a'+n);
    }
    n++;
  }
  if(!videos.length) throw Error('Se requiere al menos un clip de video');
  for(const text of [...(snapshot.captions||[]),...(snapshot.titles||[])])totalDuration=Math.max(totalDuration,text.endMs/1000);
  filters.unshift('color=c=black:s='+width+'x'+height+':r='+fps+':d='+totalDuration+'[base]');
  let last='base';for(const v of videos){const next='o'+v.n;let pos='';
    if(v.keyframes?.length) {const x=curve(v.keyframes,'x',v.start,0),y=curve(v.keyframes,'y',v.start,0);pos="x='(W-w)/2+W*("+x+")':y='(H-h)/2+H*("+y+")':";}
    filters.push('['+last+'][v'+v.n+']overlay='+pos+'enable=between(t\\,'+v.start+'\\,'+v.end+'):eof_action=pass['+next+']');last=next;}
  if(snapshot.captions?.length||snapshot.titles?.length) {
    const fonts=[process.env.BLOODCUT_FONT,path.join(root,'assets','fonts','IBMPlexSans-Variable.ttf'),process.env.WINDIR&&path.join(process.env.WINDIR,'Fonts','arial.ttf'),'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'].filter(Boolean);
    const font=fonts.find(f=>fs.existsSync(f));if(!font) throw Error('Define BLOODCUT_FONT con una fuente TTF para exportar subtítulos');
    await fsp.copyFile(font,path.join(dir,'font-'+id+'.ttf'));
    let titleIndex=0;
    for(const t of snapshot.titles||[]) {
      const name='title-'+id+'-'+titleIndex+'.txt',next='titleout'+titleIndex++;
      await fsp.writeFile(path.join(dir,name),t.text,'utf8');
      const size=Math.round(t.size*width/1080);
      filters.push('['+last+']drawtext=fontfile=font-'+id+'.ttf:textfile='+name+':expansion=none:fontsize='+size+':fontcolor='+titleColors[t.color]+':box='+(t.box?1:0)+':boxcolor=black@0.65:boxborderw=12:x=w*'+t.x+'-tw/2:y=h*'+t.y+'-th/2:enable=between(t\\,'+(t.startMs/1000)+'\\,'+(t.endMs/1000)+')['+next+']');last=next;
    }
    let k=0;
    for(const c of snapshot.captions) {
      if(!Number.isSafeInteger(c.startMs)||!Number.isSafeInteger(c.endMs)||typeof c.text!=='string') continue;
      const name='caption-'+id+'-'+k+'.txt'; await fsp.writeFile(path.join(dir,name),c.text,'utf8');
      const next='captionout'+k++;
      const size=Math.round((c.style==='bold'?76:60)*resolution/1080),color=c.style==='highlight'?'yellow':'white',box=c.style==='highlight'?'black@0.8':'black@0.65';
      filters.push('['+last+']drawtext=fontfile=font-'+id+'.ttf:textfile='+name+':expansion=none:fontsize='+size+':fontcolor='+color+':box=1:boxcolor='+box+':boxborderw='+Math.round(16*resolution/1080)+':x=(w-tw)/2:y=h-th-'+Math.round(150*resolution/1080)+':enable=between(t\\,'+(c.startMs/1000)+'\\,'+(c.endMs/1000)+')['+next+']');last=next;
    }
  }
  args.push('-filter_complex',filters.join(';'),'-map','['+last+']');
  if(audios.length) { // Audio mixing needs to be in the same filter graph.
    filters.push(audios.map(a=>'['+a+']').join('')+'amix=inputs='+audios.length+':duration=longest:normalize=0[aout]');
    args[args.indexOf('-filter_complex')+1]=filters.join(';');args.push('-map','[aout]','-c:a','aac');
  }
  args.push('-t',String(totalDuration),'-r',String(fps),'-c:v','libx264','-preset','veryfast','-crf',String({small:28,balanced:23,high:18}[quality]),'-pix_fmt','yuv420p','-movflags','+faststart','-progress','pipe:1',output);
  const child=spawn(process.env.FFMPEG||'ffmpeg',args,{windowsHide:true,cwd:dir});const job={id,status:'running',progress:0,output,child};jobs.set(id,job);
  child.stdout.on('data',d=>{for(const match of d.toString().matchAll(/out_time_us=(\d+)/g)) job.progress=Math.min(.99,+match[1]/1e6/totalDuration);});
  let err='';child.stderr.on('data',d=>{err=(err+d).slice(-4000);});
  child.on('error',e=>{job.status='failed';job.error=e.message;});
  child.on('close',code=>{if(job.status==='cancelled')return;job.status=code===0?'complete':'failed';job.progress=code===0?1:job.progress;if(code)job.error=err;});
  return {id,status:job.status};
}
function publicJob(j){return j&&{id:j.id,status:j.status,progress:j.progress,error:j.error,download:j.status==='complete'?'/api/export/'+j.id:null};}
const server=http.createServer(async(req,res)=>{
  try {
    const host=req.headers.host||''; if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)) return json(res,403,{error:'Host inválido'});
    const origin=req.headers.origin;if(origin&&!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(origin)) return json(res,403,{error:'Origen inválido'});
    const u=new URL(req.url,'http://127.0.0.1:'+port), p=u.pathname;
    if(p==='/api/session'&&req.method==='GET') return json(res,200,{token});
    if(p.startsWith('/api/') && req.headers['x-bloodcut-token']!==token && !p.startsWith('/api/media/') && !p.startsWith('/api/thumbnail/') && !p.startsWith('/api/export/')) return json(res,403,{error:'Acceso denegado'});
    if(p==='/api/state'&&req.method==='GET') return json(res,200,project);
    if(p==='/api/captions.srt'&&req.method==='GET') {
      const stamp=n=>{const ms=n%1000,s=Math.floor(n/1000)%60,m=Math.floor(n/60000)%60,h=Math.floor(n/3600000);return [h,m,s].map(x=>String(x).padStart(2,'0')).join(':')+','+String(ms).padStart(3,'0');};
      const srt=(project.captions||[]).map((c,i)=>(i+1)+'\n'+stamp(c.startMs)+' --> '+stamp(c.endMs)+'\n'+c.text+'\n').join('\n');
      res.writeHead(200,{'Content-Type':'application/x-subrip; charset=utf-8','Content-Disposition':'attachment; filename="bloodcut.srt"'});return res.end(srt);
    }
    if(p==='/api/command'&&req.method==='POST') return json(res,200,await command(await body(req)));
    if(p==='/api/import'&&req.method==='POST') return json(res,200,await importMedia(req,u.searchParams.get('name')||''));
    if(p.startsWith('/api/media/')&&req.method==='GET') {const m=project.media.find(x=>x.id===p.split('/').pop());if(!m) return json(res,404,{error:'Medio no encontrado'});return serveFile(req,res,m.path);}
    if(p.startsWith('/api/thumbnail/')&&req.method==='GET') {
      const m=project.media.find(x=>x.id===p.split('/').pop());if(!m?.hasVideo)return json(res,404,{error:'Miniatura no disponible'});
      const dir=path.join(data,'thumbnails');await fsp.mkdir(dir,{recursive:true});
      const key=createHash('sha256').update(String(m.id)).digest('hex'),file=path.join(dir,key+'.jpg');
      if(!fs.existsSync(file)) {
        const tmp=path.join(dir,key+'-'+randomUUID()+'.jpg');
        try {await exec(process.env.FFMPEG||'ffmpeg',['-v','error',...(m.hasImage?[]:['-ss',String(Math.min(1,m.durationMs/3000))]),'-i',m.path,'-frames:v','1','-vf','scale=160:-2','-y',tmp],{windowsHide:true});await fsp.rename(tmp,file).catch(async()=>fsp.rm(tmp,{force:true}));}
        catch(e){await fsp.rm(tmp,{force:true});throw e;}
      }
      const st=fs.statSync(file);res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':st.size});return fs.createReadStream(file).pipe(res);
    }
    if(p.startsWith('/api/waveform/')&&req.method==='GET') {
      const m=project.media.find(x=>x.id===p.split('/').pop());
      if(!m)return json(res,404,{error:'Medio no encontrado'});
      return json(res,200,await waveform(m));
    }
    if(p==='/api/export'&&req.method==='POST') return json(res,200,await exportVideo(await body(req)));
    if(p.startsWith('/api/jobs/')&&req.method==='GET') {const j=jobs.get(p.split('/').pop());return json(res,j?200:404,publicJob(j)||{});}
    if(p.startsWith('/api/cancel/')&&req.method==='POST') {const j=jobs.get(p.split('/').pop());if(!j)return json(res,404,{});j.status='cancelled';j.child.kill();return json(res,200,publicJob(j));}
    if(p.startsWith('/api/export/')&&req.method==='GET') {const j=jobs.get(p.split('/').pop());if(j?.status!=='complete')return json(res,404,{});return serveFile(req,res,j.output);}
    const base=p.startsWith('/assets/')?path.join(root,'assets'):path.join(root,'public');const rel=p.startsWith('/assets/')?p.slice(8):p==='/'?'index.html':p.slice(1);
    const f=path.resolve(base,decodeURIComponent(rel));if(!f.startsWith(base+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return json(res,404,{error:'No encontrado'});return serveFile(req,res,f);
  } catch(e) {if(!res.headersSent) json(res,400,{error:e.message});else res.destroy();}
});
server.listen(port,'127.0.0.1',()=>{
  fs.writeFileSync(path.join(data,'server.pid'),String(process.pid));
  console.error('BloodCut http://127.0.0.1:'+port);
});
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{server.close();for(const j of jobs.values())if(j.status==='running')j.child.kill();process.exit(0);});
