import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const engine=process.env.BLOODCUT_ENGINE||path.join(root,'blood','bloodcut-engine.exe');
function run(project,command){
  const p=spawnSync(engine,[],{input:JSON.stringify({project,command}),encoding:'utf8',windowsHide:true});
  if(p.error)throw p.error;
  assert.ok(p.stdout,'engine output: '+p.stderr);
  return JSON.parse(p.stdout);
}
test('Motor Blood: añadir, dividir, mover, recortar, borrar y validar',{skip:!fs.existsSync(engine)},()=>{
  let project={version:1,revision:0,media:[{id:'m',durationMs:5000,width:320,height:180,hasVideo:true,hasAudio:true}],tracks:[{id:'v',kind:'video'},{id:'a',kind:'audio'}],clips:[],captions:[]};
  const apply=cmd=>{const r=run(project,cmd);assert.ok(r.project,JSON.stringify(r));project=r.project;};
  apply({type:'addClip',clip:{id:'c',mediaId:'m',trackId:'v',startMs:0,inMs:1000,outMs:4000}});
  apply({type:'split',clipId:'c',atMs:1000,newId:'d'});
  assert.equal(project.clips.length,2);
  assert.deepEqual(project.clips.map(c=>[c.startMs,c.inMs,c.outMs]),[[0,1000,2000],[1000,2000,4000]]);
  apply({type:'move',clipId:'d',trackId:'v',startMs:2000});
  assert.equal(project.clips.find(c=>c.id==='d').startMs,2000);
  apply({type:'trim',clipId:'d',inMs:2200,outMs:3500});
  assert.equal(project.clips.find(c=>c.id==='d').outMs,3500);
  assert.ok(run(project,{type:'trim',clipId:'d',inMs:0,outMs:9000}).error);
  assert.ok(run(project,{type:'split',clipId:'c',atMs:0,newId:'z'}).error);
  apply({type:'delete',clipId:'d'});assert.equal(project.clips.length,1);
  assert.equal(run(project,{type:'inspect'}).project.revision,project.revision);
});
