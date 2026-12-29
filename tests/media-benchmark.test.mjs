import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {measureMedia} from '../benchmarks/media.mjs';
const exec=promisify(execFile);
test('La medición de medios informa fotogramas decodificados y tiempos', {timeout:30000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-media-bench-'));
  try {
    const file=path.join(dir,'sample.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=30:d=1',
      '-c:v','libx264','-preset','ultrafast','-y',file],{windowsHide:true});
    const result=await measureMedia(file,10);
    assert.equal(result.width,160);assert.equal(result.height,90);assert.equal(result.samples.length,3);
    for(const s of result.samples){assert.equal(s.frames,10);assert.ok(s.wallMs>0&&s.framesPerSecond>0);}
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
