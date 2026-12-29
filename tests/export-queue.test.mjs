import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {createExportQueue} from '../export-queue.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const exec=promisify(execFile),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn){for(let i=0;i<300;i++){try{const x=await fn();if(x)return x;}catch{}await sleep(100);}throw Error('Tiempo agotado');}
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function start(dir){
  const p=await port(),url='http://127.0.0.1:'+p;
  const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,BLOODCUT_DATA:dir,BLOODCUT_PORT:String(p)},stdio:'ignore',windowsHide:true});
  const token=await wait(async()=>{const r=await fetch(url+'/api/session');return r.ok&&(await r.json()).token;});
  async function req(route,body){const r=await fetch(url+route,{method:body===undefined?'GET':'POST',headers:{'x-bloodcut-token':token,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,value:await r.json()};}
  return {child,url,token,req};
}
async function stop(s){if(!s)return;s.child.kill();await new Promise(r=>s.child.exitCode!==null?r():s.child.once('close',r));}

test('Cola local exporta instantáneas independientes y conserva descargas al reiniciar',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-queue-'));let s;
  try {
    const source=path.join(dir,'source.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await start(dir);
    const req=async(route,body)=>{const r=await s.req(route,body);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const cmd=async c=>req('/api/command',{expectedRevision:(await req('/api/state')).revision,...c});
    const imp=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    let q=await req('/api/export-queue',{name:'Video',options:{format:'mp4',resolution:480,fps:24}});
    assert.equal(q.paused,true);assert.equal(q.items[0].status,'queued');
    q=await req('/api/export-queue',{name:'Imagen',options:{format:'png',resolution:480,frameMs:200}});
    const image=q.items[1].id;
    assert.equal((await s.req('/api/export-queue',{name:'Inválida',options:{format:'png',frameMs:9999}})).status,400);
    await req('/api/export-queue/action',{action:'cancel',id:image});
    await req('/api/export-queue/action',{action:'retry',id:image});
    await cmd({type:'delete',clipId:'c'});
    await req('/api/export-queue/action',{action:'resume'});
    q=await wait(async()=>{const v=await req('/api/export-queue');return v.items.every(i=>['complete','failed'].includes(i.status))&&v;});
    assert.deepEqual(q.items.map(i=>i.status),['complete','complete'],JSON.stringify(q));
    for(const i of q.items){const r=await fetch(s.url+i.download);assert.equal(r.status,200);assert.ok((await r.arrayBuffer()).byteLength>100);}
    await stop(s);s=await start(dir);
    q=await req('/api/export-queue');
    for(const i of q.items){assert.equal(i.status,'complete');assert.equal((await fetch(s.url+i.download)).status,200);}
    await req('/api/export-queue/action',{action:'remove',id:image});
    assert.equal((await req('/api/export-queue')).items.length,1);
  }finally{await stop(s);await fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
});

test('Una salida interrumpida queda pausada y admite reintento tras reiniciar',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-queue-restart-'));
  const deps={directory:dir,start:async()=>({id:'x'}),status:()=>({status:'complete'}),cancel:()=>{},validate:async()=>{},restore:async()=>true};
  try{
    const first=await createExportQueue(deps);
    await first.add({name:'Salida',options:{format:'mp4'},project:{revision:3,clips:[{}]}});
    first.close();
    const file=path.join(dir,'queue.json'),saved=JSON.parse(await fs.readFile(file,'utf8'));
    saved.items[0].status='running';saved.paused=false;await fs.writeFile(file,JSON.stringify(saved));
    const second=await createExportQueue(deps);
    assert.equal(second.list().paused,true);assert.equal(second.list().items[0].status,'interrupted');
    await second.action('retry',saved.items[0].id);
    assert.equal(second.list().items[0].status,'queued');second.close();
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('Una cola dañada conserva una copia y no impide abrir el editor',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-queue-corrupt-'));
  try {
    await fs.writeFile(path.join(dir,'queue.json'),'null');
    const queue=await createExportQueue({directory:dir,restore:async()=>true});
    assert.equal(queue.list().paused,true);assert.ok(queue.list().warning);
    const backup=(await fs.readdir(dir)).find(n=>n.startsWith('queue.json.corrupt-'));
    assert.equal(await fs.readFile(path.join(dir,backup),'utf8'),'null');queue.close();
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
