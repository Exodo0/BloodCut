import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const profiles={540:{long:960,short:540},720:{long:1280,short:720}};
export function proxyProfile(value=540) {
  const p=Number(value);if(!Object.hasOwn(profiles,p))throw Error('Perfil de proxy inválido');return p;
}
export function createProxyCache({directory,getMedia,jobs}) {
  const byKey=new Map(),queue=[];let running=false;
  const eligible=m=>!!m?.hasVideo&&!m.hasImage&&!m.hasAlpha;
  async function entry(m,profile) {
    const stat=await fs.stat(m.path);
    const key=createHash('sha256').update(JSON.stringify(['proxy-v2',m.path,stat.size,stat.mtimeMs,profile])).digest('hex');
    return {key,file:path.join(directory,key+'.mp4')};
  }
  async function status(m,profile) {
    const item={mediaId:m.id,eligible:eligible(m),auto:eligible(m)&&(Math.max(m.width,m.height)>1280||Math.min(m.width,m.height)>720||(m.fps||0)>40),status:'missing'};
    if(!item.eligible)return {...item,status:'unavailable'};
    try {
      const {key,file}=await entry(m,profile);
      try {const stat=await fs.stat(file);if(stat.size>0)return {...item,status:'ready',bytes:stat.size};}catch{}
      const job=byKey.get(key);if(job)return {...item,status:job.status,jobId:job.id,progress:job.progress,error:job.error};
    }catch(e){return {...item,status:'unavailable',error:e.message};}
    return item;
  }
  async function pump() {
    if(running)return;running=true;
    try {
      while(queue.length) {
        const item=queue.shift(),{job,media,file,profile}=item;if(job.status!=='queued')continue;
        job.status='running';const temp=file+'.'+job.id+'.tmp.mp4';
        try {
          await fs.mkdir(directory,{recursive:true});
          const {stdout}=await exec(process.env.FFPROBE||'ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=pix_fmt:stream_tags=alpha_mode','-of','json',media.path],{windowsHide:true});
          const stream=JSON.parse(stdout).streams?.[0];
          if(!stream||/^(yuva|rgba|argb|bgra|abgr|gbrap|ayuv|ya)/i.test(stream.pix_fmt||'')||stream.tags?.alpha_mode==='1')throw Error('El medio tiene transparencia o carece de video. Usa el original.');
          if(job.status==='cancelled')continue;
          const {long,short}=profiles[profile];
          const scale=`scale=w='min(iw,if(gte(iw,ih),${long},${short}))':h='min(ih,if(gte(iw,ih),${short},${long}))':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1`;
          await new Promise((resolve,reject)=>{
            const child=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-y','-i',media.path,'-map','0:v:0','-map','0:a:0?','-vf',scale,
              '-c:v','libx264','-preset','veryfast','-crf','24','-g','12','-keyint_min','12','-sc_threshold','0','-pix_fmt','yuv420p',
              '-c:a','aac','-b:a','192k','-fps_mode','passthrough','-movflags','+faststart','-progress','pipe:1',temp],{windowsHide:true});
            job.child=child;let error='';
            child.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g))job.progress=Math.min(.99,+m[1]/1000/media.durationMs);});
            child.stderr.on('data',d=>{error=(error+d).slice(-2000);});
            child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error(error||'Falló la creación del proxy')));
          });
          if(job.status==='cancelled')continue;
          if((await fs.stat(temp)).size===0)throw Error('Proxy vacío');
          await fs.rename(temp,file);job.status='complete';job.progress=1;
        }catch(e){if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}}
        finally {job.child=null;await fs.rm(temp,{force:true}).catch(()=>{});}
      }
    }finally {running=false;if(queue.length)void pump();}
  }
  async function enqueue(mediaIds,value) {
    const profile=proxyProfile(value);
    if(!Array.isArray(mediaIds)||!mediaIds.length||mediaIds.length>200||mediaIds.some(id=>typeof id!=='string'))throw Error('Lista de medios inválida');
    const result=[];
    for(const id of [...new Set(mediaIds)]) {
      const m=getMedia(id);if(!eligible(m)){result.push({mediaId:id,status:'unavailable'});continue;}
      const {key,file}=await entry(m,profile);
      try {if((await fs.stat(file)).size>0){result.push(await status(m,profile));continue;}}catch{}
      const existing=byKey.get(key);
      if(existing&&['queued','running'].includes(existing.status)){result.push({mediaId:id,status:existing.status,jobId:existing.id});continue;}
      const job={id:randomUUID(),kind:'proxy',mediaId:id,profile,status:'queued',progress:0};
      jobs.set(job.id,job);byKey.set(key,job);queue.push({job,media:m,file,profile});result.push({mediaId:id,status:'queued',jobId:job.id});
    }
    queueMicrotask(()=>void pump());return {items:result};
  }
  async function list(value) {
    const profile=proxyProfile(value),items=[];
    for(const m of getMedia())if(m.hasVideo&&!m.hasImage)items.push(await status(m,profile));
    return {profile,items};
  }
  async function fileFor(id,value) {
    const profile=proxyProfile(value),m=getMedia(id);if(!eligible(m))return null;
    const {file}=await entry(m,profile);try{if((await fs.stat(file)).size>0)return file;}catch{}return null;
  }
  function cancel() {
    let count=0;for(const j of jobs.values())if(j.kind==='proxy'&&['queued','running'].includes(j.status)){
      j.status='cancelled';j.child?.kill();count++;
    }return {count};
  }
  async function clear() {
    if([...jobs.values()].some(j=>j.kind==='proxy'&&['queued','running'].includes(j.status)))throw Error('Cancela o espera a que terminen los proxies');
    // A cancelled encoder may still be closing its temporary file.
    if(running)throw Error('Espera a que termine el proceso de proxy');
    let names=[];try{names=await fs.readdir(directory);}catch(e){if(e.code!=='ENOENT')throw e;}
    let count=0;for(const name of names)if(/^[a-f0-9]{64}(?:\.mp4|\.mp4\.[a-f0-9-]{36}\.tmp\.mp4)$/.test(name)){await fs.rm(path.join(directory,name));count++;}
    byKey.clear();return {count};
  }
  return {enqueue,list,fileFor,cancel,clear};
}
