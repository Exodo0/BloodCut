import {spawn} from 'node:child_process';
import {Worker} from 'node:worker_threads';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
const root=path.dirname(fileURLToPath(import.meta.url));
const model=path.join(root,'assets','models','u2netp.onnx');
const modelHash='309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
let verified;
export async function verifyBackgroundModel() {
  if(!verified)verified=fs.readFile(model).then(b=>{
    if(createHash('sha256').update(b).digest('hex')!==modelHash)throw Error('El modelo de fondo no coincide con su suma SHA-256');
    return model;
  }).catch(e=>{verified=null;throw e;});
  return verified;
}
export function backgroundSize(source) {
  const scale=Math.min(1,4096/Math.max(source.width,source.height)),even=n=>Math.max(2,Math.floor(n*scale/2)*2);
  return {width:even(source.width),height:even(source.height)};
}
export async function renderBackground({source,clip,output,job}) {
  const modelPath=await verifyBackgroundModel(),{width,height}=backgroundSize(source);
  const fps=source.hasImage?1:Math.max(1,Math.min(60,Number((source.fps||30).toFixed(3))));
  const length=(clip.outMs-clip.inMs)/1000,ffmpeg=process.env.FFMPEG||'ffmpeg';
  const children=[];let worker,error='';
  function launch(args,stdio) {
    const child=spawn(ffmpeg,['-v','error','-y',...args],{windowsHide:true,stdio});
    children.push(child);job.children=children;
    child.stderr.on('data',d=>{error=(error+d.toString()).slice(-4000);});
    const done=new Promise((resolve,reject)=>{
      child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error(error||'FFmpeg interrumpido')));
    });
    // The process can exit while another stream is still being consumed.
    done.catch(()=>{});return {child,done};
  }
  try {
    if(job.status==='cancelled')throw Error('Cancelado');
    worker=new Worker(new URL('./background-worker.mjs',import.meta.url),{workerData:{width,height,model:modelPath}});
    job.worker=worker;
    let workerError=null;
    worker.on('error',e=>{workerError=e;});
    const infer=frame=>new Promise((resolve,reject)=>{
      if(workerError)return reject(workerError);
      const cleanup=()=>{worker.off('message',message);worker.off('error',fail);worker.off('exit',exit);};
      const message=m=>{cleanup();m.error?reject(Error(m.error)):resolve(m.rgba);};
      const fail=e=>{cleanup();reject(e);},exit=()=>fail(Error('Procesamiento interrumpido'));
      worker.once('message',message);worker.once('error',fail);worker.once('exit',exit);
      worker.postMessage(frame,[frame.buffer]);
    });
    const inputArgs=source.hasImage?['-i',source.path,'-frames:v','1']:
      ['-ss',String(clip.inMs/1000),'-t',String(length),'-i',source.path,'-vf','fps='+fps+':start_time=0'];
    const vf=(source.hasImage?'':'')+'scale='+width+':'+height+',format=rgb24';
    // Use one video filter chain even when the source is resampled in time.
    if(!source.hasImage){inputArgs[inputArgs.length-1]+=',scale='+width+':'+height+',format=rgb24,tpad=stop_mode=clone:stop_duration=1';inputArgs.push('-t',String(length+1/fps));}
    else inputArgs.push('-vf',vf);
    const decoder=launch([...inputArgs,'-an','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],['ignore','pipe','pipe']);
    const encArgs=['-f','rawvideo','-pix_fmt','rgba','-s',width+'x'+height,'-r',String(fps),'-i','pipe:0'];
    if(source.hasImage)encArgs.push('-frames:v','1','-threads','1',output);
    else {
      encArgs.push('-ss',String(clip.inMs/1000),'-t',String(length),'-i',source.path,'-map','0:v:0','-map','1:a:0?',
        '-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-deadline','good','-cpu-used','5','-row-mt','1','-threads','4',
        '-crf','20','-b:v','0','-c:a','libopus','-t',String(length+1/fps),output);
    }
    const encoder=launch(encArgs,['pipe','ignore','pipe']);
    // Consume EPIPE even if the encoder fails before a frame is written.
    encoder.child.stdin.on('error',()=>{});
    const frameSize=width*height*3;let frame=new Uint8Array(frameSize),offset=0,count=0;
    for await(const chunk of decoder.child.stdout) {
      let at=0;
      while(at<chunk.length) {
        if(job.status==='cancelled')throw Error('Cancelado');
        const take=Math.min(frameSize-offset,chunk.length-at);frame.set(chunk.subarray(at,at+take),offset);offset+=take;at+=take;
        if(offset!==frameSize)continue;
        const rgba=await infer(frame);
        await new Promise((resolve,reject)=>encoder.child.stdin.write(Buffer.from(rgba.buffer,rgba.byteOffset,rgba.byteLength),e=>e?reject(e):resolve()));
        count++;job.progress=source.hasImage?.9:Math.min(.98,count/fps/length*.98);
        frame=new Uint8Array(frameSize);offset=0;
      }
    }
    await decoder.done;
    if(offset||!count)throw Error('No se pudieron leer los fotogramas completos');
    encoder.child.stdin.end();await encoder.done;
    if(job.status==='cancelled')throw Error('Cancelado');
    return {width,height,fps,frames:count};
  } finally {
    for(const child of children)if(child.exitCode===null)child.kill();
    if(worker)await worker.terminate().catch(()=>{});
    job.worker=null;job.children=[];
  }
}
