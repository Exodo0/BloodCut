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

test('Navegación precisa y tira visible en un clip de una hora', {timeout:120000,skip:!fsSync.existsSync(edge)||typeof WebSocket==='undefined'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-navigation-')),p=await port(),debug=await port();
  const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,BLOODCUT_DATA:dir,BLOODCUT_PORT:String(p)},stdio:'ignore',windowsHide:true});
  let browser,ws;
  try {
    const base='http://127.0.0.1:'+p;
    const session=await wait(async()=>{const r=await fetch(base+'/api/session');return r.ok?await r.json():null;});
    const file=path.join(dir,'long.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=160x90:r=1/60:d=3600','-c:v','libx264','-pix_fmt','yuv420p',file]);
    const imported=await fetch(base+'/api/import?name=long.mp4',{method:'POST',headers:{'x-bloodcut-token':session.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const medium=await imported.json();
    const added=await fetch(base+'/api/command',{method:'POST',headers:{'x-bloodcut-token':session.token,'content-type':'application/json'},
      body:JSON.stringify({type:'addClip',clip:{id:'long',mediaId:medium.id,trackId:'video-1',startMs:0,inMs:0,outMs:medium.durationMs}})});
    assert.equal(added.status,200,await added.text());
    browser=spawn(edge,['--headless=new','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(dir,'edge'),'--remote-debugging-port='+debug,'about:blank'],{stdio:'ignore',windowsHide:true});
    const tab=await wait(async()=>{const r=await fetch('http://127.0.0.1:'+debug+'/json/new?about:blank',{method:'PUT'});return r.ok?await r.json():null;});
    ws=new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
    let seq=0;const pending=new Map(),errors=[];
    ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);if(pending.has(m.id)){const q=pending.get(m.id);pending.delete(m.id);m.error?q.reject(Error(m.error.message)):q.resolve(m.result);}});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
    await send('Runtime.enable');await send('Page.navigate',{url:base});
    await wait(()=>evaluate("document.getElementById('status')?.textContent==='BloodCut listo'"));
    await evaluate("document.getElementById('welcome-close').click();true");
    await evaluate("document.getElementById('timeline-zoom').value='100';document.getElementById('timeline-zoom').dispatchEvent(new Event('input'));document.getElementById('timeline-time').value='59:59.500';document.getElementById('timeline-go').requestSubmit();document.querySelector('.timeline-scroll').scrollIntoView({block:'center'});true");
    await wait(()=>evaluate("Number(document.getElementById('seek').value)===3599500 && document.querySelector('.timeline-scroll').scrollLeft>1000"));
    try {
      await wait(()=>evaluate("(()=>{const c=document.querySelector('#tracks .clip-filmstrip');return !!c&&c.width<=4096&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)})()"));
    } catch {throw Error('Tira larga: '+JSON.stringify({errors,geometry:await evaluate("(()=>{const c=document.querySelector('#tracks .clip-filmstrip'),r=document.getElementById('ruler').getBoundingClientRect(),s=document.querySelector('.timeline-scroll');return {style:c?.getAttribute('style'),clip:c?.parentElement.getBoundingClientRect().toJSON(),ruler:r.toJSON(),scroll:s.getBoundingClientRect().toJSON(),left:s.scrollLeft,height:innerHeight,max:document.getElementById('seek').max}})()")}));}
    assert.equal(await evaluate("document.querySelectorAll('#ruler .ruler-tick').length>1 && document.querySelectorAll('#ruler .ruler-tick').length<200"),true);
    const point=await evaluate("(()=>{const c=document.querySelector('#tracks .clip'),r=c.getBoundingClientRect(),s=document.querySelector('.timeline-scroll').getBoundingClientRect(),g=document.querySelector('.timeline-ruler-gutter').offsetWidth;return {x:(Math.max(r.left,s.left+g)+Math.min(r.right,s.right))/2,y:r.top+20}})()");
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
    await wait(()=>evaluate("Number(document.getElementById('seek').value)>3500000"));
    await evaluate("document.getElementById('timeline-time').value='00:10';document.getElementById('timeline-go').requestSubmit();true");
    const before=await evaluate("document.querySelector('.timeline-scroll').scrollLeft");
    await evaluate("document.getElementById('play').click();true");
    await wait(()=>evaluate("document.querySelector('.timeline-scroll').scrollLeft>"+before));
    await evaluate("document.getElementById('play').click();true");
    await evaluate("document.getElementById('timeline-fit').click();true");
    await wait(()=>evaluate("document.querySelector('.timeline-scroll').scrollLeft===0 && document.getElementById('timeline-zoom-value').textContent==='1×'"));
  }finally{
    ws?.close();browser?.kill();server.kill();
    await new Promise(r=>server.exitCode!==null?r():server.once('close',r));
    if(browser&&browser.exitCode===null)await Promise.race([new Promise(r=>browser.once('close',r)),sleep(2000)]);
    await fs.rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
  }
});
