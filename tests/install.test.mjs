import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile,spawn} from 'node:child_process';
import net from 'node:net';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const exec=promisify(execFile);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
test('Instalación Windows en una carpeta nueva',{skip:process.platform!=='win32',timeout:30000},async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-install-'));
  try {
    const dest=path.join(temp,'BloodCut');
    await exec('powershell.exe',['-NoProfile','-File',path.join(root,'install.ps1'),'-InstallRoot',dest,'-NoShortcut']);
    for(const file of ['desktop/bin/BloodCut.exe','desktop/bin/WebView2Loader.dll','blood/bloodcut-engine.exe','mcp.mjs','public/index.html','assets/bloodcut.ico','THIRD-PARTY-NOTICES.md','assets/models/u2netp.onnx','background-worker.mjs','project-recovery.mjs','project-bundle.mjs','film-frame.mjs','node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node'])
      assert.ok((await fs.stat(path.join(dest,file))).isFile(),file);
    await exec(process.execPath,['--input-type=module','-e',"import * as ort from 'onnxruntime-node'; console.log(ort.env.versions.node)"],{cwd:dest});
    const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;
    await new Promise(r=>socket.close(r));
    const child=spawn(process.execPath,['server.mjs'],{cwd:dest,env:{...process.env,BLOODCUT_PORT:String(port),BLOODCUT_DATA:path.join(temp,'data')},stdio:'ignore',windowsHide:true});
    try {
      let ready=false;
      for(let i=0;i<100&&!ready&&child.exitCode===null;i++){
        try{ready=(await fetch('http://127.0.0.1:'+port+'/api/session')).ok;}catch{}
        if(!ready)await new Promise(r=>setTimeout(r,50));
      }
      assert.ok(ready,'El servidor instalado debe iniciar con todos sus módulos');
    } finally {child.kill();await new Promise(r=>child.exitCode!==null?r():child.once('close',r));}
    await assert.rejects(exec('powershell.exe',['-NoProfile','-File',path.join(root,'install.ps1'),'-InstallRoot',dest,'-NoShortcut']));
  } finally {await fs.rm(temp,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
});
