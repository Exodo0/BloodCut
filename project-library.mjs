import * as fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {validProjectId,readableProject} from './project-recovery.mjs';
import {timelineExtent} from './public/timeline-range.js';

export const validProjectName=name=>typeof name==='string'&&name.trim().length>0&&name.trim().length<=80&&!/[\x00-\x1f]/.test(name);
export const projectName=p=>validProjectName(p?.projectName)?p.projectName.trim():'Proyecto sin título';
const hash=s=>createHash('sha256').update(s).digest('hex');
export function createProjectLibrary(directory) {
  const file=id=>{if(!validProjectId(id))throw Error('Proyecto inválido');return path.join(directory,id+'.json');};
  async function put(project) {
    if(!readableProject(project)||!validProjectId(project.projectId))throw Error('Proyecto inválido');
    await fs.mkdir(directory,{recursive:true});
    const stored={...project,projectUpdatedAt:Date.now()},target=file(project.projectId),temp=target+'.'+randomUUID()+'.tmp',raw=JSON.stringify(stored);
    try {await fs.writeFile(temp,JSON.stringify({sha256:hash(raw),project:stored}),{flag:'wx'});await fs.rename(temp,target);}
    finally {await fs.rm(temp,{force:true}).catch(()=>{});}
  }
  async function read(id) {
    const entry=JSON.parse(await fs.readFile(file(id),'utf8')),p=entry.project;
    if(!readableProject(p)||p.projectId!==id||hash(JSON.stringify(p))!==entry.sha256)throw Error('Proyecto local dañado');
    return p;
  }
  function describe(p,active=false) {
    return {id:p.projectId,name:projectName(p),updatedAt:p.projectUpdatedAt||0,revision:p.revision,
      clips:p.clips.length,media:p.media.length,durationMs:timelineExtent(p),active};
  }
  async function list(active) {
    let names=[];try{names=await fs.readdir(directory);}catch(e){if(e.code!=='ENOENT')throw e;}
    const rows=[];
    for(const name of names) {
      const id=name.slice(0,-5);if(!name.endsWith('.json')||!validProjectId(id)||id===active?.projectId)continue;
      try{rows.push(describe(await read(id)));}catch{rows.push({id,name:'Proyecto dañado · '+id.slice(0,8),damaged:true,updatedAt:0,clips:0,media:0,durationMs:0,active:false});}
    }
    if(active)rows.push(describe(active,true));
    return rows.sort((a,b)=>Number(b.active)-Number(a.active)||b.updatedAt-a.updatedAt||a.name.localeCompare(b.name));
  }
  async function remove(id) {await fs.unlink(file(id));}
  return {put,read,list,remove};
}
