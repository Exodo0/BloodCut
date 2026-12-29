import * as fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {timelineExtent} from './public/timeline-range.js';

export const validProjectId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
export const readableProject=p=>!!p&&p.version===1&&Number.isSafeInteger(p.revision)&&
  ['media','tracks','clips','captions'].every(k=>Array.isArray(p[k]));
const digest=s=>createHash('sha256').update(s).digest('hex');

export function createProjectRecovery(directory) {
  let index=null;
  async function list() {
    if(index)return [...index];
    let names;try{names=await fs.readdir(directory);}catch(e){if(e.code==='ENOENT')return [];throw e;}
    const rows=[];
    for(const name of names.filter(n=>n.endsWith('.meta.json'))) {
      try {
        const m=JSON.parse(await fs.readFile(path.join(directory,name),'utf8'));
        if(validProjectId(m.id)&&name===m.id+'.meta.json'&&validProjectId(m.projectId)&&
          Number.isFinite(m.createdAt)&&Number.isSafeInteger(m.revision)&&typeof m.label==='string'&&typeof m.pinned==='boolean'&&
          Number.isSafeInteger(m.clipCount)&&Number.isFinite(m.durationMs)&&Number.isSafeInteger(m.bytes)&&m.bytes>0&&/^[a-f0-9]{64}$/.test(m.sha256))rows.push(m);
      } catch {}
    }
    index=rows.sort((a,b)=>b.createdAt-a.createdAt||b.id.localeCompare(a.id));return [...index];
  }
  async function remove(id) {
    if(!validProjectId(id))throw Error('Punto de recuperación inválido');
    await fs.rm(path.join(directory,id+'.meta.json'),{force:true});
    await fs.rm(path.join(directory,id+'.project.json'),{force:true});
    if(index)index=index.filter(m=>m.id!==id);
  }
  async function read(id) {
    if(!validProjectId(id))throw Error('Punto de recuperación inválido');
    const m=(await list()).find(m=>m.id===id);if(!m)throw Error('Punto de recuperación no encontrado');
    const raw=await fs.readFile(path.join(directory,id+'.project.json'),'utf8');
    if(digest(raw)!==m.sha256)throw Error('El punto de recuperación está dañado');
    const project=JSON.parse(raw);
    if(!readableProject(project)||project.projectId!==m.projectId)throw Error('Proyecto de recuperación inválido');
    return project;
  }
  async function prune() {
    const rows=await list(),counts=new Map();let bytes=0,automatic=0;
    for(const m of rows) {
      if(m.pinned)continue;
      const count=counts.get(m.projectId)||0;
      if(count>=40||automatic>=120||(bytes+m.bytes>256*1024**2&&automatic>0))await remove(m.id);
      else {counts.set(m.projectId,count+1);automatic++;bytes+=m.bytes;}
    }
  }
  async function save(project,{label='Edición automática',pinned=false}={}) {
    if(!readableProject(project)||!validProjectId(project.projectId))throw Error('Proyecto de recuperación inválido');
    if(pinned&&(await list()).filter(m=>m.pinned).length>=20)throw Error('Elimina un punto manual antes de crear otro. El límite es 20.');
    await fs.mkdir(directory,{recursive:true});
    const rows=await list(),raw=JSON.stringify(project),id=randomUUID(),file=path.join(directory,id);
    const meta={id,projectId:project.projectId,revision:project.revision,createdAt:Math.max(Date.now(),(rows[0]?.createdAt||0)+1),label:String(label).slice(0,80),
      pinned:!!pinned,clipCount:project.clips.length,durationMs:timelineExtent(project),bytes:Buffer.byteLength(raw),sha256:digest(raw)};
    try {
      await fs.writeFile(file+'.project.tmp',raw,{flag:'wx'});
      await fs.rename(file+'.project.tmp',file+'.project.json');
      await fs.writeFile(file+'.meta.tmp',JSON.stringify(meta),{flag:'wx'});
      await fs.rename(file+'.meta.tmp',file+'.meta.json');
    } catch(e) {
      await Promise.all(['.project.tmp','.project.json','.meta.tmp'].map(ext=>fs.rm(file+ext,{force:true}).catch(()=>{})));
      throw e;
    }
    index=[meta,...rows];await prune().catch(()=>{});return meta;
  }
  async function latest() {
    for(const m of await list())try{return {meta:m,project:await read(m.id)};}catch{}
    return null;
  }
  return {list,read,save,remove,latest};
}
