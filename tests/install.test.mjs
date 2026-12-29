import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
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
    for(const file of ['desktop/bin/BloodCut.exe','desktop/bin/WebView2Loader.dll','blood/bloodcut-engine.exe','mcp.mjs','public/index.html','assets/bloodcut.ico','THIRD-PARTY-NOTICES.md','assets/models/u2netp.onnx','background-worker.mjs','node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node'])
      assert.ok((await fs.stat(path.join(dest,file))).isFile(),file);
    await exec(process.execPath,['--input-type=module','-e',"import * as ort from 'onnxruntime-node'; console.log(ort.env.versions.node)"],{cwd:dest});
    await assert.rejects(exec('powershell.exe',['-NoProfile','-File',path.join(root,'install.ps1'),'-InstallRoot',dest,'-NoShortcut']));
  } finally {await fs.rm(temp,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
});
