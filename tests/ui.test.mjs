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
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const exec=promisify(execFile);
const edge=process.env.BLOODCUT_EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function waitFor(fn){for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await sleep(100);}throw Error('Timeout');}
test('Interfaz web: carga proyecto y guarda un subtítulo',{timeout:30000,skip:!fsSync.existsSync(edge)||typeof WebSocket==='undefined'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-ui-')),p=await port(),debug=await port();
  const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,BLOODCUT_DATA:dir,BLOODCUT_PORT:String(p)},stdio:'ignore',windowsHide:true});
  let browser,ws;
  try{
    await waitFor(async()=> (await fetch('http://127.0.0.1:'+p+'/api/session')).ok);
    browser=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--user-data-dir='+path.join(dir,'edge'),'--remote-debugging-port='+debug,'about:blank'],{stdio:'ignore',windowsHide:true});
    const tab=await waitFor(async()=> (await (await fetch('http://127.0.0.1:'+debug+'/json/list')).json()).find(t=>t.type==='page'));
    ws=new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
    let seq=0;const pending=new Map();
    ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const q=pending.get(m.id);pending.delete(m.id);m.error?q.reject(Error(m.error.message)):q.resolve(m.result);}});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
    await send('Page.navigate',{url:'http://127.0.0.1:'+p});
    await waitFor(()=>evaluate("document.getElementById('status')?.textContent === 'BloodCut listo'"));
    assert.equal(await evaluate("document.title.includes('BloodCut')"),true);
    assert.equal(await evaluate("document.querySelector('.preview-frame').getBoundingClientRect().width > 30"),true);
    await evaluate("document.getElementById('caption-text').value='Hola UI'; document.getElementById('caption-form').requestSubmit(); true");
    await waitFor(()=>evaluate("document.getElementById('captions')?.textContent.includes('Hola UI')"));
    assert.equal(await evaluate("document.querySelectorAll('.track').length >= 2"),true);
    const engine=process.env.BLOODCUT_ENGINE||path.join(root,'blood','bloodcut-engine.exe');
    if(fsSync.existsSync(engine)) {
      const clip=path.join(dir,'sample.mp4');
      await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=320x180:r=30:d=2','-c:v','libx264','-pix_fmt','yuv420p',clip]);
      const doc=await send('DOM.getDocument');
      const input=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#files'});
      await send('DOM.setFileInputFiles',{nodeId:input.nodeId,files:[clip]});
      await waitFor(()=>evaluate("document.querySelector('#media-list .media-item button') !== null"));
      await evaluate("document.querySelector('#media-list .media-item button').click(); true");
      await waitFor(()=>evaluate("document.querySelectorAll('#tracks .clip').length === 1"));
      await evaluate("const slider=document.getElementById('seek');slider.value='1000';slider.dispatchEvent(new Event('input'));document.getElementById('split').click();true");
      await waitFor(()=>evaluate("document.querySelectorAll('#tracks .clip').length === 2"));
      await evaluate("document.getElementById('undo').click(); true");
      await waitFor(()=>evaluate("document.querySelectorAll('#tracks .clip').length === 1"));
      await evaluate("document.querySelector('#tracks .clip').click();document.getElementById('speed-pct').value='200';document.getElementById('clip-look').value='mono';document.getElementById('effects-form').requestSubmit();true");
      await waitFor(()=>evaluate("document.getElementById('speed-pct').value === '200' && document.querySelector('#tracks .clip').title.includes('200')"));
      const edge=await evaluate("(()=>{const r=document.querySelector('#tracks .trim-right').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
      await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...edge});
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:edge.x-20,y:edge.y});
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:edge.x-20,y:edge.y});
      await waitFor(()=>evaluate("Number(document.getElementById('out-ms').value) < 2"));
      await evaluate("document.getElementById('key-playhead').click();document.getElementById('transform-form').requestSubmit();true");
      await waitFor(()=>evaluate("document.querySelector('#keyframe-list .media-item') !== null"));
      await evaluate("document.querySelector('#keyframe-list button[title=\"Eliminar fotograma\"]').click();true");
      await waitFor(()=>evaluate("document.querySelector('#keyframe-list .media-item') === null"));
      await evaluate("document.getElementById('curve-enabled').checked=true;document.getElementById('curve-enabled').dispatchEvent(new Event('change'));document.getElementById('curve-pulse').click();document.getElementById('effects-form').requestSubmit();true");
      await waitFor(()=>evaluate("document.querySelector('#tracks .clip').title === 'Curva de velocidad'"));
      await evaluate("document.getElementById('canvas-select').value='square';document.getElementById('canvas-select').dispatchEvent(new Event('change'));true");
      await waitFor(()=>evaluate("document.querySelector('.preview-frame').style.aspectRatio === '1080 / 1080'"));
      await evaluate("document.getElementById('title-text').value='Título UI';document.getElementById('title-form').requestSubmit();true");
      await waitFor(()=>evaluate("document.getElementById('title-list').textContent.includes('Título UI')"));
      await evaluate("document.getElementById('marker-add').click();document.getElementById('marker-label').value='Corte';document.getElementById('marker-form').requestSubmit();true");
      await waitFor(()=>evaluate("document.querySelector('#marker-list').textContent.includes('Corte')"));
      await evaluate("document.querySelector('#sticker-list button').click();true");
      await waitFor(()=>evaluate("document.querySelectorAll('#tracks .clip').length === 2 && document.querySelector('#tracks').textContent.includes('Gráficos')"));
      await evaluate("document.getElementById('select-all').click();true");
      await waitFor(()=>evaluate("document.querySelectorAll('#tracks .clip.selected').length === 2 && document.getElementById('selection-count').textContent.includes('2')"));
      await evaluate("document.querySelector('#tracks button[title=\"Bloquear pista\"]').click();true");
      await waitFor(()=>evaluate("document.querySelector('#tracks button[title=\"Desbloquear pista\"]') !== null"));
      await evaluate("document.getElementById('record-voice').click();true");
      await waitFor(()=>evaluate("document.getElementById('record-voice').textContent.includes('Detener')"));
      await sleep(1200);
      await evaluate("document.getElementById('record-voice').click();true");
      await waitFor(()=>evaluate("document.getElementById('media-list').textContent.includes('Voz-')"));
    }
  }finally{
    ws?.close();browser?.kill();server.kill();
    await new Promise(r=>server.exitCode!==null?r():server.once('close',r));
    if(browser&&browser.exitCode===null)await Promise.race([new Promise(r=>browser.once('close',r)),sleep(2000)]);
    await fs.rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
  }
});
