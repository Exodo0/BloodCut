import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
test('Ventana Windows WebView2 carga BloodCut',{timeout:45000,skip:process.platform!=='win32'||process.env.BLOODCUT_TEST_DESKTOP!=='1'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-desktop-')),p=await port(),debug=await port();
  const env={...process.env,BLOODCUT_PORT:String(p),BLOODCUT_DATA:path.join(dir,'data'),BLOODCUT_TEST_HIDDEN:'1',BLOODCUT_WEBVIEW_PROFILE:path.join(dir,'profile'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+debug};
  const server=spawn(process.execPath,['server.mjs'],{cwd:root,env,stdio:'ignore',windowsHide:true});
  let desktop,ws;
  async function wait(fn){for(let i=0;i<300;i++){try{const v=await fn();if(v)return v;}catch{}await sleep(100);}throw Error('Tiempo agotado');}
  try{
    await wait(async()=> (await fetch('http://127.0.0.1:'+p+'/api/session')).ok);
    desktop=spawn(path.join(root,'desktop/bin/BloodCut.exe'),[],{cwd:root,env,stdio:'ignore',windowsHide:true});
    const tab=await wait(async()=> (await (await fetch('http://127.0.0.1:'+debug+'/json/list')).json()).find(t=>t.url.includes('127.0.0.1:'+p)));
    ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
    let seq=0;const pending=new Map();
    ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);p(m);}};
    const send=(method,params={})=>new Promise(r=>{const id=++seq;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
    await wait(async()=>{
      const r=await send('Runtime.evaluate',{expression:"document.title.includes('BloodCut') && document.getElementById('status')?.textContent === 'BloodCut listo'",returnByValue:true});
      return r.result?.result?.value===true;
    });
    const font=await send('Runtime.evaluate',{expression:"document.fonts.ready.then(() => document.fonts.check('14px \"IBM Plex Sans\"'))",awaitPromise:true,returnByValue:true});
    assert.equal(font.result?.result?.value,true,'La fuente local debe cargar');
    if(process.env.BLOODCUT_SCREENSHOT) {
      await sleep(1000);
      const shot=await send('Page.captureScreenshot',{format:'png'});
      if(shot.result?.data)await fs.writeFile(process.env.BLOODCUT_SCREENSHOT,Buffer.from(shot.result.data,'base64'));
    }
  }finally{
    ws?.close();desktop?.kill();server.kill();
    await new Promise(r=>server.exitCode!==null?r():server.once('close',r));
    if(desktop&&desktop.exitCode===null)await Promise.race([new Promise(r=>desktop.once('close',r)),sleep(2000)]);
    await fs.rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
  }
});
