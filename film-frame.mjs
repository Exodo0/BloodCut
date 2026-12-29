import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);

export function filmFrameTime(value,durationMs) {
  if(typeof value!=='string'||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||
    !Number.isFinite(durationMs)||Number(value)>=durationMs)throw Error('Tiempo de miniatura inválido');
  return Math.min(Math.floor(Math.max(0,durationMs-1)/100)*100,Math.round(Number(value)/100)*100);
}

export function createFilmFrameCache(directory) {
  const pending=new Map(),waiters=[];let active=0,writes=0;
  const acquire=async()=>{
    if(active<2){active++;return;}
    await new Promise(resolve=>waiters.push(resolve));
  };
  const release=()=>{const next=waiters.shift();if(next)next();else active--;};
  const exists=async file=>{try{await fs.access(file);return true;}catch{return false;}};
  const prune=async()=>{
    const names=(await fs.readdir(directory)).filter(n=>/^[a-f0-9]{64}\.jpg$/.test(n));
    if(names.length<=4096)return;
    const files=await Promise.all(names.map(async n=>({file:path.join(directory,n),time:(await fs.stat(path.join(directory,n))).mtimeMs})));
    files.sort((a,b)=>a.time-b.time);
    await Promise.all(files.slice(0,files.length-4096).map(f=>fs.rm(f.file,{force:true})));
  };
  return async function frame(m,value) {
    const at=filmFrameTime(value,m.durationMs),stat=await fs.stat(m.path);
    const key=createHash('sha256').update([m.id,m.sha256||'',stat.size,stat.mtimeMs,m.hasImage?0:at].join(':')).digest('hex');
    const file=path.join(directory,key+'.jpg');
    if(await exists(file))return file;
    if(pending.has(key))return pending.get(key);
    if(pending.size>=256)throw Error('Cola de miniaturas llena');
    const task=(async()=>{
      await acquire();let tmp;
      try {
        await fs.mkdir(directory,{recursive:true});
        if(await exists(file))return file;
        tmp=path.join(directory,key+'-'+randomUUID()+'.jpg');
        const render=async ms=>exec(process.env.FFMPEG||'ffmpeg',[
          '-v','error',...(m.hasImage?[]:['-ss',String(ms/1000)]),'-threads','1','-i',m.path,
          '-frames:v','1','-vf','scale=160:90:force_original_aspect_ratio=decrease,pad=160:90:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuvj420p',
          '-threads','1','-q:v','4','-y',tmp
        ],{windowsHide:true,timeout:30000});
        const frameMs=Number.isFinite(m.fps)&&m.fps>0?Math.ceil(1000/m.fps):1000;
        const lastEstimate=Math.max(0,m.durationMs-frameMs);
        const seeks=[...new Set([Math.min(at,lastEstimate),Math.max(0,at-frameMs),0])];
        let failure;
        for(const seek of seeks) {
          await fs.rm(tmp,{force:true});
          try {await render(seek);if(await exists(tmp))break;}
          catch(e){failure=e;}
        }
        if(!await exists(tmp)&&failure)throw failure;
        if(!await exists(tmp))throw Error('No se pudo leer el fotograma');
        await fs.rename(tmp,file);tmp=null;
        if(++writes%128===0)await prune().catch(()=>{});
        return file;
      } finally {if(tmp)await fs.rm(tmp,{force:true}).catch(()=>{});release();}
    })();
    pending.set(key,task);
    try{return await task;}finally{pending.delete(key);}
  };
}
