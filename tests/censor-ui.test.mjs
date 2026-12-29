import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import * as fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),exec=promisify(execFile);
const edge=process.env.BLOODCUT_EDGE||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function wait(fn){for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await sleep(100);}throw Error('Timeout');}

test('El visor permite mover, animar y guardar una censura', {timeout:120000,skip:!fsSync.existsSync(edge)||typeof WebSocket==='undefined'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-censor-ui-')),p=await port(),debug=await port();
  const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,BLOODCUT_DATA:dir,BLOODCUT_PORT:String(p)},stdio:'ignore',windowsHide:true});
  let browser,ws;
  try {
    const base='http://127.0.0.1:'+p,session=await wait(async()=>{const r=await fetch(base+'/api/session');return r.ok?await r.json():null;});
    const file=path.join(dir,'white.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=white:s=320x180:r=24:d=2','-c:v','libx264','-pix_fmt','yuv420p',file]);
    const imported=await fetch(base+'/api/import?name=white.mp4',{method:'POST',headers:{'x-bloodcut-token':session.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();
    const command=async c=>{const r=await fetch(base+'/api/command',{method:'POST',headers:{'x-bloodcut-token':session.token,'content-type':'application/json'},body:JSON.stringify(c)});assert.equal(r.status,200,await r.clone().text());return r.json();};
    await command({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    await command({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});
    browser=spawn(edge,['--headless=new','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(dir,'edge'),'--remote-debugging-port='+debug,'about:blank'],{stdio:'ignore',windowsHide:true});
    const tab=await wait(async()=>{const r=await fetch('http://127.0.0.1:'+debug+'/json/new?about:blank',{method:'PUT'});return r.ok?await r.json():null;});
    ws=new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
    let seq=0;const pending=new Map(),errors=[];
    ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);if(pending.has(m.id)){const q=pending.get(m.id);pending.delete(m.id);m.error?q.reject(Error(m.error.message)):q.resolve(m.result);}});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
    await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:base});
    await wait(()=>evaluate("document.getElementById('status')?.textContent==='BloodCut listo'"));
    await evaluate("document.getElementById('welcome-close').click();true");
    await evaluate("document.getElementById('add-censor').click();true");
    assert.equal(await evaluate("!document.getElementById('censor-panel').hidden && !document.getElementById('censor-box').hidden"),true);
    await wait(()=>evaluate("document.querySelector('#preview-layers video')?.readyState>=2"));
    await evaluate("document.querySelector('.preview-frame').scrollIntoView({block:'center'});true");
    const rect=await evaluate("document.getElementById('censor-box').getBoundingClientRect().toJSON()");
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x,y});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:x+20,y});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:x+20,y});
    assert.ok(await evaluate("Number(document.getElementById('censor-x').value)>50"),'El visor actualiza la zona');
    const frameRect=await evaluate("document.querySelector('.preview-frame').getBoundingClientRect().toJSON()");
    const screenshot=await send('Page.captureScreenshot',{format:'png'});
    const shot=path.join(dir,'preview.png');await fs.writeFile(shot,Buffer.from(screenshot.data,'base64'));
    const pixel=async(px,py)=>(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',shot,'-frames:v','1','-vf',
      'crop=2:2:'+Math.round(px)+':'+Math.round(py)+',format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout[0];
    assert.ok(await pixel(frameRect.x+frameRect.width*.60,frameRect.y+frameRect.height*.50)<50,'La zona se ve cubierta en el visor');
    assert.ok(await pixel(frameRect.x+frameRect.width*.12,frameRect.y+frameRect.height*.50)>180,'El exterior sigue visible');
    await evaluate("document.getElementById('seek').value='1000';document.getElementById('seek').dispatchEvent(new Event('input'));document.getElementById('censor-add-key').click();true");
    assert.equal(await evaluate("document.getElementById('censor-key').options.length"),2);
    await evaluate("document.getElementById('censor-panel').requestSubmit();true");
    await wait(()=>evaluate("document.getElementById('censor-panel').hidden"));
    const state=await (await fetch(base+'/api/state',{headers:{'x-bloodcut-token':session.token}})).json();
    assert.equal(state.adjustments[0].censor.keys.length,2);
    await evaluate("document.querySelector('.adjustment-clip').click();true");
    assert.equal(await evaluate("!document.getElementById('censor-panel').hidden"),true);
    await evaluate("document.getElementById('censor-cancel').click();true");
    assert.deepEqual(errors,[]);
  } finally {
    ws?.close();browser?.kill();server.kill();
    await new Promise(r=>server.exitCode!==null?r():server.once('close',r));
    if(browser&&browser.exitCode===null)await Promise.race([new Promise(r=>browser.once('close',r)),sleep(2000)]);
    await fs.rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
  }
});
