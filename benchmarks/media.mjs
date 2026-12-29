import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {performance} from 'node:perf_hooks';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const exec=promisify(execFile);

export async function measureMedia(file,frames=60) {
  const ffmpeg=process.env.FFMPEG||'ffmpeg',ffprobe=process.env.FFPROBE||'ffprobe';
  const opts={windowsHide:true,maxBuffer:4*1024*1024};
  const info=JSON.parse((await exec(ffprobe,['-v','error','-show_streams','-of','json',file],opts)).stdout).streams.find(s=>s.codec_type==='video');
  if(!info)throw Error('El archivo no contiene video: '+file);
  const samples=[];
  for(let i=0;i<3;i++) {
    const start=performance.now();
    const {stdout}=await exec(ffmpeg,['-v','error','-nostats','-threads','4','-i',file,'-map','0:v:0','-an','-sn',
      '-frames:v',String(frames),'-progress','pipe:1','-f','null','-'],opts);
    const wallMs=performance.now()-start,counts=[...stdout.matchAll(/^frame=(\d+)/gm)].map(m=>Number(m[1]));
    const decoded=counts.at(-1)||0;
    samples.push({frames:decoded,wallMs,framesPerSecond:decoded*1000/wallMs});
  }
  return {file,width:info.width,height:info.height,codec:info.codec_name,samples};
}
async function main(args) {
  let temporary=null;
  try {
    let files=args;
    if(args.length===1&&args[0]==='--synthetic') {
      temporary=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-benchmark-'));files=[];
      for(const [width,height] of [[1920,1080],[3840,2160]]) {
        const file=path.join(temporary,width+'.mp4');
        await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-filter_threads','2','-f','lavfi','-i',
          'testsrc2=size='+width+'x'+height+':rate=30','-frames:v','60','-c:v','libx264','-threads','4','-preset','ultrafast','-crf','26','-pix_fmt','yuv420p','-y',file],{windowsHide:true});
        files.push(file);
      }
    }
    if(!files.length){console.error('Uso: npm run benchmark:media -- <archivo> [...] o --synthetic');process.exitCode=1;return;}
    const results=[];
    for(const file of files)results.push(await measureMedia(path.resolve(file)));
    console.log(JSON.stringify(results,null,2));
  } finally {if(temporary)await fs.rm(temporary,{recursive:true,force:true});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
