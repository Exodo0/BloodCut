import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function port() {
  const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));
  const p=s.address().port;await new Promise(r=>s.close(r));return p;
}
test('MCP stdio: initialize, discover, edit shared project and reject invalid calls',{timeout:20000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-mcp-')),p=await port();
  const env={...process.env,BLOODCUT_DATA:dir,BLOODCUT_PORT:String(p)};
  const server=spawn(process.execPath,['server.mjs'],{cwd:root,env,stdio:'ignore',windowsHide:true});
  let mcp, reader;
  try {
    let token;
    for(let i=0;i<100&&!token;i++){try {token=(await (await fetch('http://127.0.0.1:'+p+'/api/session')).json()).token;}catch{} if(!token) await sleep(50);}
    assert.ok(token,'server started');
    mcp=spawn(process.execPath,['mcp.mjs'],{cwd:root,env,stdio:['pipe','pipe','pipe'],windowsHide:true});
    reader=createInterface({input:mcp.stdout});
    const pending=new Map();let seq=0;
    reader.on('line',line=>{let msg;try{msg=JSON.parse(line);}catch(e){for(const q of pending.values())q.reject(e);return;}const q=pending.get(msg.id);if(q){pending.delete(msg.id);q.resolve(msg);}});
    const rpc=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('MCP timeout: '+method));},5000);
      pending.set(id,{resolve:m=>{clearTimeout(timer);resolve(m);},reject:e=>{clearTimeout(timer);reject(e);}});mcp.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
    });
    const init=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}});
    assert.equal(init.result.serverInfo.name,'BloodCut');
    mcp.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
    const list=await rpc('tools/list');assert.ok(list.result.tools.some(t=>t.name==='clip_split'));
    for(const name of ['proxy_list','proxy_generate','proxy_cancel'])assert.ok(list.result.tools.some(t=>t.name===name));
    const proxies=await rpc('tools/call',{name:'proxy_list',arguments:{profile:540}});assert.equal(JSON.parse(proxies.result.content[0].text).profile,540);
    for(const name of ['clip_settings','transition_dissolve','title_add','canvas_set','export_start','sticker_list','sticker_add','clip_reframe','audio_duck','clip_reverse','clip_group_move','clip_group_delete','clip_slip','media_insert','subject_track','subject_attach','subject_detach'])assert.ok(list.result.tools.some(t=>t.name===name));
    assert.ok(list.result.tools.find(t=>t.name==='transition_dissolve').inputSchema.properties.transitionType.enum.includes('iris'));
    assert.ok(list.result.tools.find(t=>t.name==='clip_settings').inputSchema.properties.settings.properties.layerEffectKeys);
    for(const name of ['background_remove','background_clear','job_status','job_cancel'])assert.ok(list.result.tools.some(t=>t.name===name));
    assert.equal(list.result.tools.find(t=>t.name==='project_inspect').annotations.readOnlyHint,true);
    assert.equal(list.result.tools.find(t=>t.name==='clip_delete').annotations.destructiveHint,true);
    const added=await rpc('tools/call',{name:'caption_add',arguments:{startMs:0,endMs:1000,text:'Hola MCP'}});
    assert.ok(!added.result.isError,JSON.stringify(added));
    const state=await (await fetch('http://127.0.0.1:'+p+'/api/state',{headers:{'x-bloodcut-token':token}})).json();
    assert.equal(state.captions[0].text,'Hola MCP');
    const canvas=await rpc('tools/call',{name:'canvas_set',arguments:{canvas:'square'}});
    assert.ok(!canvas.result.isError);
    const title=await rpc('tools/call',{name:'title_add',arguments:{text:'Título MCP',startMs:0,endMs:1000,size:80,x:.5,y:.5,color:'coral',box:true}});
    assert.ok(!title.result.isError);
    const catalog=await rpc('tools/call',{name:'sticker_list',arguments:{}});
    assert.equal(JSON.parse(catalog.result.content[0].text).length,7);
    const sticker=await rpc('tools/call',{name:'sticker_add',arguments:{stickerId:'arrow',startMs:0,durationMs:500}});
    assert.ok(!sticker.result.isError,JSON.stringify(sticker));
    const clip=JSON.parse(sticker.result.content[0].text).clips[0];
    const moved=await rpc('tools/call',{name:'clip_group_move',arguments:{clipIds:[clip.id],anchorId:clip.id,trackId:clip.trackId,startMs:200}});
    assert.ok(!moved.result.isError,JSON.stringify(moved));
    const slipped=await rpc('tools/call',{name:'clip_slip',arguments:{clipId:clip.id,offsetMs:100}});
    assert.ok(!slipped.result.isError,JSON.stringify(slipped));
    const inserted=await rpc('tools/call',{name:'media_insert',arguments:{mediaId:clip.mediaId,trackId:clip.trackId,startMs:700,inMs:0,outMs:100,mode:'insert'}});
    assert.ok(!inserted.result.isError,JSON.stringify(inserted));
    await rpc('tools/call',{name:'project_undo',arguments:{}});
    const masked=await rpc('tools/call',{name:'clip_settings',arguments:{clipId:clip.id,settings:{maskType:'polygon',maskPoints:[{x:100,y:100},{x:900,y:100},{x:500,y:900}]}}});
    assert.ok(!masked.result.isError,JSON.stringify(masked));
    const hsl=await rpc('tools/call',{name:'clip_settings',arguments:{clipId:clip.id,settings:{hsl:{red:{hue:45},blue:{saturation:-20}}}}});
    assert.ok(!hsl.result.isError,JSON.stringify(hsl));
    const partial=await rpc('tools/call',{name:'clip_settings',arguments:{clipId:clip.id,settings:{hsl:{red:{luminance:10}}}}});
    assert.ok(!partial.result.isError,JSON.stringify(partial));
    const colors=JSON.parse(partial.result.content[0].text).clips.find(c=>c.id===clip.id).hsl;
    assert.equal(colors.red.hue,45);assert.equal(colors.red.luminance,10);assert.equal(colors.blue.saturation,-20);
    const points=[{x:100,y:100},{x:900,y:100},{x:500,y:900}].map(p=>({...p,inX:p.x,inY:p.y,outX:p.x,outY:p.y}));
    const bezier=await rpc('tools/call',{name:'clip_settings',arguments:{clipId:clip.id,settings:{maskType:'bezier',maskBezier:points,maskKeyframes:[{timeMs:0,points,feather:10}]}}});
    assert.ok(!bezier.result.isError,JSON.stringify(bezier));
    const invalid=await rpc('tools/call',{name:'clip_split',arguments:{clipId:'x',atMs:-1}});
    assert.equal(invalid.result.isError,true);
    const inspect=await rpc('tools/call',{name:'project_inspect',arguments:{}});
    const inspected=JSON.parse(inspect.result.content[0].text);
    assert.equal(inspected.canvas,'square');assert.equal(inspected.titles[0].text,'Título MCP');
    assert.equal(inspected.clips.length,1);
    assert.ok(inspected.revision>state.revision);
  } finally {
    reader?.close();mcp?.kill();server.kill();
    await new Promise(r=>server.exitCode!==null?r():server.once('close',r));
    await fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
});
