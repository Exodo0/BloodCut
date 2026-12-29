import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec = promisify(execFile);
const root = path.dirname(fileURLToPath(import.meta.url));
const data = path.resolve(process.env.BLOODCUT_DATA || path.join(root,'.bloodcut'));
const mediaDir = path.join(data,'media');
const projectFile = path.join(data,'project.json');
const port = Number(process.env.BLOODCUT_PORT || 4317);
const token = randomBytes(32).toString('hex');
const initial = () => ({version:1,revision:0,media:[],tracks:[{id:'video-1',kind:'video',name:'Video 1'},{id:'audio-1',kind:'audio',name:'Audio 1'}],clips:[],captions:[]});
await fsp.mkdir(mediaDir,{recursive:true});
let project;
try { project = JSON.parse(await fsp.readFile(projectFile,'utf8')); } catch(e) { if(e.code!=='ENOENT') throw e; project=initial(); }
const history=[];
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
  if(remember) {history.push(project); if(history.length>100) history.shift();}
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
    if(c.type==='undo') {if(!history.length) throw Error('No hay cambios para deshacer'); const prev=history.pop(); return save({...prev,revision:project.revision+1},false);}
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
        p.clips.some(x=>!x||typeof x.id!=='string'||!p.tracks.some(t=>t.id===x.trackId)||!media.some(m=>m.id===x.mediaId&&x.outMs<=m.durationMs)||![x.startMs,x.inMs,x.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||x.outMs<=x.inMs||(x.keyframes!=null&&!validFrames(x.keyframes,x.outMs-x.inMs)))||
        p.captions.some(x=>!x||typeof x.text!=='string'||!Number.isSafeInteger(x.startMs)||!Number.isSafeInteger(x.endMs)||x.startMs<0||x.endMs<=x.startMs))throw Error('Estructura de proyecto inválida');
      return save({...p,media,revision:project.revision+1});
    }
    if(c.type==='addTrack') {
      if(!['video','audio'].includes(c.kind)) throw Error('Tipo de pista inválido');
      const count=project.tracks.filter(t=>t.kind===c.kind).length+1;
      return save({...project,revision:project.revision+1,tracks:[...project.tracks,{id:randomUUID(),kind:c.kind,name:String(c.name||((c.kind==='video'?'Video':'Audio')+' '+count)).slice(0,80)}]});
    }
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
      if(!clip||!validFrames(c.keyframes,clip.outMs-clip.inMs))throw Error('Transformación inválida');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,keyframes:[...c.keyframes].sort((a,b)=>a.timeMs-b.timeMs)}:x)});
    }
    if(c.type==='deleteCaption') return save({...project,revision:project.revision+1,captions:(project.captions||[]).filter(x=>x.id!==c.id)});
    if(!['inspect','split','move','trim','delete','addClip'].includes(c.type)) throw Error('Comando desconocido');
    if(['addClip','move','trim'].includes(c.type)) {
      const existing=project.clips.find(x=>x.id===c.clipId);
      const clip=c.type==='addClip'?c.clip:existing&&{...existing,...(c.type==='move'?{trackId:c.trackId,startMs:c.startMs}:{inMs:c.inMs,outMs:c.outMs})};
      const medium=project.media.find(x=>x.id===clip?.mediaId), track=project.tracks.find(x=>x.id===clip?.trackId);
      if(!clip||!medium||!track||![clip.startMs,clip.inMs,clip.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||clip.outMs<=clip.inMs||clip.outMs>medium.durationMs||(track.kind==='video'&&!medium.hasVideo)||(track.kind==='audio'&&!medium.hasAudio)||(clip.keyframes!=null&&!validFrames(clip.keyframes,clip.outMs-clip.inMs))) throw Error('Clip, pista o duración inválidos');
    }
    const next=await runEngine(c);
    if(c.type==='inspect') return project;
    if(!next) throw Error('Respuesta inválida del motor');
    if(c.type==='split') {
      const original=project.clips.find(x=>x.id===c.clipId);
      if(original?.keyframes?.length) {
        const cut=c.atMs-original.startMs,len=original.outMs-original.inMs;
        const left=next.clips.find(x=>x.id===c.clipId),right=next.clips.find(x=>x.id===c.newId);
        if(left)left.keyframes=sliceFrames(original.keyframes,0,cut);
        if(right)right.keyframes=sliceFrames(original.keyframes,cut,len);
      }
    }
    if(c.type==='trim') {
      const original=project.clips.find(x=>x.id===c.clipId),trimmed=next.clips.find(x=>x.id===c.clipId);
      if(original?.keyframes?.length&&trimmed)trimmed.keyframes=sliceFrames(original.keyframes,c.inMs-original.inMs,c.outMs-original.inMs);
    }
    return save({...next,revision:project.revision+1});
  });
}
async function probe(file) {
  const {stdout}=await exec(process.env.FFPROBE || 'ffprobe',['-v','error','-show_format','-show_streams','-of','json',file],{maxBuffer:8*1024*1024,windowsHide:true});
  const p=JSON.parse(stdout), v=p.streams.find(s=>s.codec_type==='video'), a=p.streams.find(s=>s.codec_type==='audio');
  const durationMs=Math.round(Number(p.format.duration||v?.duration||a?.duration)*1000);
  if(!Number.isFinite(durationMs)||durationMs<=0||(!v&&!a)) throw Error('Archivo multimedia inválido');
  return {durationMs,width:v?.width||0,height:v?.height||0,hasAudio:!!a,hasVideo:!!v};
}
async function importMedia(req,name) {
  const id=randomUUID(), ext=path.extname(name).toLowerCase();
  if(!['.mp4','.mov','.mkv','.webm','.avi','.mp3','.wav','.m4a','.aac','.ogg'].includes(ext)) throw Error('Formato no permitido');
  const file=path.join(mediaDir,id+ext);
  const out=fs.createWriteStream(file,{flags:'wx'}); let size=0;
  try {for await(const chunk of req) {size+=chunk.length; if(size>2*1024**3) throw Error('Archivo demasiado grande'); if(!out.write(chunk)) await new Promise(r=>out.once('drain',r));} await new Promise((r,j)=>out.end(e=>e?j(e):r())); const info=await probe(file);
    return await serial(async()=>{const item={id,name:path.basename(name),path:file,...info}; await save({...project,revision:project.revision+1,media:[...project.media,item]}); return item;});
  } catch(e) {out.destroy(); await fsp.rm(file,{force:true}).catch(()=>{}); throw e;}
}
function json(res,status,obj) {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
async function body(req) {let s='';for await(const chunk of req){s+=chunk;if(s.length>1024*1024) throw Error('Solicitud demasiado grande');}return JSON.parse(s||'{}');}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav','.mov':'video/quicktime'};
function serveFile(req,res,file) {
  const st=fs.statSync(file);const headers={'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
  const range=req.headers.range;
  if(range) {const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(!m){res.writeHead(416);return res.end();}const start=+m[1],end=m[2]?Math.min(+m[2],st.size-1):st.size-1;if(start>end||start>=st.size){res.writeHead(416);return res.end();}res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+st.size,'Content-Length':end-start+1});fs.createReadStream(file,{start,end}).pipe(res);}
  else {res.writeHead(200,{...headers,'Content-Length':st.size});fs.createReadStream(file).pipe(res);}
}
const jobs=new Map();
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
async function exportVideo() {
  if(!project.clips.length) throw Error('No hay clips para exportar');
  const snapshot=structuredClone(project), id=randomUUID(), dir=path.join(data,'exports');await fsp.mkdir(dir,{recursive:true});
  const output=path.join(dir,id+'.mp4'), args=['-hide_banner','-y'];
  const filters=[], videos=[],audios=[];let n=0, duration=0;
  const ordered=[...snapshot.clips].sort((a,b)=>snapshot.tracks.findIndex(t=>t.id===a.trackId)-snapshot.tracks.findIndex(t=>t.id===b.trackId)||a.startMs-b.startMs);
  for(const clip of ordered) {
    const m=snapshot.media.find(x=>x.id===clip.mediaId);if(!m) throw Error('Medio ausente');
    const len=clip.outMs-clip.inMs;if(len<=0) continue;
    const start=clip.startMs/1000, end=(clip.startMs+len)/1000;duration=Math.max(duration,end);
    args.push('-ss',String(clip.inMs/1000),'-t',String(len/1000),'-i',m.path);
    const track=snapshot.tracks.find(t=>t.id===clip.trackId);
    if(m.hasVideo && track?.kind==='video') {
      let vf='['+n+':v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1,setpts=PTS-STARTPTS+'+start+'/TB';
      if(clip.keyframes?.length) {const s=curve(clip.keyframes,'scale',start,1);vf+=",scale=w='max(2,trunc(1080*("+s+")/2)*2)':h='max(2,trunc(1920*("+s+")/2)*2)':eval=frame";}
      filters.push(vf+'[v'+n+']');videos.push({n,start,end,keyframes:clip.keyframes});
    }
    if(m.hasAudio) {filters.push('['+n+':a]aresample=48000,asetpts=PTS-STARTPTS,adelay='+Math.round(start*1000)+'|'+Math.round(start*1000)+'[a'+n+']');audios.push('a'+n);}
    n++;
  }
  if(!videos.length) throw Error('Se requiere al menos un clip de video');
  filters.unshift('color=c=black:s=1080x1920:r=30:d='+duration+'[base]');
  let last='base';for(const v of videos){const next='o'+v.n;let pos='';
    if(v.keyframes?.length) {const x=curve(v.keyframes,'x',v.start,0),y=curve(v.keyframes,'y',v.start,0);pos="x='(W-w)/2+W*("+x+")':y='(H-h)/2+H*("+y+")':";}
    filters.push('['+last+'][v'+v.n+']overlay='+pos+'enable=between(t\\,'+v.start+'\\,'+v.end+'):eof_action=pass['+next+']');last=next;}
  if(snapshot.captions?.length) {
    const fonts=[process.env.BLOODCUT_FONT,process.env.WINDIR&&path.join(process.env.WINDIR,'Fonts','arial.ttf'),'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'].filter(Boolean);
    const font=fonts.find(f=>fs.existsSync(f));if(!font) throw Error('Define BLOODCUT_FONT con una fuente TTF para exportar subtítulos');
    await fsp.copyFile(font,path.join(dir,'font-'+id+'.ttf'));
    let k=0;
    for(const c of snapshot.captions) {
      if(!Number.isSafeInteger(c.startMs)||!Number.isSafeInteger(c.endMs)||typeof c.text!=='string') continue;
      const name='caption-'+id+'-'+k+'.txt'; await fsp.writeFile(path.join(dir,name),c.text,'utf8');
      const next='captionout'+k++;
      const size=c.style==='bold'?76:60,color=c.style==='highlight'?'yellow':'white',box=c.style==='highlight'?'black@0.8':'black@0.65';
      filters.push('['+last+']drawtext=fontfile=font-'+id+'.ttf:textfile='+name+':expansion=none:fontsize='+size+':fontcolor='+color+':box=1:boxcolor='+box+':boxborderw=16:x=(w-tw)/2:y=h-th-150:enable=between(t\\,'+(c.startMs/1000)+'\\,'+(c.endMs/1000)+')['+next+']');last=next;
    }
  }
  args.push('-filter_complex',filters.join(';'),'-map','['+last+']');
  if(audios.length) { // Audio mixing needs to be in the same filter graph.
    filters.push(audios.map(a=>'['+a+']').join('')+'amix=inputs='+audios.length+':duration=longest:normalize=0[aout]');
    args[args.indexOf('-filter_complex')+1]=filters.join(';');args.push('-map','[aout]','-c:a','aac');
  }
  args.push('-t',String(duration),'-r','30','-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','-progress','pipe:1',output);
  const child=spawn(process.env.FFMPEG||'ffmpeg',args,{windowsHide:true,cwd:dir});const job={id,status:'running',progress:0,output,child};jobs.set(id,job);
  child.stdout.on('data',d=>{for(const match of d.toString().matchAll(/out_time_us=(\d+)/g)) job.progress=Math.min(.99,+match[1]/1e6/duration);});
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
        try {await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String(Math.min(1,m.durationMs/3000)),'-i',m.path,'-frames:v','1','-vf','scale=160:-2','-y',tmp],{windowsHide:true});await fsp.rename(tmp,file).catch(async()=>fsp.rm(tmp,{force:true}));}
        catch(e){await fsp.rm(tmp,{force:true});throw e;}
      }
      const st=fs.statSync(file);res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':st.size});return fs.createReadStream(file).pipe(res);
    }
    if(p==='/api/export'&&req.method==='POST') return json(res,200,await exportVideo());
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
