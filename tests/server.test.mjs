import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {defaultHsl} from '../public/hsl.js';
import {bezierFromPoints} from '../public/bezier.js';
import {defaultCurves} from '../public/color-curves.js';
import {titleMotion} from '../public/title-motion.js';
import {defaultTypography} from '../public/typography.js';
import {sampleTransform} from '../public/visual-transform.js';
import {opacityAt} from '../public/opacity.js';
import {sourceToTime} from '../public/retiming.js';
import fsSync from 'node:fs';
import {ZipFile} from 'yazl';
import {defaultClipSurface} from '../public/clip-surface.js';
import {loopTypes,defaultLoopMotion} from '../public/loop-motion.js';
import {validPitch,pitchFilters} from '../public/audio-pitch.js';

test('Base de tiempo gobierna exportación y captura de fotogramas fraccionarios',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-timebase-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'frames.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i',"color=red:s=160x90:r=30:d=0.5,drawbox=color=blue:t=fill:enable='gte(n,1)'",'-c:v','libx264',file]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=frames.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>request(s,'/api/command',c);
    assert.equal((await cmd({type:'setTimebase',frameRate:25,timecodeMode:'drop'})).status,400);
    assert.equal((await cmd({type:'setTimebase',frameRate:29.97,timecodeMode:'drop'})).status,200);
    await cmd({type:'setCanvas',canvas:'landscape'});
    assert.equal((await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:400}})).status,200);
    const render=async options=>{
      const start=await request(s,'/api/export',options);assert.equal(start.status,200,JSON.stringify(start.value));let job;
      for(let i=0;i<600;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const out=path.join(dir,'out-'+start.value.id+'.'+options.format);
      await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return out;
    };
    const video=await render({format:'mp4',resolution:480});
    const probe=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=avg_frame_rate','-of','json',video])).stdout);
    assert.equal(probe.streams[0].avg_frame_rate,'30000/1001');
    const pixel=async ms=>{const out=await render({format:'png',resolution:480,frameMs:ms});
      return [...(await exec(ff,['-v','error','-i',out,'-vf','scale=2:2,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout.subarray(0,3)];};
    const red=await pixel(0),blue=await pixel(33);assert.ok(red[0]>red[2]+100,JSON.stringify(red));assert.ok(blue[2]>blue[0]+100,JSON.stringify(blue));
  } finally {await cleanup(s,dir);}
});

test('Proyectos locales conservan edición, duplican y sobreviven al reinicio',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-projects-'));let s;
  try {
    s=await startServer(dir);
    const html=await (await fetch(s.url+'/')).text();
    for(const [,src] of html.matchAll(/<img\s[^>]*src="([^"]+)"/g)) {
      const image=await fetch(new URL(src,s.url+'/'));assert.equal(image.status,200,src);
      assert.match(image.headers.get('content-type')||'',/^image\//);
    }
    const state=async()=> (await request(s,'/api/state')).value;
    const cmd=async (type,args={})=>{const p=await state();return request(s,'/api/command',{type,expectedRevision:p.revision,...args});};
    const create=await cmd('newProject',{name:'Luna'});assert.equal(create.status,200);const luna=create.value.projectId;
    const track=await cmd('addTrack',{kind:'video',name:'Plano extra'});assert.equal(track.status,200);
    const file=path.join(dir,'clip.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=25:d=0.5','-c:v','libx264',file]);
    const imp=await fetch(s.url+'/api/import?name=clip.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imp.status,200);const medium=await imp.json();
    assert.equal((await cmd('addClip',{clip:{id:'clip',mediaId:medium.id,trackId:'video-1',startMs:0,inMs:0,outMs:400}})).status,200);
    const second=await cmd('newProject',{name:'Sol'});assert.equal(second.status,200);const sol=second.value.projectId;
    let rows=(await request(s,'/api/projects')).value.projects;
    assert.ok(rows.some(p=>p.id===luna&&p.name==='Luna'&&!p.active));assert.ok(rows.some(p=>p.id===sol&&p.active));
    assert.equal((await cmd('deleteLibraryProject',{id:sol})).status,400);
    assert.equal((await cmd('renameLibraryProject',{id:luna,name:'Luna azul'})).status,200);
    assert.equal((await cmd('duplicateLibraryProject',{id:luna,name:'Copia'})).status,200);
    rows=(await request(s,'/api/projects')).value.projects;const copy=rows.find(p=>p.name==='Copia').id;
    const opened=await cmd('openLibraryProject',{id:luna});assert.equal(opened.status,200,JSON.stringify(opened.value));
    assert.equal(opened.value.projectName,'Luna azul');assert.ok(opened.value.tracks.some(t=>t.name==='Plano extra'));
    assert.equal(opened.value.clips[0].mediaId,medium.id);assert.equal(opened.value.media[0].offline,false);
    s.child.kill();await new Promise(r=>s.child.exitCode!==null?r():s.child.once('close',r));s=await startServer(dir);
    assert.equal((await state()).projectId,luna);
    const duplicate=await cmd('openLibraryProject',{id:copy});assert.equal(duplicate.status,200);assert.equal(duplicate.value.projectName,'Copia');
    assert.ok(duplicate.value.tracks.some(t=>t.name==='Plano extra'));
    assert.equal(duplicate.value.media[0].path,opened.value.media[0].path);
    const imported=await cmd('importLibraryTimeline',{id:luna,startMs:1200});
    assert.equal(imported.status,200,JSON.stringify(imported.value));
    assert.equal(imported.value.clips.at(-1).startMs,1200);
    assert.notEqual(imported.value.clips.at(-1).trackId,duplicate.value.clips[0].trackId);
    assert.equal(imported.value.media.at(-1).path,medium.path);
    const undone=await cmd('undo');assert.equal(undone.status,200);assert.equal(undone.value.clips.length,duplicate.value.clips.length);
    const redone=await cmd('redo');assert.equal(redone.status,200);assert.equal(redone.value.clips.at(-1).startMs,1200);
    assert.equal((await cmd('importLibraryTimeline',{id:copy,startMs:0})).status,400);
    const exportJob=await request(s,'/api/export',{format:'png',resolution:480,frameMs:1300});
    assert.equal(exportJob.status,200,JSON.stringify(exportJob.value));
    let rendered;
    for(let i=0;i<600;i++){rendered=(await request(s,'/api/jobs/'+exportJob.value.id)).value;if(rendered.status!=='running')break;await delay(100);}
    assert.equal(rendered.status,'complete',rendered.error);
    assert.equal((await cmd('deleteLibraryProject',{id:sol})).status,200);
    assert.ok(!(await request(s,'/api/projects')).value.projects.some(p=>p.id===sol));
    assert.equal((await request(s,'/api/command',{type:'openLibraryProject',id:luna,expectedRevision:0})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Eco de audio se valida, exporta con retardos y conserva la duración',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-echo-'));let s;
  try {
    const rate=48000,count=rate,buffer=Buffer.alloc(44+count*2);
    buffer.write('RIFF',0);buffer.writeUInt32LE(36+count*2,4);buffer.write('WAVEfmt ',8);buffer.writeUInt32LE(16,16);
    buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(rate,24);buffer.writeUInt32LE(rate*2,28);
    buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write('data',36);buffer.writeUInt32LE(count*2,40);
    for(let i=4800;i<5280;i++)buffer.writeInt16LE(Math.round(12000*Math.sin(2*Math.PI*1000*i/rate)),44+i*2);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=pulso.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:buffer});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>request(s,'/api/command',c);
    assert.equal((await cmd({type:'addClip',clip:{id:'a',mediaId:m.id,trackId:'audio-1',startMs:0,inMs:0,outMs:1000}})).status,200);
    assert.equal((await cmd({type:'setClipSettings',clipId:'a',settings:{audioEcho:{delayMs:0,repeats:2,decay:50,wet:60}}})).status,400);
    const echo={delayMs:100,repeats:2,decay:50,wet:60};
    const saved=await cmd({type:'setClipSettings',clipId:'a',settings:{audioEcho:echo}});
    assert.equal(saved.status,200,JSON.stringify(saved.value));assert.deepEqual(saved.value.clips[0].audioEcho,echo);
    const start=await request(s,'/api/export',{format:'wav'});assert.equal(start.status,200);
    let job;for(let i=0;i<600;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'echo.wav');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const {stdout}=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',out,'-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{encoding:'buffer'});
    const energy=(ms)=>{let sum=0;for(let i=ms*48;i<(ms+10)*48;i++)sum+=stdout.readFloatLE(i*4)**2;return Math.sqrt(sum);};
    const a=energy(100),b=energy(200),c=energy(300);
    assert.ok(a>0&&Math.abs(b/a-1)<.05&&Math.abs(c/a-.5)<.05,JSON.stringify([a,b,c]));
    assert.ok(Math.abs(stdout.length/4-rate)<10);
  } finally {await cleanup(s,dir);}
});

test('Monitores miden la composición en el tiempo solicitado y limpian temporales',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-scopes-'));let s;
  try {
    const file=path.join(dir,'red.mp4'),ff=process.env.FFMPEG||'ffmpeg';
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=160x90:r=30:d=1','-c:v','libx264',file]);
    s=await startServer(dir);
    const r=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(r.status,200);const m=await r.json();
    assert.equal((await request(s,'/api/command',{type:'setCanvas',canvas:'landscape'})).status,200);
    const command=await request(s,'/api/command',{type:'addClip',clip:{id:'red',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:500}});
    assert.equal(command.status,200,JSON.stringify(command.value));
    const measure=await request(s,'/api/video-scopes/analyze',{frameMs:100,includeBins:true});
    assert.equal(measure.status,200,JSON.stringify(measure.value));
    const {bins,samples,revision}=measure.value;
    assert.equal(revision,command.value.revision);assert.equal(samples,192*108);
    assert.ok(bins.histogram.r.slice(-6).reduce((a,b)=>a+b,0)>samples*.9);
    assert.ok(bins.histogram.b.slice(0,6).reduce((a,b)=>a+b,0)>samples*.9);
    assert.equal((await request(s,'/api/video-scopes/analyze',{frameMs:500})).status,400);
    assert.equal((await request(s,'/api/video-scopes/analyze',{frameMs:0,kind:'unknown'})).status,400);
    await request(s,'/api/command',{type:'setClipSettings',clipId:'red',settings:{saturation:0}});
    const summary=await request(s,'/api/video-scopes/analyze',{frameMs:0,kind:'vectorscope'});
    assert.equal(summary.status,200,JSON.stringify(summary.value));assert.equal(summary.value.bins,undefined);
    assert.equal((await request(s,'/api/state')).value.revision,summary.value.revision);
    assert.ok(summary.value.revision>revision);
    assert.deepEqual((await fs.readdir(path.join(dir,'exports'))).filter(x=>x.endsWith('.png')),[]);
  } finally {await cleanup(s,dir);}
});

test('Montaje al ritmo analiza, crea una pista reversible y protege la revisión',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-montage-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',audio=path.join(dir,'beats.wav'),video=path.join(dir,'red.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i',"aevalsrc='if(lt(mod(t,0.5),0.03),0.8*sin(2*PI*1000*t),0)':s=22050:d=4",audio]);
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=160x90:r=25:d=0.6','-c:v','libx264',video]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const imported=[];
    for(const f of [audio,video]){
      const r=await fetch(s.url+'/api/import?name='+path.basename(f),{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(f)});
      assert.equal(r.status,200);imported.push(await r.json());
    }
    const before=await cmd({type:'addClip',clip:{id:'music',mediaId:imported[0].id,trackId:'audio-1',startMs:500,inMs:250,outMs:3750}});
    const options={audioClipId:'music',mediaIds:[imported[1].id],every:1,minShotMs:250,sensitivity:.8,minGapMs:200};
    const start=await request(s,'/api/montage/analyze',options);assert.equal(start.status,200,JSON.stringify(start.value));
    let job;for(let i=0;i<400;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(50);}
    assert.equal(job.status,'complete',job.error);assert.ok(job.result.plan.cuts.length>=4);
    const {config,revision,plan}=job.result;assert.equal(revision,before.revision);
    const after=await cmd({type:'applyBeatMontage',config,expectedRevision:revision});
    assert.equal(after.tracks.length,before.tracks.length+1);
    const shots=after.clips.filter(c=>c.trackId===after.tracks.at(-1).id);
    assert.equal(shots.length,plan.shots.length);assert.ok(shots.every(c=>c.muted&&c.outMs<=imported[1].durationMs));
    assert.deepEqual(after.clips.find(c=>c.id==='music'),before.clips.find(c=>c.id==='music'));
    assert.equal((await request(s,'/api/command',{type:'applyBeatMontage',config,expectedRevision:revision})).status,400);
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.clips,before.clips);assert.deepEqual(undone.tracks,before.tracks);
    assert.equal((await request(s,'/api/montage/analyze',{...options,mediaIds:['missing']})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Exportación transparente conserva alfa en PNG, MOV y WebM',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-alpha-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'red.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=80x80:r=25:d=0.5','-c:v','libx264',source]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imported=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    await cmd({type:'addClip',clip:{id:'red',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:480}});
    await cmd({type:'setClipSettings',clipId:'red',settings:{opacityPct:50}});
    for(const format of ['png','mov','webm']) {
      const r=await request(s,'/api/export',{format,alpha:true,resolution:'canvas',fps:25,...(format==='png'?{frameMs:100}:{})});
      assert.equal(r.status,200,format+': '+JSON.stringify(r.value));
      let job;for(let i=0;i<600;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',format+': '+job.error);
      const file=path.join(dir,'alpha.'+format);await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const rgba=(await exec(ff,['-v','error',...(format==='webm'?['-c:v','libvpx-vp9']:[]),'-i',file,'-vf','format=rgba','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      const alpha=(x,y)=>rgba[(y*320+x)*4+3];
      assert.ok(alpha(5,5)<12,format+' fondo '+alpha(5,5));
      assert.ok(Math.abs(alpha(160,90)-128)<20,format+' centro '+alpha(160,90));
    }
    const still=async(frameMs=100)=>{
      const r=await request(s,'/api/export',{format:'png',alpha:true,resolution:'canvas',fps:25,frameMs});
      assert.equal(r.status,200,JSON.stringify(r.value));let job;
      for(let i=0;i<600;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const file=path.join(dir,'still.png');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      return (await exec(ff,['-v','error','-i',file,'-vf','format=rgba','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    };
    await cmd({type:'setClipSettings',clipId:'red',settings:{blendMode:'multiply'}});
    let rgba=await still(),center=(90*320+160)*4;
    assert.ok(rgba[center]>180 && Math.abs(rgba[center+3]-128)<20,'Mezcla sobre transparencia '+[...rgba.subarray(center,center+4)]);
    const blue=path.join(dir,'blue.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=blue:s=80x80:r=25:d=0.5','-c:v','libx264',blue]);
    const blueImport=await fetch(s.url+'/api/import?name=blue.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(blue)});
    const blueMedia=await blueImport.json(),track=(await cmd({type:'addTrack',kind:'video'})).tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'blue',mediaId:blueMedia.id,trackId:track,startMs:0,inMs:0,outMs:480}});
    await cmd({type:'setClipSettings',clipId:'blue',settings:{opacityPct:50,blendMode:'multiply'}});
    rgba=await still();
    assert.ok(rgba[center]>40&&rgba[center+2]>40&&Math.abs(rgba[center+3]-192)<20,'Dos capas transparentes '+[...rgba.subarray(center,center+4)]);
    await cmd({type:'delete',clipId:'blue'});
    await cmd({type:'addAdjustment',id:'grade',settings:{startMs:0,endMs:480,look:'mono'}});
    rgba=await still();assert.ok(rgba[3]<12 && Math.abs(rgba[center+3]-128)<20,'Ajuste conserva alfa');
    await cmd({type:'title',text:'Texto',startMs:0,endMs:480,size:160,x:.5,y:.15,color:'white',box:false});
    rgba=await still();let textPixels=0;
    for(let y=0;y<35;y++)for(let x=0;x<320;x++)if(rgba[(y*320+x)*4+3]>50)textPixels++;
    assert.ok(textPixels>10,'El título debe escribir el canal alfa');
    await cmd({type:'delete',clipId:'red'});
    await cmd({type:'title',text:'Revelado',startMs:0,endMs:480,size:100,x:.5,y:.85,color:'white',box:false,
      reveal:{unit:'character',enterMs:100,exitMs:0,easing:'linear'}});
    rgba=await still();let revealPixels=0;
    for(let y=130;y<180;y++)for(let x=0;x<320;x++)if(rgba[(y*320+x)*4+3]>50)revealPixels++;
    assert.ok(revealPixels>10,'El revelado debe escribir el canal alfa');
    const encoders=await request(s,'/api/alpha-encoders');assert.equal(encoders.status,200);
    assert.equal(encoders.value.mov,true);assert.equal(encoders.value.webm,true);
    const queued=await request(s,'/api/export-queue',{name:'Transparencia',options:{format:'webm',alpha:true,resolution:'canvas',fps:25}});
    assert.equal(queued.status,200,JSON.stringify(queued.value));assert.equal(queued.value.items.at(-1).format,'webm');
    await request(s,'/api/export-queue/action',{action:'resume'});
    let item;for(let i=0;i<600;i++){item=(await request(s,'/api/export-queue')).value.items.at(-1);if(item.status!=='queued'&&item.status!=='running')break;await delay(100);}
    assert.equal(item.status,'complete',item.error);assert.equal((await fetch(s.url+item.download)).status,200);
    const reimport=await fetch(s.url+'/api/import?name=alpha.webm',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(path.join(dir,'alpha.webm'))});
    assert.equal(reimport.status,200);const media=await reimport.json();assert.equal(media.hasAlpha,true);
    await cmd({type:'addClip',clip:{id:'reimport',mediaId:media.id,trackId:'video-1',startMs:1000,inMs:0,outMs:Math.min(480,media.durationMs)}});
    rgba=await still(1100);assert.ok(Math.abs(rgba[center+3]-128)<20,'Reimportación conserva alfa '+rgba[center+3]);
    assert.equal((await request(s,'/api/export',{format:'mp4',alpha:true})).status,400);
    assert.equal((await request(s,'/api/export',{format:'webm'})).status,400);
    assert.equal((await request(s,'/api/export',{format:'mov',alpha:true,encoderMode:'hardware'})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Narración local se previsualiza, importa y exporta como audio',
  {skip:process.platform!=='win32',timeout:120000},async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-narration-'));let s;
  try {
    s=await startServer(dir);
    const voices=await request(s,'/api/speech/voices');assert.equal(voices.status,200,JSON.stringify(voices.value));
    if(!voices.value.length){t.skip('No hay voces instaladas');return;}
    const voice=voices.value.find(v=>v.culture.startsWith('es'))||voices.value[0];
    const settings={text:'Esta narración se genera localmente.',voice:voice.name,rate:0,volume:90};
    const preview=await request(s,'/api/speech/preview',settings);assert.equal(preview.status,200,JSON.stringify(preview.value));
    const wav=Buffer.from(await (await fetch(s.url+preview.value.url)).arrayBuffer());assert.equal(wav.toString('ascii',0,4),'RIFF');
    const committed=await request(s,'/api/speech/commit',{id:preview.value.id});assert.equal(committed.status,200,JSON.stringify(committed.value));
    const m=committed.value;assert.equal(m.hasAudio,true);assert.ok(m.durationMs>500);
    const cmd=await request(s,'/api/command',{type:'addClip',clip:{id:'narration',mediaId:m.id,trackId:'audio-1',startMs:0,inMs:0,outMs:m.durationMs}});
    assert.equal(cmd.status,200,JSON.stringify(cmd.value));
    const start=await request(s,'/api/export',{format:'wav'});assert.equal(start.status,200);
    let job;for(let i=0;i<400;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    assert.equal(Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()).toString('ascii',0,4),'RIFF');
    assert.equal((await request(s,'/api/speech/preview',{...settings,voice:'No instalada'})).status,400);
    assert.equal((await request(s,'/api/speech/commit',{id:'../escape'})).status,400);
    assert.equal((await fetch(s.url+'/api/speech-media/invalid')).status,404);
    const generated=await request(s,'/api/speech/generate',settings);assert.equal(generated.status,200,JSON.stringify(generated.value));
    assert.equal(generated.value.hasAudio,true);
  }finally{await cleanup(s,dir);}
});

test('Las guías de lienzo se guardan, validan y deshacen',{timeout:60000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-guides-'));let s;
  try {
    s=await startServer(dir);
    const before=(await request(s,'/api/state')).value;
    const r=await request(s,'/api/command',{type:'setCanvasGuides',guides:{visible:true,layout:'grid',safe:'both',snap:true}});
    assert.equal(r.status,200,JSON.stringify(r.value));assert.equal(r.value.canvasGuides.layout,'grid');
    assert.equal((await request(s,'/api/command',{type:'setCanvasGuides',guides:{layout:'bad'}})).status,400);
    const undone=await request(s,'/api/command',{type:'undo'});assert.equal(undone.status,200);
    assert.deepEqual(undone.value.canvasGuides,before.canvasGuides);
  }finally{await cleanup(s,dir);}
});

test('Igualar color analiza fotogramas y exporta una corrección reversible',{timeout:90000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-match-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',files=[];
    for(const [name,color] of [['source','0x604040'],['reference','0x406080']]) {
      const file=path.join(dir,name+'.mp4');files.push(file);
      await exec(ff,['-v','error','-f','lavfi','-i','color=c='+color+':s=160x90:r=25:d=1.2','-c:v','libx264','-pix_fmt','yuv420p',file]);
    }
    s=await startServer(dir);const media=[];
    for(const file of files) {
      const r=await fetch(s.url+'/api/import?name='+path.basename(file),{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);media.push(await r.json());
    }
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    await cmd({type:'addClip',clip:{id:'c',mediaId:media[0].id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const analyze=await request(s,'/api/color-match/analyze',{clipId:'c',referenceMediaId:media[1].id,sourceMs:200,referenceMs:300});
    assert.equal(analyze.status,200,JSON.stringify(analyze.value));
    assert.equal((await request(s,'/api/color-match/analyze',{clipId:'c',referenceMediaId:'missing'})).status,400);
    const pixel=async()=>{
      const r=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:200,fps:25});
      assert.equal(r.status,200,JSON.stringify(r.value));let job;
      for(let i=0;i<400;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const file=path.join(dir,'frame.png');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const rgb=(await exec(ff,['-v','error','-i',file,'-vf','scale=1:1,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      return [...rgb];
    };
    const before=await pixel();
    await cmd({type:'setClipSettings',clipId:'c',expectedRevision:analyze.value.revision,settings:{colorMatch:analyze.value.colorMatch}});
    const after=await pixel();
    assert.ok(after[2]>before[2]+35&&after[0]<before[0]-15,JSON.stringify({before,after}));
    await cmd({type:'setClipSettings',clipId:'c',settings:{colorMatch:null}});
    const restored=await pixel();assert.ok(restored.every((v,i)=>Math.abs(v-before[i])<5));
  }finally{await cleanup(s,dir);}
});

test('Reducción de ruido local en vista previa, exportación y curvas de velocidad',{timeout:90000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-denoise-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'noise.wav');
    await exec(ff,['-v','error','-f','lavfi','-i','anoisesrc=color=white:amplitude=0.02:sample_rate=48000:duration=2',
      '-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=1',
      '-filter_complex','[1:a]volume=0.15,adelay=1000:all=1[voice];[0:a][voice]amix=inputs=2:normalize=0','-c:a','pcm_s16le',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=noise.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'noise',mediaId:m.id,trackId:'audio-1',startMs:0,inMs:0,outMs:2000}});
    const rms=async file=>{
      const b=(await exec(ff,['-v','error','-i',file,'-ac','1','-ar','48000','-f','s16le','pipe:1'],{encoding:'buffer'})).stdout;
      let sum=0,count=0;for(let i=24000;i<40000;i++){const v=b.readInt16LE(i*2);sum+=v*v;count++;}
      return Math.sqrt(sum/count);
    };
    const preview=await request(s,'/api/audio-preview',{mediaId:m.id,semitones:0,noiseReduction:100});
    assert.equal(preview.status,200,JSON.stringify(preview.value));
    const file=path.join(dir,'preview.flac');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+preview.value.url)).arrayBuffer()));
    const original=await rms(source),filtered=await rms(file);
    assert.ok(filtered<original*.9,'Ruido de vista previa '+filtered+' / '+original);
    assert.equal((await request(s,'/api/audio-preview',{mediaId:m.id,semitones:0,noiseReduction:101})).status,400);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'noise',settings:{noiseReduction:-1}})).status,400);
    await cmd({type:'setClipSettings',clipId:'noise',settings:{noiseReduction:100}});
    const render=async()=>{
      const start=await request(s,'/api/export',{format:'wav'});assert.equal(start.status,200,JSON.stringify(start.value));
      let job;for(let i=0;i<400;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const out=path.join(dir,'out.wav');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return out;
    };
    assert.ok(await rms(await render())<original*.9,'Ruido exportado');
    await cmd({type:'setClipSettings',clipId:'noise',settings:{pitchSemitones:3,speedCurve:[{at:0,rate:100},{at:1000,rate:120}]}});
    await render();
    await cmd({type:'setClipSettings',clipId:'noise',settings:{noiseReduction:0}});
  }finally{await cleanup(s,dir);}
});

test('Tono de audio conserva la duración en vista previa y exportación',{timeout:90000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-pitch-'));let s;
  try {
    assert.equal(validPitch(13),false);assert.equal(validPitch(1.5),false);assert.equal(pitchFilters(0),'');
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'tone.wav');
    await exec(ff,['-v','error','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=1.2',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=tone.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'tone',mediaId:m.id,trackId:'audio-1',startMs:0,inMs:0,outMs:1200}});
    const measure=async file=>{
      const pcm=(await exec(ff,['-v','error','-i',file,'-ac','1','-ar','48000','-f','s16le','pipe:1'],{encoding:'buffer'})).stdout;
      const samples=pcm.length/2,start=12000,end=Math.min(samples-1000,start+12000);let crossings=0;
      for(let i=start+1;i<end;i++)if(pcm.readInt16LE((i-1)*2)<=0&&pcm.readInt16LE(i*2)>0)crossings++;
      return {duration:samples/48000,hz:crossings*48000/(end-start)};
    };
    for(const [pitch,hz] of [[12,880],[-12,220]]) {
      const preview=await request(s,'/api/pitch-preview',{mediaId:m.id,semitones:pitch});
      assert.equal(preview.status,200,JSON.stringify(preview.value));
      const previewFile=path.join(dir,'preview'+pitch+'.flac');
      await fs.writeFile(previewFile,Buffer.from(await (await fetch(s.url+preview.value.url)).arrayBuffer()));
      const p=await measure(previewFile);assert.ok(Math.abs(p.duration-1.2)<.03,JSON.stringify(p));assert.ok(Math.abs(p.hz-hz)<12,JSON.stringify(p));
      assert.equal((await request(s,'/api/pitch-preview',{mediaId:m.id,semitones:pitch})).value.url,preview.value.url);
      await cmd({type:'setClipSettings',clipId:'tone',settings:{pitchSemitones:pitch,speedPct:150}});
      const start=await request(s,'/api/export',{format:'wav'});assert.equal(start.status,200,JSON.stringify(start.value));
      let job;for(let i=0;i<400;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const file=path.join(dir,'out'+pitch+'.wav');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const out=await measure(file);assert.ok(Math.abs(out.duration-.8)<.08,JSON.stringify(out));assert.ok(Math.abs(out.hz-hz)<15,JSON.stringify(out));
    }
    await cmd({type:'setClipSettings',clipId:'tone',settings:{pitchSemitones:7,speedCurve:[{at:0,rate:100},{at:1000,rate:150}]}});
    const ramp=await request(s,'/api/export',{format:'wav'});assert.equal(ramp.status,200);
    let job;for(let i=0;i<400;i++){job=(await request(s,'/api/jobs/'+ramp.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'tone',settings:{pitchSemitones:13}})).status,400);
    assert.equal((await request(s,'/api/pitch-preview',{mediaId:m.id,semitones:0})).status,400);
    assert.equal((await fetch(s.url+'/api/pitch-media/invalid')).status,404);
  }finally{await cleanup(s,dir);}
});

test('Gráficos en bucle exportan movimiento y conservan la fase al dividir',{timeout:90000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-loop-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const p=await cmd({type:'addSticker',stickerId:'arrow',startMs:500,durationMs:1000,scale:.6});
    const id=p.clips[0].id;
    const frame=async ms=>{
      const r=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:ms});assert.equal(r.status,200,JSON.stringify(r.value));
      let j;for(let i=0;i<400;i++){j=(await request(s,'/api/jobs/'+r.value.id)).value;if(j.status!=='running')break;await delay(100);}
      assert.equal(j.status,'complete',j.error);return Buffer.from(await (await fetch(s.url+j.download)).arrayBuffer());
    };
    const original=await frame(500);
    for(const type of loopTypes) {
      await cmd({type:'setClipSettings',clipId:id,settings:{loopMotion:{...defaultLoopMotion(type),periodMs:1000,strength:100}}});
      const moved=await frame(750);assert.notDeepEqual(moved,original,type+' debe mover el gráfico');
    }
    const split=await cmd({type:'split',clipId:id,atMs:750,newId:'right'});
    assert.equal(split.clips.find(c=>c.id==='right').loopMotion.phaseMs,250);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'right',settings:{loopMotion:{...defaultLoopMotion(),phaseMs:9999}}})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Contorno y sombra se exportan sobre la transparencia transformada',{timeout:60000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-surface-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'red.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=30:d=0.5','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imported=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    await cmd({type:'addClip',clip:{id:'surface-clip',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:500}});
    await cmd({type:'setTransform',clipId:'surface-clip',keyframes:[{timeMs:0,scale:.5,x:0,y:0}]});
    const surface={...defaultClipSurface(),strokeWidth:2,strokeColor:'#00ff00',shadowOpacity:100,shadowColor:'#0000ff',shadowBlur:1,shadowX:5,shadowY:5};
    await cmd({type:'setClipSettings',clipId:'surface-clip',settings:{surface}});
    const r=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:100});assert.equal(r.status,200,JSON.stringify(r.value));
    let job;for(let i=0;i<400;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const file=path.join(dir,'surface.png');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const rgb=(await exec(ff,['-v','error','-i',file,'-vf','format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    let green=0,blue=0;for(let i=0;i<rgb.length;i+=3){if(rgb[i+1]>130&&rgb[i]<80&&rgb[i+2]<80)green++;if(rgb[i+2]>100&&rgb[i]<80&&rgb[i+1]<80)blue++;}
    assert.ok(green>50,'Debe verse el contorno verde: '+green);assert.ok(blue>50,'Debe verse la sombra azul: '+blue);
    await cmd({type:'setClipSettings',clipId:'surface-clip',settings:{blendMode:'screen'}});
    const blended=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:100});assert.equal(blended.status,200);
    let b;for(let i=0;i<400;i++){b=(await request(s,'/api/jobs/'+blended.value.id)).value;if(b.status!=='running')break;await delay(100);}
    assert.equal(b.status,'complete',b.error);
  }finally{await cleanup(s,dir);}
});

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('Editar un corte vinculado conserva sincronía, automatización y deshacer',{timeout:120000,skip:!fsSync.existsSync(path.join(root,'blood','bloodcut-engine.exe'))},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-roll-'));let s;
  try{
    const file=path.join(dir,'source.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=160x90:r=25:d=5',
      '-f','lavfi','-i','sine=frequency=440:duration=5','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    for(const [id,trackId,startMs] of [['l','video-1',0],['la','audio-1',0],['r','video-1',2000],['ra','audio-1',2000]])
      await cmd({type:'addClip',clip:{id,mediaId:m.id,trackId,startMs,inMs:1000,outMs:3000}});
    await cmd({type:'linkClips',clipIds:['l','la']});await cmd({type:'linkClips',clipIds:['r','ra']});
    await cmd({type:'setVolumeKeyframes',clipId:'la',keyframes:[{timeMs:0,volumePct:0,easing:'easeIn'},{timeMs:1500,volumePct:100}]});
    const before=(await request(s,'/api/state')).value;
    const after=await cmd({type:'roll',leftClipId:'l',rightClipId:'r',offsetMs:400,expectedRevision:before.revision});
    for(const id of ['l','la'])assert.equal(after.clips.find(c=>c.id===id).outMs,3400);
    for(const id of ['r','ra']){const c=after.clips.find(c=>c.id===id);assert.equal(c.startMs,2400);assert.equal(c.inMs,1400);}
    assert.equal(after.clips.find(c=>c.id==='la').volumeKeyframes[0].easing,'easeIn');
    assert.equal((await request(s,'/api/command',{type:'roll',leftClipId:'l',rightClipId:'r',offsetMs:5000})).status,400);
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.clips,before.clips);
    await cmd({type:'marker',timeMs:2500,label:'Después'});
    await cmd({type:'title',text:'Título',startMs:2200,endMs:2800,size:80,x:.5,y:.5,color:'white',box:false});
    const globalBefore=(await request(s,'/api/state')).value;
    const ripple=await cmd({type:'rippleTrim',clipId:'l',side:'tail',offsetMs:-300,scope:'all'});
    for(const id of ['r','ra'])assert.equal(ripple.clips.find(c=>c.id===id).startMs,1700);
    assert.equal(ripple.markers.at(-1).timeMs,2200);
    assert.equal(ripple.titles.at(-1).startMs,1900);
    assert.deepEqual((await cmd({type:'undo'})).clips,globalBefore.clips);
    for(const [id,trackId] of [['t','video-1'],['ta','audio-1']])
      await cmd({type:'addClip',clip:{id,mediaId:m.id,trackId,startMs:4000,inMs:1000,outMs:3000}});
    await cmd({type:'linkClips',clipIds:['t','ta']});
    const slideBefore=(await request(s,'/api/state')).value;
    const slid=await cmd({type:'slide',leftClipId:'l',clipId:'r',rightClipId:'t',offsetMs:400,expectedRevision:slideBefore.revision});
    for(const id of ['l','la'])assert.equal(slid.clips.find(c=>c.id===id).outMs,3400);
    for(const id of ['r','ra']){const c=slid.clips.find(c=>c.id===id);assert.equal(c.startMs,2400);assert.equal(c.inMs,1000);assert.equal(c.outMs,3000);}
    for(const id of ['t','ta']){const c=slid.clips.find(c=>c.id===id);assert.equal(c.startMs,4400);assert.equal(c.inMs,1400);}
    assert.equal((await request(s,'/api/command',{type:'slide',leftClipId:'l',clipId:'r',rightClipId:'t',offsetMs:5000})).status,400);
    assert.deepEqual((await cmd({type:'undo'})).clips,slideBefore.clips);
  }finally{await cleanup(s,dir);}
});
async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function startServer(data) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root, env: {...process.env, BLOODCUT_PORT: String(port), BLOODCUT_DATA: data},
    stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true
  });
  let logs = '';
  child.stderr.on('data', d => logs += d);
  const url = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 100; i++) {
    try {
      const response = await fetch(url + '/api/session');
      if (response.ok) return {child, url, token: (await response.json()).token};
    } catch {}
    if (child.exitCode !== null) throw Error('Server exited: ' + logs);
    await delay(50);
  }
  child.kill(); throw Error('Server startup timed out: ' + logs);
}
async function request(s, route, payload) {
  const response = await fetch(s.url + route, {
    method: payload === undefined ? 'GET' : 'POST',
    headers: {'x-bloodcut-token': s.token, 'content-type': 'application/json'},
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  return {status: response.status, value: await response.json()};
}
async function cleanup(s, dir) {
  if (s) {s.child.kill(); await new Promise(r => s.child.exitCode !== null ? r() : s.child.once('close', r));}
  await fs.rm(dir, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
}

test('Curvas independientes de movimiento y opacidad coinciden en exportación y división',{timeout:120000,skip:!fsSync.existsSync(path.join(root,'blood','bloodcut-engine.exe'))},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-keygraph-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'white.png');
    await exec(ff,['-v','error','-f','lavfi','-i','color=white:s=320x180','-frames:v','1','-threads','1',file]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imp=await fetch(s.url+'/api/import?name=white.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'white',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const keyframes=[{timeMs:0,scale:.2,x:-.3,y:-.3,channelEasings:{x:{easing:'bezier',bezier:[.8,0,.9,0]},y:{easing:'bezier',bezier:[.1,1,.2,1]}}},
      {timeMs:1000,scale:.2,x:.3,y:.3}];
    const opacityKeyframes=[{timeMs:0,opacityPct:0,easing:'bezier',bezier:[.7,0,.3,1]},{timeMs:1000,opacityPct:100}];
    await cmd({type:'setKeyframeGraph',clipId:'white',keyframes,opacityKeyframes});
    const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:500});assert.equal(job.status,200);
    let j;for(let i=0;i<600;i++){j=(await request(s,'/api/jobs/'+job.value.id)).value;if(j.status!=='running')break;await delay(100);}
    assert.equal(j.status,'complete',j.error);
    const out=path.join(dir,'frame.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+j.download)).arrayBuffer()));
    const rgb=(await exec(ff,['-v','error','-i',out,'-vf','format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    let x=0,y=0,n=0,light=0;for(let j=0;j<180;j++)for(let i=0;i<320;i++)if(rgb[(j*320+i)*3]>65){x+=i;y+=j;light+=rgb[(j*320+i)*3];n++;}
    assert.ok(n>1000,'El cuadrado debe ser visible');
    assert.ok(light/n>90&&light/n<170,`La opacidad debe ser cercana al 50 %: ${light/n}`);
    const expected=sampleTransform(keyframes,500);assert.ok(Math.abs(x/n-320*(.5+expected.x))<4,`X ${x/n}`);
    assert.ok(Math.abs(y/n-180*(.5+expected.y))<4,`Y ${y/n}`);
    assert.ok(Math.abs(opacityAt({opacityKeyframes},500)-50)<1e-6);
    const split=await cmd({type:'split',clipId:'white',atMs:400,newId:'right'});
    const right=split.clips.find(c=>c.id==='right'),at=sampleTransform(right.keyframes,100);
    assert.ok(Math.abs(at.x-expected.x)<1e-6&&Math.abs(at.y-expected.y)<1e-6);
    assert.ok(Math.abs(opacityAt(right,100)-50)<1e-6);
    assert.equal((await request(s,'/api/command',{type:'setKeyframeGraph',clipId:'right',keyframes:[{timeMs:0,scale:1,x:0,y:0,channelEasings:{x:{easing:'bezier',bezier:[2,0]}}}]})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Efectos de video exportan cambios visibles y conservan las claves al extraer rangos',{timeout:120000,skip:!fsSync.existsSync(path.join(root,'blood','bloodcut-engine.exe'))},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-fx-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'pattern.png');
    await exec(ff,['-v','error','-f','lavfi','-i','testsrc2=size=320x180','-frames:v','1','-threads','1',file]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imp=await fetch(s.url+'/api/import?name=pattern.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'pattern',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:3000}});
    const frame=async()=>{
      const r=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:125});assert.equal(r.status,200,JSON.stringify(r.value));
      let j;for(let i=0;i<600;i++){j=(await request(s,'/api/jobs/'+r.value.id)).value;if(j.status!=='running')break;await delay(100);}
      assert.equal(j.status,'complete',j.error);
      const out=path.join(dir,'frame.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+j.download)).arrayBuffer()));
      return (await exec(ff,['-v','error','-i',out,'-vf','format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    };
    const base=await frame();
    await cmd({type:'addAdjustment',id:'fx',settings:{startMs:0,endMs:3000,videoEffect:{type:'pixelate',intensity:100,frequency:2,keys:[]}}});
    let fullPixelDelta=0;
    for(const type of ['pixelate','rgbSplit','vhs','flash','huePulse','blurPulse']) {
      await cmd({type:'updateAdjustment',id:'fx',settings:{videoEffect:{type,intensity:100,frequency:2,keys:[]}}});
      const output=await frame();let delta=0;for(let i=0;i<base.length;i++)delta+=Math.abs(base[i]-output[i]);
      assert.ok(delta/base.length>1,`${type} debe modificar la imagen (${delta/base.length})`);
      if(type==='pixelate')fullPixelDelta=delta;
    }
    await cmd({type:'updateAdjustment',id:'fx',settings:{videoEffect:{type:'pixelate',intensity:100,frequency:2,
      keys:[{timeMs:0,value:0},{timeMs:250,value:100}]}}});
    const half=await frame();let halfDelta=0;for(let i=0;i<base.length;i++)halfDelta+=Math.abs(base[i]-half[i]);
    assert.ok(halfDelta>fullPixelDelta*.3&&halfDelta<fullPixelDelta*.7,'La exportación debe interpolar la intensidad');
    await cmd({type:'updateAdjustment',id:'fx',settings:{videoEffect:{type:'flash',intensity:100,frequency:2,
      keys:[{timeMs:0,value:0,easing:'linear'},{timeMs:3000,value:100}]}}});
    const revision=(await request(s,'/api/state')).value.revision;
    const cut=await cmd({type:'removeTimelineRange',range:{startMs:1000,endMs:1500},mode:'extract',expectedRevision:revision});
    const parts=cut.adjustments.filter(a=>a.videoEffect).sort((a,b)=>a.startMs-b.startMs);
    assert.equal(parts.length,2);assert.equal(parts[1].videoEffect.phaseMs,1500);
  } finally {await cleanup(s,dir);}
});

test('Sincronización por audio mueve los ángulos y permite deshacer',{timeout:120000,skip:!fsSync.existsSync(path.join(root,'blood','bloodcut-engine.exe'))},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-sync-'));let s;
  try {
    const file=path.join(dir,'noise.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=160x90:r=25:d=3',
      '-f','lavfi','-i','anoisesrc=color=pink:seed=123:duration=3','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',file]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const r=await fetch(s.url+'/api/import?name=noise.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(r.status,200);const m=await r.json();
    const p=await cmd({type:'addTrack',kind:'video'}),track=p.tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'a',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:3000}});
    await cmd({type:'addClip',clip:{id:'b',mediaId:m.id,trackId:track,startMs:0,inMs:1000,outMs:3000}});
    const synced=await cmd({type:'syncAudio',clipIds:['a','b']});
    assert.equal(synced.clips.find(c=>c.id==='a').startMs,0);
    assert.ok(Math.abs(synced.clips.find(c=>c.id==='b').startMs-1000)<=2);
    const undone=await cmd({type:'undo'});assert.equal(undone.clips.find(c=>c.id==='b').startMs,0);
  } finally {await cleanup(s,dir);}
});

test('Montaje multicámara exporta los ángulos y un audio continuo, con deshacer',{timeout:120000,skip:!fsSync.existsSync(path.join(root,'blood','bloodcut-engine.exe'))},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-multicam-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const tracks=await cmd({type:'addTrack',kind:'video',name:'Ángulo B'}),bTrack=tracks.tracks.at(-1).id;
    for(const [color,hz,seconds,trackId,id,startMs] of [['red',440,1.5,'video-1','a',0],['green',880,1,bTrack,'b',250]]) {
      const file=path.join(dir,color+'.mp4');
      await exec(ff,['-v','error','-f','lavfi','-i',`color=${color}:s=320x180:r=30:d=${seconds}`,
        '-f','lavfi','-i',`sine=frequency=${hz}:duration=${seconds}`,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',file]);
      const r=await fetch(s.url+'/api/import?name='+color+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);const m=await r.json();
      await cmd({type:'addClip',clip:{id,mediaId:m.id,trackId,startMs,inMs:0,outMs:seconds*1000}});
    }
    const before=(await request(s,'/api/state')).value;
    const state=await cmd({type:'multicamCut',expectedRevision:before.revision,clipIds:['a','b'],audioClipId:'b',
      cuts:[{timeMs:250,clipId:'a'},{timeMs:750,clipId:'b'}]});
    assert.equal(state.revision,before.revision+1);
    assert.equal(state.clips.filter(c=>c.trackId==='video-1'&&c.muted).length,2);
    assert.equal(state.clips.filter(c=>state.tracks.find(t=>t.id===c.trackId)?.name==='Audio multicámara').length,1);
    const render=async(options,name)=>{
      const r=await request(s,'/api/export',{resolution:'canvas',...options});assert.equal(r.status,200,JSON.stringify(r.value));
      let job;for(let i=0;i<600;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const file=path.join(dir,name);
      await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return file;
    };
    for(const [ms,red] of [[100,true],[400,true],[900,false],[1300,true]]) {
      const file=await render({format:'png',frameMs:ms},ms+'.png');
      const rgb=(await exec(ff,['-v','error','-i',file,'-vf','scale=1:1,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      assert.ok(red?rgb[0]>150&&rgb[1]<80:rgb[1]>70&&rgb[0]<80,`Fotograma ${ms}: ${[...rgb]}`);
    }
    const wav=await render({format:'wav'},'master.wav');
    const pcm=(await exec(ff,['-v','error','-i',wav,'-ac','1','-ar','8000','-f','s16le','pipe:1'],{encoding:'buffer'})).stdout;
    function energy(hz,ms) {
      let re=0,im=0;for(let i=0;i<1600;i++){const v=pcm.readInt16LE((Math.round(ms*8)+i)*2),phase=2*Math.PI*hz*i/8000;
        re+=v*Math.cos(phase);im+=v*Math.sin(phase);}return Math.hypot(re,im);
    }
    assert.ok(energy(880,400)>energy(440,400)*5,'El audio maestro debe continuar sobre el primer ángulo');
    assert.ok(energy(880,900)>energy(440,900)*5,'El audio maestro debe continuar después del corte');
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.clips,before.clips);assert.deepEqual(undone.tracks,before.tracks);
  } finally {await cleanup(s,dir);}
});

test('Los compuestos conservan transparencia, audio, fuentes y se pueden desagrupar',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-compound-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';
    for(const color of ['red','green'])await exec(ff,['-v','error','-f','lavfi','-i','color='+color+':s=320x180:r=30:d=1',
      '-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',path.join(dir,color+'.mp4')]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    let state=await cmd({type:'addTrack',kind:'video',name:'Superposición'});
    const top=state.tracks.at(-1).id,media=[];
    for(const color of ['red','green']) {
      const r=await fetch(s.url+'/api/import?name='+color+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(path.join(dir,color+'.mp4'))});
      assert.equal(r.status,200);media.push(await r.json());
    }
    await cmd({type:'addClip',clip:{id:'bg',mediaId:media[1].id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    for(const [id,startMs] of [['r1',0],['r2',500]]) {
      await cmd({type:'addClip',clip:{id,mediaId:media[0].id,trackId:top,startMs,inMs:0,outMs:500}});
      await cmd({type:'setTransform',clipId:id,keyframes:[{timeMs:0,scale:.5,x:0,y:0}]});
    }
    state=(await request(s,'/api/state')).value;
    const created=await request(s,'/api/compound',{clipIds:['r1','r2'],name:'Grupo rojo',expectedRevision:state.revision});
    assert.equal(created.status,200,JSON.stringify(created.value));
    let result;for(let i=0;i<600;i++){result=(await request(s,'/api/jobs/'+created.value.id)).value;if(result.status!=='running')break;await delay(100);}
    assert.equal(result.status,'complete',result.error);
    state=(await request(s,'/api/state')).value;
    const wrapper=state.clips.find(c=>c.id===result.result.clipId),compound=state.media.find(m=>m.id===result.result.mediaId);
    assert.equal(compound.compound.clips.length,2);assert.ok(compound.hasAlpha);assert.ok(compound.hasAudio);
    const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:250});
    assert.equal(job.status,200,JSON.stringify(job.value));
    let out;for(let i=0;i<500;i++){out=(await request(s,'/api/jobs/'+job.value.id)).value;if(out.status!=='running')break;await delay(100);}
    assert.equal(out.status,'complete',out.error);
    const file=path.join(dir,'composed.png');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+out.download)).arrayBuffer()));
    const rgb=(await exec(ff,['-v','error','-i',file,'-vf','format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const pixel=(x,y)=>[...rgb.subarray((y*320+x)*3,(y*320+x)*3+3)];
    const corner=pixel(10,10),center=pixel(160,90);
    assert.ok(corner[1]>70&&corner[0]<60,'El fondo debe verse por la transparencia '+corner);
    assert.ok(center[0]>150&&center[1]<80,'El centro debe conservar el compuesto '+center);
    assert.equal((await request(s,'/api/command',{type:'removeMedia',mediaIds:[media[0].id]})).status,400);
    const outerJob=await request(s,'/api/compound',{clipIds:[wrapper.id],name:'Compuesto exterior',expectedRevision:state.revision});
    assert.equal(outerJob.status,200,JSON.stringify(outerJob.value));
    const waitJob=async id=>{let j;for(let i=0;i<600;i++){j=(await request(s,'/api/jobs/'+id)).value;if(j.status!=='running')break;await delay(100);}assert.equal(j.status,'complete',j.error);return j;};
    const outer=await waitJob(outerJob.value.id);
    state=(await request(s,'/api/state')).value;
    const oldOuter=state.media.find(m=>m.id===outer.result.mediaId).sha256;
    const edit=await request(s,'/api/compound',{mediaId:compound.id,changes:[{id:'r1',settings:{opacityPct:50,saturation:0,brightness:-20,flipX:true}}],expectedRevision:state.revision});
    assert.equal(edit.status,200,JSON.stringify(edit.value));await waitJob(edit.value.id);
    state=(await request(s,'/api/state')).value;
    assert.equal(state.media.find(m=>m.id===compound.id).compound.clips.find(c=>c.id==='r1').opacityPct,50);
    assert.equal(state.media.find(m=>m.id===compound.id).compound.clips.find(c=>c.id==='r1').saturation,0);
    assert.notEqual(state.media.find(m=>m.id===outer.result.mediaId).sha256,oldOuter);
    const bundle=await fetch(s.url+'/api/project/bundle',{headers:{'x-bloodcut-token':s.token}});
    assert.equal(bundle.status,200);
    const reopened=await fetch(s.url+'/api/project/import',{method:'POST',headers:{'x-bloodcut-token':s.token,'x-bloodcut-revision':String(state.revision)},body:await bundle.arrayBuffer()});
    assert.equal(reopened.status,200,await reopened.clone().text());state=await reopened.json();
    assert.ok(state.media.find(m=>m.id===compound.id).compound);
    state=await cmd({type:'unpackCompound',clipId:outer.result.clipId});
    state=await cmd({type:'unpackCompound',clipId:state.clips.find(c=>c.mediaId===compound.id).id});
    assert.equal(state.clips.length,3);assert.equal(state.clips.filter(c=>c.trackId===top).length,2);
  }finally{await cleanup(s,dir);}
});

test('WebVTT se importa de forma atómica y conserva marcas hasta editar el texto',{timeout:20000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-vtt-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    let state=await cmd({type:'importVtt',text:'WEBVTT\n\ncue-1\n00:01.000 --> 00:02.000 align:start\n<b>Hola</b>\n'});
    const cap=state.captions[0];
    assert.equal(cap.text,'Hola');assert.equal(cap.webvtt.raw,'<b>Hola</b>');
    assert.equal((await request(s,'/api/command',{type:'importVtt',text:'WEBVTT\n\nbad'})).status,400);
    state=await cmd({type:'updateCaption',id:cap.id,startMs:1200,endMs:2200,text:'Hola'});
    assert.equal(state.captions[0].webvtt.raw,'<b>Hola</b>');
    state=await cmd({type:'updateCaption',id:cap.id,startMs:1200,endMs:2200,text:'Adiós'});
    assert.equal(state.captions[0].webvtt.identifier,'cue-1');
    state=await cmd({type:'undo'});assert.equal(state.captions[0].webvtt.identifier,'cue-1');
  }finally{await cleanup(s,dir);}
});

test('El resaltado multilínea respeta la alineación y el tamaño tipográfico al exportar',{timeout:60000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-align-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:640,height:360}});
    const text='MMMMMMMM\nI',typography={...defaultTypography(),boxOpacity:0};
    let state=await cmd({type:'caption',text,startMs:0,endMs:2000,typography});
    const id=state.captions[0].id;
    await cmd({type:'setCaptionWordHighlight',id,settings:{color:'#ffffff',baseColor:'#ffffff'}});
    for(const align of ['left','center','right']) {
      await cmd({type:'updateCaption',id,text,startMs:0,endMs:2000,typography:{...typography,align}});
      const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:500});
      assert.equal(job.status,200,JSON.stringify(job.value));
      let result;for(let i=0;i<500;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
      assert.equal(result.status,'complete',result.error);
      const out=path.join(dir,align+'.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
      const rgb=(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',out,'-vf','format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:2*1024*1024})).stdout;
      const pixels=[];for(let p=0;p<rgb.length;p+=3)if(rgb[p]>170&&rgb[p+1]>170&&rgb[p+2]>170)pixels.push([p/3%640,Math.floor(p/3/640)]);
      assert.ok(pixels.length>100);
      const ys=pixels.map(p=>p[1]),mid=(Math.min(...ys)+Math.max(...ys))/2;
      const bounds=[pixels.filter(p=>p[1]<mid),pixels.filter(p=>p[1]>mid)].map(line=>[Math.min(...line.map(p=>p[0])),Math.max(...line.map(p=>p[0]))]);
      assert.ok(bounds[0][1]-bounds[0][0]>210,'El tamaño debe coincidir con la tipografía: '+JSON.stringify(bounds));
      const [a,b]=bounds;
      if(align==='left')assert.ok(Math.abs(a[0]-b[0])<8,JSON.stringify(bounds));
      if(align==='right')assert.ok(Math.abs(a[1]-b[1])<8,JSON.stringify(bounds));
      if(align==='center')assert.ok(Math.abs((a[0]+a[1])-(b[0]+b[1]))<10,JSON.stringify(bounds));
    }
  }finally{await cleanup(s,dir);}
});

test('El resaltado por palabras se edita, retima y exporta con color real',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-words-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:640,height:360}});
    let state=await cmd({type:'caption',text:'UNO DOS',startMs:0,endMs:2000});
    const id=state.captions[0].id;
    assert.equal((await request(s,'/api/command',{type:'setCaptionWordHighlight',id,settings:{words:[{startMs:0,endMs:3000}]}})).status,400);
    state=await cmd({type:'setCaptionWordHighlight',id,settings:{mode:'active',color:'#ff0000'}});
    assert.equal(state.captions[0].wordHighlight.words.length,2);
    state=await cmd({type:'textTiming',kind:'caption',id,startMs:0,endMs:4000});
    assert.equal(state.captions[0].wordHighlight.words[1].endMs,4000);
    const ff=process.env.FFMPEG||'ffmpeg',centers=[];
    for(const frameMs of [500,3000]) {
      const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs});
      assert.equal(job.status,200,JSON.stringify(job.value));
      let result;for(let i=0;i<500;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
      assert.equal(result.status,'complete',result.error);
      const out=path.join(dir,'frame-'+frameMs+'.png');
      await fs.writeFile(out,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
      const rgb=(await exec(ff,['-v','error','-i',out,'-vf','format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:2*1024*1024})).stdout;
      let sum=0,count=0;
      for(let p=0;p<rgb.length;p+=3)if(rgb[p]>150&&rgb[p+1]<80&&rgb[p+2]<80){sum+=(p/3)%640;count++;}
      assert.ok(count>20,'Debe haber texto rojo visible');centers.push(sum/count);
    }
    assert.ok(centers[1]>centers[0]+30,'El resaltado debe avanzar a la segunda palabra');
    state=await cmd({type:'setCaptionWordHighlight',id,settings:null});
    assert.equal(state.captions[0].wordHighlight,undefined);
  } finally {await cleanup(s,dir);}
});

test('Las transiciones en lote conservan vínculos, exportan y se deshacen juntas',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-transitions-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';
    for(const color of ['red','blue'])await exec(ff,['-v','error','-f','lavfi','-i','color='+color+':s=320x180:r=24:d=1.2',
      '-f','lavfi','-i','sine=frequency=440:duration=1.2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',path.join(dir,color+'.mp4')]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const media=[];
    for(const color of ['red','blue']) {
      const r=await fetch(s.url+'/api/import?name='+color+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(path.join(dir,color+'.mp4'))});
      assert.equal(r.status,200);media.push(await r.json());
    }
    let state;
    for(const [id,trackId,startMs,mediaId] of [
      ['v1','video-1',0,media[0].id],['v2','video-1',1000,media[1].id],['v3','video-1',2000,media[0].id],
      ['a1','audio-1',0,media[0].id],['a2','audio-1',1000,media[1].id]
    ])state=await cmd({type:'addClip',clip:{id,trackId,startMs,mediaId,inMs:0,outMs:1000}});
    await cmd({type:'linkClips',clipIds:['v1','a1']});state=await cmd({type:'linkClips',clipIds:['v2','a2']});
    const opts={type:'applyTransitionBatch',trackId:'video-1',clipIds:['v2','v3'],durationMs:300,transitionType:'dissolve',expectedRevision:state.revision};
    state=await cmd(opts);
    assert.equal(state.clips.find(c=>c.id==='v2').startMs,700);
    assert.equal(state.clips.find(c=>c.id==='a2').startMs,700);
    assert.equal(state.clips.find(c=>c.id==='v3').startMs,1400);
    const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:850});assert.equal(job.status,200);
    let result;for(let i=0;i<500;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
    assert.equal(result.status,'complete',result.error);
    const out=path.join(dir,'mix.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
    const pixel=(await exec(ff,['-v','error','-i',out,'-vf','crop=2:2:100:80,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok(pixel[0]>60&&pixel[2]>60,'La disolución debe mezclar rojo y azul');
    state=await cmd({type:'undo'});assert.equal(state.clips.find(c=>c.id==='v2').startMs,1000);
    assert.equal(state.clips.find(c=>c.id==='a2').startMs,1000);
  }finally{await cleanup(s,dir);}
});

test('Los diseños de títulos se guardan, aplican y exportan en una operación',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-titles-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const catalog=(await request(s,'/api/title-templates')).value;
    assert.ok(catalog.length>=6);
    let state=(await request(s,'/api/state')).value;
    const settings={...catalog[0].settings,headline:'Luna roja',subtitle:'',durationMs:1000};
    state=await cmd({type:'saveTitleTemplate',templateId:catalog[0].id,name:'Mi apertura',settings,expectedRevision:state.revision});
    const id=state.titleTemplates[0].id;
    assert.equal((await request(s,'/api/command',{type:'applyTitleTemplate',templateId:id,startMs:0,expectedRevision:0})).status,400);
    state=await cmd({type:'applyTitleTemplate',templateId:id,startMs:0,expectedRevision:state.revision});
    assert.equal(state.titles.length,1);assert.equal(state.titles[0].text,'Luna roja');assert.ok(state.titles[0].motion);
    const job=await request(s,'/api/export',{format:'png',resolution:720,frameMs:500});
    assert.equal(job.status,200,JSON.stringify(job.value));let result;
    for(let i=0;i<500;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
    assert.equal(result.status,'complete',result.error);
    const out=path.join(dir,'title.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
    const pixels=(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',out,'-vf','format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:10000000})).stdout;
    assert.ok(pixels.some(v=>v>100),'El título debe verse en la exportación');
    state=await cmd({type:'undo'});assert.equal(state.titles.length,0);assert.equal(state.titleTemplates.length,1);
    state=await cmd({type:'deleteTitleTemplate',id,expectedRevision:state.revision});assert.equal(state.titleTemplates.length,0);
  }finally{await cleanup(s,dir);}
});

test('Un look importado viaja con el proyecto y transforma la exportación',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-lut-'));let s;
  try{
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'red.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imp=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const lines=['LUT_3D_SIZE 2'];
    for(let b=0;b<2;b++)for(let g=0;g<2;g++)for(let r=0;r<2;r++)lines.push([b,g,r].join(' '));
    const revision=(await request(s,'/api/state')).value.revision;
    const imported=await cmd({type:'importColorLut',name:'Intercambio',cube:lines.join('\n'),expectedRevision:revision});
    const id=imported.colorLuts[0].id;
    await cmd({type:'setClipSettings',clipId:'c',settings:{lutId:id,lutStrength:100}});
    assert.equal((await request(s,'/api/command',{type:'deleteColorLut',id,expectedRevision:imported.revision+1})).status,400);
    const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:0});
    assert.equal(job.status,200,JSON.stringify(job.value));let result;
    for(let i=0;i<500;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
    assert.equal(result.status,'complete',result.error);
    const out=path.join(dir,'out.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
    const {stdout}=await exec(ff,['-v','error','-i',out,'-vf','crop=2:2:100:80,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(stdout[2]>200&&stdout[0]<50,'El rojo se convierte en azul');
    await cmd({type:'setClipSettings',clipId:'c',settings:{lutStrengthKeys:[{timeMs:0,strength:0,easing:'easeIn'},{timeMs:1000,strength:100}]}});
    const animated=await request(s,'/api/export',{format:'mp4',resolution:720,fps:24,quality:'small'});assert.equal(animated.status,200);
    let animation;for(let i=0;i<600;i++){animation=(await request(s,'/api/jobs/'+animated.value.id)).value;if(animation.status!=='running')break;await delay(100);}
    assert.equal(animation.status,'complete',animation.error);
    const movie=path.join(dir,'animated.mp4');await fs.writeFile(movie,Buffer.from(await (await fetch(s.url+animation.download)).arrayBuffer()));
    const pixel=async(t)=>(await exec(ff,['-v','error','-ss',String(t),'-i',movie,'-vf','scale=320:180,crop=2:2:100:80,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const early=await pixel(.04),mid=await pixel(.5),late=await pixel(.92);
    assert.ok(early[0]>180&&early[2]<60&&mid[0]>mid[2]&&late[2]>150,JSON.stringify([Array.from(early),Array.from(mid),Array.from(late)]));
    const split=await cmd({type:'split',clipId:'c',atMs:500,newId:'right'});
    assert.equal(split.clips.find(c=>c.id==='right').lutStrengthKeys[0].strength,25);
    const retimed=await cmd({type:'setClipSettings',clipId:'right',settings:{speedPct:200}});
    assert.equal(retimed.clips.find(c=>c.id==='right').lutStrengthKeys.at(-1).timeMs,250);
    await cmd({type:'undo'});await cmd({type:'undo'});
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'c',settings:{lutStrengthKeys:[{timeMs:1001,strength:50}]}})).status,400);
    const state=(await request(s,'/api/state')).value;
    const reopened=await cmd({type:'openProject',project:state});assert.equal(reopened.colorLuts[0].id,id);
    await cmd({type:'setClipSettings',clipId:'c',settings:{lutId:null}});
    await cmd({type:'deleteColorLut',id,expectedRevision:reopened.revision+1});
  }finally{await cleanup(s,dir);}
});

test('El recorte de origen se conserva y modifica los píxeles exportados',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-crop-'));let s;
  try{
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'colors.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=24:d=1,drawbox=x=160:y=0:w=160:h=180:color=blue:t=fill',
      '-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imp=await fetch(s.url+'/api/import?name=colors.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const sourceCrop={x:500,y:0,width:500,height:1000};
    const state=await cmd({type:'setClipSettings',clipId:'c',settings:{sourceCrop,fit:'cover'}});
    assert.deepEqual(state.clips[0].sourceCrop,sourceCrop);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'c',settings:{sourceCrop:{...sourceCrop,width:800}}})).status,400);
    const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:0});
    assert.equal(job.status,200,JSON.stringify(job.value));let result;
    for(let i=0;i<500;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
    assert.equal(result.status,'complete',result.error);
    const out=path.join(dir,'out.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
    const {stdout}=await exec(ff,['-v','error','-i',out,'-vf','crop=2:2:100:80,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(stdout[2]>200&&stdout[0]<50,'El recorte conserva solo la zona azul');
    const undone=await cmd({type:'undo'});assert.equal(undone.clips[0].sourceCrop??null,null);
  }finally{await cleanup(s,dir);}
});

test('El historial protege versiones, restaura proyectos y recupera un archivo dañado', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-recovery-'));let s;
  try {
    const source=path.join(dir,'source.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const state=async()=> (await request(s,'/api/state')).value;
    const cmd=async c=>{const r=await request(s,'/api/command',{expectedRevision:(await state()).revision,...c});assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const imp=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    const original=await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    assert.match(original.projectId,/^[a-f0-9-]{36}$/);
    await cmd({type:'recoveryCheckpoint',label:'Montaje aprobado'});
    const list=async()=> (await request(s,'/api/recovery')).value;
    const pinned=(await list()).snapshots.find(m=>m.pinned&&m.label==='Montaje aprobado');assert.ok(pinned);
    await cmd({type:'delete',clipId:'c'});
    const empty=await cmd({type:'newProject'});assert.notEqual(empty.projectId,original.projectId);
    const restored=await cmd({type:'restoreRecovery',id:pinned.id});
    assert.equal(restored.projectId,original.projectId);assert.equal(restored.clips[0].id,'c');
    const undone=await cmd({type:'undo'});assert.equal(undone.projectId,empty.projectId);
    assert.equal((await request(s,'/api/command',{type:'restoreRecovery',id:pinned.id,expectedRevision:0})).status,400);
    const file=path.join(dir,'recovery',pinned.id+'.project.json');
    await fs.writeFile(file,'corrupto');
    assert.equal((await request(s,'/api/command',{type:'restoreRecovery',id:pinned.id,expectedRevision:undone.revision})).status,400);
    await cmd({type:'deleteRecovery',id:pinned.id});
    const before=await list(),latest=before.snapshots[0];assert.ok(latest);
    s.child.kill();await new Promise(r=>s.child.exitCode!==null?r():s.child.once('close',r));s=null;
    await fs.writeFile(path.join(dir,'project.json'),'{ invalid');
    s=await startServer(dir);
    const recovered=await list();assert.equal(recovered.startupRecovered.id,latest.id);
    assert.equal((await state()).projectId,latest.projectId);
    assert.ok((await fs.readdir(dir)).some(f=>f.startsWith('project.json.corrupt-')));
  }finally{await cleanup(s,dir);}
});

test('La exportación respeta códec, frecuencia y opciones de audio disponibles', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-encoding-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',probe=process.env.FFPROBE||'ffprobe',source=path.join(dir,'source.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=30:d=0.5','-f','lavfi','-i','sine=frequency=440:duration=0.5',
      '-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    s=await startServer(dir);
    const caps=await request(s,'/api/encoders');assert.equal(caps.status,200);assert.equal(caps.value.h264,'libx264');
    const hardware=await request(s,'/api/hardware-encoders?codec=h264');assert.equal(hardware.status,200);
    assert.ok(Array.isArray(hardware.value.encoders));
    assert.equal((await request(s,'/api/hardware-encoders?codec=bad')).status,400);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imp=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:500}});
    const accelerated=await request(s,'/api/export',{resolution:'canvas',codec:'h264',encoderMode:'auto'});
    assert.equal(accelerated.status,200,JSON.stringify(accelerated.value));
    let acceleratedJob;for(let i=0;i<1000;i++){acceleratedJob=(await request(s,'/api/jobs/'+accelerated.value.id)).value;if(acceleratedJob.status!=='running')break;await delay(100);}
    assert.equal(acceleratedJob.status,'complete',acceleratedJob.error);assert.ok(acceleratedJob.encoder);
    for(const [codec,expected,format='mp4'] of [['h264','h264'],['hevc','hevc'],['av1','av1'],['hevc','hevc','mov']]) {
      if(!caps.value[codec])continue;
      const r=await request(s,'/api/export',{resolution:'canvas',fps:29.97,format,codec,videoKbps:codec==='h264'?500:0,audioKbps:128});
      assert.equal(r.status,200,JSON.stringify(r.value));
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const out=path.join(dir,codec+'.'+format);await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const info=JSON.parse((await exec(probe,['-v','error','-show_streams','-of','json',out])).stdout);
      assert.equal(info.streams.find(x=>x.codec_type==='video').codec_name,expected);
      if(codec==='hevc')assert.equal(info.streams.find(x=>x.codec_type==='video').codec_tag_string,'hvc1');
      assert.equal(info.streams.find(x=>x.codec_type==='video').r_frame_rate,'30000/1001');
      assert.equal(info.streams.find(x=>x.codec_type==='audio').codec_name,'aac');
    }
    for(const options of [{codec:'av1',format:'mov'},{videoKbps:50},{audioKbps:42},{codec:'bad'},{format:'gif',codec:'hevc'}])
      assert.equal((await request(s,'/api/export',options)).status,400,JSON.stringify(options));
  }finally{await cleanup(s,dir);}
});

test('La censura animada se exporta en su zona y conserva el movimiento al extraer', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-censor-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'white.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=white:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imp=await fetch(s.url+'/api/import?name=white.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const censor={mode:'solid',shape:'rectangle',strength:85,keys:[
      {timeMs:0,x:25,y:50,width:20,height:40,feather:0,easing:'linear'},
      {timeMs:1000,x:75,y:50,width:20,height:40,feather:0,easing:'linear'}]};
    await cmd({type:'addAdjustment',id:'mask',settings:{startMs:0,endMs:1000,name:'Censura',censor}});
    const bad=await request(s,'/api/command',{type:'updateAdjustment',id:'mask',settings:{censor:{...censor,shape:'bad'}}});
    assert.equal(bad.status,400);
    const render=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'small'});assert.equal(render.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async(t,x)=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','crop=2:2:'+x+':90,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout[0];
    assert.ok(await pixel(.04,85)<40,'La zona inicial cubre el lado izquierdo');
    assert.ok(await pixel(.04,240)>200,'El exterior permanece visible');
    assert.ok(await pixel(.92,235)<40,'La zona final sigue el movimiento');
    assert.ok(await pixel(.92,80)>200,'La zona anterior queda libre');
    const revision=(await request(s,'/api/state')).value.revision;
    const cut=await cmd({type:'removeTimelineRange',mode:'extract',range:{startMs:250,endMs:750},expectedRevision:revision});
    const parts=cut.adjustments.filter(a=>a.censor).sort((a,b)=>a.startMs-b.startMs);
    assert.equal(parts.length,2);
    assert.ok(Math.abs(parts[0].censor.keys.at(-1).x-37.5)<.01);
    assert.ok(Math.abs(parts[1].censor.keys[0].x-62.5)<.01);
    await cmd({type:'undo'});
    const striped=path.join(dir,'stripes.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i',"nullsrc=s=320x180:r=24:d=1,geq=lum='if(lt(mod(X,8),4),16,235)':cb=128:cr=128",
      '-c:v','libx264','-pix_fmt','yuv420p',striped]);
    const imp2=await fetch(s.url+'/api/import?name=stripes.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(striped)});
    assert.equal(imp2.status,200);const m2=await imp2.json();
    await cmd({type:'delete',clipId:'c'});
    await cmd({type:'addClip',clip:{id:'c2',mediaId:m2.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'updateAdjustment',id:'mask',settings:{censor:{...censor,mode:'blur',shape:'ellipse',strength:100,
      keys:[{...censor.keys[0],x:50,width:40,height:60,feather:20}]}}});
    const blur=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'high'});assert.equal(blur.status,200);
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+blur.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const variation=async x=>{
      const data=(await exec(ff,['-v','error','-ss','0.5','-i',out,'-frames:v','1','-vf','crop=16:2:'+x+':90,format=gray',
        '-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      return Math.max(...data)-Math.min(...data);
    };
    assert.ok(await variation(0)>150,'Las franjas exteriores permanecen nítidas');
    assert.ok(await variation(152)<60,'El interior de la elipse está desenfocado');
  }finally{await cleanup(s,dir);}
});

test('Los medios desconectados viajan con el proyecto y se reenlazan por huella', {timeout:120000}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-relink-'));let a,b;
  try {
    const source=path.join(dir,'source.wav'),wrong=path.join(dir,'wrong.wav'),ff=process.env.FFMPEG||'ffmpeg';
    for(const [file,hz] of [[source,440],[wrong,880]])
      await exec(ff,['-v','error','-f','lavfi','-i','sine=frequency='+hz+':duration=1',file]);
    a=await startServer(path.join(dir,'a'));b=await startServer(path.join(dir,'b'));
    const imp=await fetch(a.url+'/api/import?name=source.wav',{method:'POST',headers:{'x-bloodcut-token':a.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();assert.match(m.sha256,/^[a-f0-9]{64}$/);
    assert.equal((await request(a,'/api/command',{type:'addClip',clip:{id:'audio',mediaId:m.id,trackId:'audio-1',startMs:0,inMs:0,outMs:800}})).status,200);
    await fs.rm(m.path);
    const checked=await request(a,'/api/command',{type:'checkMedia'});assert.equal(checked.value.media[0].offline,true);
    assert.equal((await fetch(a.url+'/api/media/'+m.id)).status,404);
    const failed=await request(a,'/api/export',{format:'wav'});assert.equal(failed.status,400);assert.match(failed.value.error,/sin conexión/);
    const bundle=await fetch(a.url+'/api/project/bundle?key='+a.token);assert.equal(bundle.status,200);
    const upload=await fetch(b.url+'/api/project/import',{method:'POST',headers:{'x-bloodcut-token':b.token,'x-bloodcut-revision':'0'},body:await bundle.arrayBuffer()});
    const p=await upload.json();assert.equal(upload.status,200,JSON.stringify(p));assert.equal(p.media[0].offline,true);assert.equal(p.clips[0].id,'audio');
    const relink=async(file,revision,unverified=false)=>fetch(b.url+'/api/relink?'+new URLSearchParams({id:m.id,name:'source.wav',unverified:unverified?'1':'0'}),
      {method:'POST',headers:{'x-bloodcut-token':b.token,'x-bloodcut-revision':String(revision)},body:await fs.readFile(file)});
    const bad=await relink(wrong,p.revision);assert.equal(bad.status,400);assert.match((await bad.json()).error,/huella/);
    assert.equal((await relink(source,p.revision+1)).status,400);
    const good=await relink(source,p.revision);const restored=await good.json();assert.equal(good.status,200,JSON.stringify(restored));
    assert.equal(restored.media[0].id,m.id);assert.equal(restored.media[0].sha256,m.sha256);assert.equal(restored.media[0].offline,false);
    assert.deepEqual(restored.clips,p.clips);
    const render=await request(b,'/api/export',{format:'wav'});assert.equal(render.status,200);
    let job;for(let i=0;i<200;i++){job=(await request(b,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(50);}
    assert.equal(job.status,'complete',job.error);
    const undo=await request(b,'/api/command',{type:'undo'});assert.equal(undo.value.media[0].offline,true);
    const legacy=structuredClone(undo.value);delete legacy.media[0].sha256;
    const opened=await request(b,'/api/command',{type:'openProject',project:legacy});assert.equal(opened.status,200,JSON.stringify(opened.value));
    assert.equal((await relink(source,opened.value.revision)).status,400);
    const confirmed=await relink(source,opened.value.revision,true);assert.equal(confirmed.status,200,JSON.stringify(await confirmed.json()));
  } finally {
    for(const s of [a,b])if(s){s.child.kill();await new Promise(r=>s.child.exitCode!==null?r():s.child.once('close',r));}
    await fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
});

test('Detectar y dividir escenas respeta recortes, velocidad, vínculos e historial', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-scenes-'));let s;
  try {
    const source=path.join(dir,'scenes.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=1',
      '-f','lavfi','-i','color=blue:s=160x90:r=24:d=1','-f','lavfi','-i','color=white:s=160x90:r=24:d=1',
      '-f','lavfi','-i','sine=frequency=440:duration=3','-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]',
      '-map','[v]','-map','3:a','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',source]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=scenes.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'v',mediaId:m.id,trackId:'video-1',startMs:500,inMs:250,outMs:2750}});
    await cmd({type:'setClipSettings',clipId:'v',settings:{speedPct:200}});
    const p=await cmd({type:'detachAudio',clipId:'v',audioClipId:'a',link:true});
    const started=await request(s,'/api/scenes',{clipId:'v',threshold:.25,minGapMs:100});
    assert.equal(started.status,200,JSON.stringify(started.value));
    let job;for(let i=0;i<200;i++){job=(await request(s,'/api/jobs/'+started.value.id)).value;if(job.status!=='running')break;await delay(50);}
    assert.equal(job.status,'complete',job.error);assert.equal(job.result.cuts.length,2,JSON.stringify(job.result));
    const times=job.result.cuts.map(c=>c.atMs);
    assert.ok(Math.abs(times[0]-875)<30&&Math.abs(times[1]-1375)<30,JSON.stringify(times));
    assert.ok(job.result.cuts.every(c=>c.selectable));
    assert.equal((await request(s,'/api/command',{type:'splitScenes',clipId:'v',times,expectedRevision:p.revision-1})).status,400);
    assert.equal((await request(s,'/api/command',{type:'splitScenes',clipId:'v',times:[times[1],times[0]],expectedRevision:p.revision})).status,400);
    const split=await cmd({type:'splitScenes',clipId:'v',times,expectedRevision:p.revision});
    assert.equal(split.clips.length,6);
    for(const at of [500,...times]) {
      const pair=split.clips.filter(c=>c.startMs===at);
      assert.equal(pair.length,2);assert.ok(pair[0].linkId&&pair[0].linkId===pair[1].linkId);
    }
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.clips,p.clips);
    assert.equal((await request(s,'/api/scenes',{clipId:'v',threshold:2,minGapMs:100})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Detectar pulsos y crear marcadores respeta el tiempo del clip y el historial', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-beats-'));let s;
  try {
    const source=path.join(dir,'beats.wav');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i',
      "aevalsrc='if(lt(mod(t,0.5),0.03),0.8*sin(2*PI*1000*t),0)':s=22050:d=4",source]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=beats.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'audio',mediaId:m.id,trackId:'audio-1',startMs:500,inMs:250,outMs:3750}});
    const p=await cmd({type:'setClipSettings',clipId:'audio',settings:{speedPct:200}});
    const started=await request(s,'/api/beats',{clipId:'audio',sensitivity:.8,minGapMs:200});assert.equal(started.status,200);
    let job;for(let i=0;i<300;i++){job=(await request(s,'/api/jobs/'+started.value.id)).value;if(job.status!=='running')break;await delay(50);}
    assert.equal(job.status,'complete',job.error);assert.ok(job.result.times.length>=6,JSON.stringify(job.result));
    assert.ok(job.result.times.every(t=>t>=500&&t<=2250));assert.ok(Math.abs(job.result.bpm-240)<=5,JSON.stringify(job.result));
    assert.equal((await request(s,'/api/command',{type:'addBeatMarkers',times:job.result.times,expectedRevision:p.revision-1})).status,400);
    const marked=await cmd({type:'addBeatMarkers',times:job.result.times,expectedRevision:p.revision});
    assert.equal(marked.markers.length,job.result.times.length);
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.markers,p.markers);
    assert.equal((await request(s,'/api/beats',{clipId:'audio',sensitivity:2})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Pantalla dividida exporta las celdas y conserva tiempos e historial', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-layout-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const media=[];
    for(const color of ['red','blue']) {
      const file=path.join(dir,color+'.mp4');
      await exec(ff,['-v','error','-f','lavfi','-i','color='+color+':s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',file]);
      const r=await fetch(s.url+'/api/import?name='+color+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);media.push(await r.json());
    }
    const tracks=await cmd({type:'addTrack',kind:'video'});
    await cmd({type:'addClip',clip:{id:'red',mediaId:media[0].id,trackId:'video-1',startMs:0,inMs:0,outMs:900}});
    const state=await cmd({type:'addClip',clip:{id:'blue',mediaId:media[1].id,trackId:tracks.tracks.at(-1).id,startMs:0,inMs:0,outMs:900}});
    const args={type:'applySplitLayout',layout:'columns',clipIds:['red','blue'],replace:true,expectedRevision:state.revision};
    assert.equal((await request(s,'/api/command',{...args,replace:false})).status,400);
    assert.equal((await request(s,'/api/command',{...args,clipIds:['red','red']})).status,400);
    const p=await cmd(args);assert.deepEqual(p.clips.map(c=>c.startMs),[0,0]);
    const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:200,fps:24});assert.equal(job.status,200);
    let done;for(let i=0;i<200;i++){done=(await request(s,'/api/jobs/'+job.value.id)).value;if(done.status!=='running')break;await delay(50);}
    assert.equal(done.status,'complete',done.error);
    const out=path.join(dir,'layout.png');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+done.download)).arrayBuffer()));
    const pixel=async x=>(await exec(ff,['-v','error','-i',out,'-vf','crop=2:2:'+x+':90,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const left=await pixel(80),right=await pixel(240);
    assert.ok(left[0]>left[2]+100,JSON.stringify([...left]));assert.ok(right[2]>right[0]+100,JSON.stringify([...right]));
    const undo=await cmd({type:'undo'});assert.deepEqual(undo.clips,state.clips);
  } finally {await cleanup(s,dir);}
});

test('Estilos de texto personalizados se guardan y aplican en lote sin alterar tiempos', {timeout:30000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-text-styles-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'caption',text:'Uno',startMs:0,endMs:500,style:'highlight'});
    let p=await cmd({type:'caption',text:'Dos',startMs:500,endMs:1000});
    const [a,b]=p.captions;
    p=await cmd({type:'saveTextStyle',kind:'caption',sourceId:a.id,name:'Mi estilo',expectedRevision:p.revision});
    const style=p.textStyles[0];assert.equal(style.captionStyle,'highlight');
    const before=structuredClone(p.captions);
    assert.equal((await request(s,'/api/command',{type:'applyTextStyle',kind:'title',ids:[b.id],styleId:style.id,expectedRevision:p.revision})).status,400);
    p=await cmd({type:'applyTextStyle',kind:'caption',ids:[a.id,b.id],styleId:style.id,expectedRevision:p.revision});
    assert.ok(p.captions.every(c=>c.style==='highlight'));
    assert.deepEqual(p.captions.map(c=>[c.id,c.text,c.startMs,c.endMs]),before.map(c=>[c.id,c.text,c.startMs,c.endMs]));
    p=await cmd({type:'renameTextStyle',id:style.id,name:'Renombrado',expectedRevision:p.revision});
    assert.equal(p.textStyles[0].name,'Renombrado');
    const opened=await cmd({type:'openProject',project:p});assert.equal(opened.textStyles[0].name,'Renombrado');
    p=await cmd({type:'deleteTextStyle',id:style.id,expectedRevision:opened.revision});assert.equal(p.textStyles.length,0);
    const undo=await cmd({type:'undo'});assert.equal(undo.textStyles[0].id,style.id);
    p=await cmd({type:'title',text:'Título',startMs:0,endMs:1000,size:96,x:.4,y:.3,color:'coral',box:true});
    const title=p.titles[0];
    p=await cmd({type:'saveTextStyle',kind:'title',sourceId:title.id,name:'Título propio',expectedRevision:p.revision});
    const titleStyle=p.textStyles.at(-1);
    p=await cmd({type:'title',text:'Otro',startMs:1000,endMs:2000,size:50,x:.5,y:.5,color:'white',box:false});
    p=await cmd({type:'applyTextStyle',kind:'title',ids:[p.titles[1].id],styleId:titleStyle.id,expectedRevision:p.revision});
    assert.equal(p.titles[1].size,96);assert.equal(p.titles[1].color,'coral');assert.equal(p.titles[1].x,.5);
  } finally {await cleanup(s,dir);}
});

test('Levantar y extraer rangos conserva vínculos, textos y deshacer', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-range-edit-'));let s;
  try {
    const source=path.join(dir,'av.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=3',
      '-f','lavfi','-i','sine=frequency=440:duration=3','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=av.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'v',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:3000}});
    await cmd({type:'detachAudio',clipId:'v',audioClipId:'a',link:true});
    await cmd({type:'caption',text:'Texto',startMs:500,endMs:2500});
    await cmd({type:'title',text:'Animado',startMs:500,endMs:2500,size:80,x:.5,y:.5,color:'white',box:false,animation:'fade',animationMs:500});
    await cmd({type:'addAdjustment',id:'grade',settings:{startMs:500,endMs:2500,look:'mono'}});
    await cmd({type:'marker',timeMs:1500,label:'Dentro'});
    await cmd({type:'marker',timeMs:2500,label:'Después'});
    const original=await cmd({type:'setWorkRange',range:{startMs:1000,endMs:2000}});
    const lift=await cmd({type:'removeTimelineRange',mode:'lift',expectedRevision:original.revision});
    assert.equal(lift.clips.length,4);assert.equal(lift.captions.length,2);assert.deepEqual(lift.markers,original.markers);
    assert.ok(lift.clips.some(c=>c.startMs===2000&&c.inMs===2000));
    await cmd({type:'undo'});
    const restored=(await request(s,'/api/state')).value;
    const cut=await cmd({type:'removeTimelineRange',mode:'extract',expectedRevision:restored.revision});
    assert.equal(cut.clips.length,4);
    assert.deepEqual(cut.captions.map(c=>[c.startMs,c.endMs]),[[500,1000],[1000,1500]]);
    assert.deepEqual(cut.adjustments.map(c=>[c.startMs,c.endMs]),[[500,1000],[1000,1500]]);
    assert.deepEqual(titleMotion(cut.titles[1],1200),titleMotion(original.titles[0],2200));
    assert.deepEqual(cut.markers.map(m=>[m.label,m.timeMs]),[['Después',1500]]);
    for(const at of [0,1000]){const pair=cut.clips.filter(c=>c.startMs===at);assert.equal(pair.length,2);assert.ok(pair[0].linkId&&pair[0].linkId===pair[1].linkId);}
    assert.equal(cut.workRange,null);
    const undo=await cmd({type:'undo'});assert.deepEqual(undo.clips,original.clips);
    await cmd({type:'setTrack',trackId:'video-1',muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',{type:'removeTimelineRange',mode:'extract',range:{startMs:1000,endMs:2000},expectedRevision:undo.revision+1})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Los paquetes portátiles conservan medios y edición en otra instalación', {timeout:120000}, async()=>{
  const rootDir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-bundle-'));
  const aDir=path.join(rootDir,'a'),bDir=path.join(rootDir,'b');let a,b;
  try {
    await fs.mkdir(aDir);await fs.mkdir(bDir);
    const source=path.join(rootDir,'source.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=1','-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    a=await startServer(aDir);b=await startServer(bDir);
    const imported=await fetch(a.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':a.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const clip=await request(a,'/api/command',{type:'addClip',clip:{id:'portable-clip',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:800}});
    assert.equal(clip.status,200);
    const caption=await request(a,'/api/command',{type:'caption',startMs:0,endMs:700,text:'Portátil'});
    assert.equal(caption.status,200);
    const range=await request(a,'/api/command',{type:'setWorkRange',range:{startMs:100,endMs:600}});assert.equal(range.status,200);
    assert.equal((await fetch(a.url+'/api/project/bundle')).status,403);
    const download=await fetch(a.url+'/api/project/bundle?key='+a.token);
    assert.equal(download.status,200);
    const bundle=Buffer.from(await download.arrayBuffer());assert.equal(bundle.subarray(0,4).toString('hex'),'504b0304');
    const upload=revision=>fetch(b.url+'/api/project/import',{method:'POST',headers:{'x-bloodcut-token':b.token,'x-bloodcut-revision':String(revision)},body:bundle});
    assert.equal((await upload(99)).status,400);
    assert.equal((await request(b,'/api/state')).value.revision,0);
    assert.equal((await fs.readdir(path.join(bDir,'media'))).length,0,'Un conflicto limpia las copias');
    const response=await upload(0);const restored=await response.json();assert.equal(response.status,200,JSON.stringify(restored));
    assert.equal(restored.clips[0].id,'portable-clip');assert.equal(restored.captions[0].text,'Portátil');
    assert.deepEqual(restored.workRange,{startMs:100,endMs:600});
    assert.equal(restored.media[0].id,m.id);assert.notEqual(restored.media[0].path,m.path);
    assert.equal(path.dirname(restored.media[0].path),path.join(bDir,'media'));
    await fs.rm(m.path);await fs.rm(source);
    const media=await fetch(b.url+'/api/media/'+m.id);assert.equal(media.status,200);assert.ok((await media.arrayBuffer()).byteLength>100);
    const render=await request(b,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(render.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(b,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const zip=new ZipFile(),chunks=[];const bad=new Promise((resolve,reject)=>{zip.outputStream.on('data',c=>chunks.push(c));zip.outputStream.on('end',()=>resolve(Buffer.concat(chunks)));zip.outputStream.on('error',reject);});
    zip.addBuffer(Buffer.from('{}'),'unexpected.txt');zip.end();
    const invalid=await fetch(b.url+'/api/project/import',{method:'POST',headers:{'x-bloodcut-token':b.token,'x-bloodcut-revision':String(restored.revision)},body:await bad});
    assert.equal(invalid.status,400);assert.equal((await request(b,'/api/state')).value.revision,restored.revision);
  } finally {
    for(const s of [a,b])if(s){s.child.kill();await new Promise(r=>s.child.exitCode!==null?r():s.child.once('close',r));}
    await fs.rm(rootDir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
});

test('Los clips vinculados se mueven, recortan y dividen juntos de forma atómica', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-links-'));let s;
  try {
    const source=path.join(dir,'source.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=160x90:r=24:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'v',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1500}});
    let p=await cmd({type:'detachAudio',clipId:'v',audioClipId:'a',link:true});
    assert.ok(p.clips[0].linkId);assert.equal(p.clips[0].linkId,p.clips[1].linkId);
    const audioTrack=p.clips[1].trackId;
    p=await cmd({type:'move',clipId:'v',trackId:'video-1',startMs:500});
    assert.ok(p.clips.every(c=>c.startMs===500));
    p=await cmd({type:'addTrack',kind:'video'});const videoTrack=p.tracks.at(-1).id;
    p=await cmd({type:'move',clipId:'v',trackId:videoTrack,startMs:500});
    assert.equal(p.clips.find(c=>c.id==='v').trackId,videoTrack);
    assert.equal(p.clips.find(c=>c.id==='a').trackId,audioTrack);
    p=await cmd({type:'move',clipId:'v',trackId:'video-1',startMs:500});
    p=await cmd({type:'duplicate',clipId:'v',newId:'v-copy',startMs:2000});
    assert.equal(p.clips.length,4);
    assert.notEqual(p.clips.find(c=>c.id==='v-copy').linkId,p.clips.find(c=>c.id==='v').linkId);
    p=await cmd({type:'delete',clipId:'v-copy'});assert.equal(p.clips.length,2);
    p=await cmd({type:'setClipSettings',clipId:'v',settings:{speedPct:200}});
    assert.ok(p.clips.every(c=>c.speedPct===200));
    p=await cmd({type:'setClipSettings',clipId:'v',settings:{speedPct:100}});
    p=await cmd({type:'trim',clipId:'v',inMs:200,outMs:1300,startMs:700});
    assert.ok(p.clips.every(c=>c.startMs===700&&c.inMs===200&&c.outMs===1300));
    await cmd({type:'setTrack',trackId:audioTrack,muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',{type:'split',clipId:'v',atMs:1200,newId:'vr'})).status,400);
    await cmd({type:'setTrack',trackId:audioTrack,muted:false,hidden:false,locked:false});
    p=await cmd({type:'split',clipId:'v',atMs:1200,newId:'vr'});
    assert.equal(p.clips.length,4);
    const left=p.clips.filter(c=>c.startMs===700),right=p.clips.filter(c=>c.startMs===1200);
    assert.equal(left.length,2);assert.equal(right.length,2);
    assert.equal(left[0].linkId,left[1].linkId);assert.equal(right[0].linkId,right[1].linkId);
    assert.notEqual(left[0].linkId,right[0].linkId);
    p=await cmd({type:'unlinkClips',clipIds:['vr']});
    assert.ok(p.clips.filter(c=>c.startMs===1200).every(c=>!c.linkId));
    p=await cmd({type:'move',clipId:'vr',trackId:'video-1',startMs:1500});
    assert.equal(p.clips.find(c=>c.id==='vr').startMs,1500);
    assert.equal(p.clips.filter(c=>c.startMs===1200).length,1);
    p=await cmd({type:'delete',clipId:'v'});assert.equal(p.clips.length,2);
    p=await cmd({type:'undo'});assert.equal(p.clips.length,4);
    const independent=p.clips.filter(c=>!c.linkId);
    assert.equal((await request(s,'/api/command',{type:'linkClips',clipIds:independent.map(c=>c.id)})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Las capas de ajuste afectan solo las pistas inferiores durante su intervalo', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-adjust-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';
    for(const [name,color,d] of [['red','red',2],['blue','blue',.5]]) {
      await exec(ff,['-v','error','-f','lavfi','-i','color='+color+':s=160x90:r=24:d='+d,'-c:v','libx264','-pix_fmt','yuv420p',path.join(dir,name+'.mp4')]);
    }
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const upload=async name=>{
      const r=await fetch(s.url+'/api/import?name='+name+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(path.join(dir,name+'.mp4'))});
      assert.equal(r.status,200);return r.json();
    };
    const red=await upload('red'),blue=await upload('blue');
    await cmd({type:'setCanvas',canvas:'landscape'});
    await cmd({type:'addClip',clip:{id:'red',mediaId:red.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});
    let p=await cmd({type:'addAdjustment',id:'grade',settings:{startMs:500,endMs:1500,look:'mono'}});
    const grade=p.adjustments[0];assert.equal(grade.id,'grade');
    p=await cmd({type:'addTrack',kind:'video'});const top=p.tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'blue',mediaId:blue.id,trackId:top,startMs:1000,inMs:0,outMs:500}});
    assert.equal((await request(s,'/api/command',{type:'updateAdjustment',id:'grade',settings:{endMs:400}})).status,400);
    assert.equal((await request(s,'/api/command',{type:'updateAdjustment',id:'grade',settings:{trackId:'video-1'}})).status,400);
    await cmd({type:'setTrack',trackId:grade.trackId,muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',{type:'deleteAdjustment',id:'grade'})).status,400);
    await cmd({type:'setTrack',trackId:grade.trackId,muted:false,hidden:false,locked:false});
    const render=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(render.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'grade.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async t=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','crop=2:2:iw/2:ih/2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout.subarray(0,3);
    const before=await pixel(.2),graded=await pixel(.75),above=await pixel(1.2),after=await pixel(1.8);
    assert.ok(before[0]>before[1]+100);assert.ok(Math.max(...graded)-Math.min(...graded)<12,JSON.stringify([...graded]));
    assert.ok(above[2]>above[0]+100,JSON.stringify([...above]));assert.ok(after[0]>after[1]+100);
    const curves=defaultCurves();curves.master[0].y=80;
    await cmd({type:'updateAdjustment',id:'grade',settings:{look:'normal',colorCurves:curves,blur:20}});
    const rerender=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+rerender.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const curved=await pixel(.75);assert.ok(curved[1]>before[1]+35,JSON.stringify([...curved]));
    p=await cmd({type:'updateAdjustment',id:'grade',settings:{enabled:false}});assert.equal(p.adjustments[0].enabled,false);
    p=await cmd({type:'deleteAdjustment',id:'grade'});assert.equal(p.adjustments.length,0);
    p=await cmd({type:'undo'});assert.equal(p.adjustments.length,1);
  }finally{await cleanup(s,dir);}
});

test('La exportación por rango conserva video y audio en su posición', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-range-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';
    for(const [color,hz] of [['red',440],['blue',880]])await exec(ff,['-v','error','-f','lavfi','-i','color='+color+':s=160x160:r=24:d=1','-f','lavfi','-i','sine=frequency='+hz+':duration=1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',path.join(dir,color+'.mp4')]);
    s=await startServer(dir);const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:160,height:160}});
    for(const [i,color] of ['red','blue'].entries()){
      const r=await fetch(s.url+'/api/import?name='+color+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(path.join(dir,color+'.mp4'))});
      assert.equal(r.status,200);const m=await r.json();await cmd({type:'addClip',clip:{id:color,mediaId:m.id,trackId:'video-1',startMs:i*1000,inMs:0,outMs:1000}});
    }
    await cmd({type:'setWorkRange',range:{startMs:1000,endMs:1500}});
    assert.equal((await request(s,'/api/command',{type:'setWorkRange',range:{startMs:1500,endMs:1000}})).status,400);
    assert.equal((await request(s,'/api/export',{range:{startMs:0,endMs:3000}})).status,400);
    const render=async (format,range)=>{
      const r=await request(s,'/api/export',{format,range,resolution:'canvas',fps:24,quality:'small'});assert.equal(r.status,200,JSON.stringify(r.value));
      let j;for(let i=0;i<1000;i++){j=(await request(s,'/api/jobs/'+r.value.id)).value;if(j.status!=='running')break;await delay(100);}
      assert.equal(j.status,'complete',j.error);const out=path.join(dir,'out.'+format);await fs.writeFile(out,Buffer.from(await (await fetch(s.url+j.download)).arrayBuffer()));return out;
    };
    const video=await render('mp4','work');
    const probe=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_format','-show_streams','-of','json',video])).stdout);
    assert.ok(Math.abs(+probe.format.duration-.5)<.08);assert.ok(probe.streams.some(x=>x.codec_type==='audio'));
    const pixel=(await exec(ff,['-v','error','-i',video,'-frames:v','1','-vf','scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok(pixel[2]>pixel[0]+100,JSON.stringify([...pixel.subarray(0,3)]));
    const wav=await render('wav',{startMs:1000,endMs:1500});
    const pcm=(await exec(ff,['-v','error','-i',wav,'-ac','1','-ar','48000','-f','f32le','pipe:1'],{encoding:'buffer'})).stdout;
    const samples=new Float32Array(pcm.buffer,pcm.byteOffset,Math.floor(pcm.length/4));
    let crossings=0;for(let i=1;i<samples.length;i++)if(samples[i-1]<=0&&samples[i]>0)crossings++;
    assert.ok(Math.abs(crossings/(samples.length/48000)-880)<12,'Frecuencia '+crossings/(samples.length/48000));
    await cmd({type:'move',clipId:'blue',trackId:'video-1',startMs:1500});
    const gapVideo=await render('mp4',{startMs:1050,endMs:1350});
    const black=(await exec(ff,['-v','error','-i',gapVideo,'-frames:v','1','-vf','scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok([...black.subarray(0,3)].every(n=>n<15));
    const gapAudio=await render('wav',{startMs:1050,endMs:1350});
    const silence=(await exec(ff,['-v','error','-i',gapAudio,'-ac','1','-ar','48000','-f','f32le','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok(silence.every(n=>n===0),'El hueco contiene silencio');
    await cmd({type:'move',clipId:'blue',trackId:'video-1',startMs:1000});
    const shortened=await cmd({type:'delete',clipId:'blue'});assert.equal(shortened.workRange,null);
    assert.equal((await request(s,'/api/export',{range:'work'})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Los títulos y subtítulos se mueven, dividen y duplican conservando su animación', {timeout:30000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-text-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    let p=await cmd({type:'title',text:'Título',startMs:1000,endMs:3000,size:80,x:.5,y:.5,color:'white',box:false,animation:'fade',animationMs:500});
    const original=p.titles[0];
    p=await cmd({type:'splitText',kind:'title',id:original.id,atMs:1250,newId:'right'});
    const right=p.titles.find(t=>t.id==='right');assert.deepEqual(titleMotion(right,1300),titleMotion(original,1300));
    p=await cmd({type:'textTiming',kind:'title',id:'right',startMs:250,endMs:2000});
    assert.deepEqual(titleMotion(p.titles.find(t=>t.id==='right'),300),titleMotion(original,1300));
    p=await cmd({type:'duplicateText',kind:'title',id:'right',newId:'copy',startMs:4000});
    assert.deepEqual(titleMotion(p.titles.find(t=>t.id==='copy'),4050),titleMotion(original,1300));
    p=await cmd({type:'caption',text:'Subtítulo',startMs:0,endMs:1000});const cap=p.captions[0];
    p=await cmd({type:'splitText',kind:'caption',id:cap.id,atMs:400,newId:'cap2'});
    assert.equal(p.captions.find(c=>c.id==='cap2').startMs,400);
    assert.equal((await request(s,'/api/command',{type:'textTiming',kind:'caption',id:'cap2',startMs:800,endMs:700})).status,400);
    p=await cmd({type:'undo'});assert.equal(p.captions.length,1);
  }finally{await cleanup(s,dir);}
});

for(const [name,animation] of [
  ['simple',{animation:'fade',animationMs:500}],
  ['independiente',{animation:'none',motion:{enter:{type:'up',durationMs:400,easing:'easeOut'},exit:{type:'left',durationMs:600,easing:'easeInOut'}}}],
  ['de escala',{animation:'none',motion:{enter:{type:'pop',durationMs:400,easing:'linear'},exit:{type:'bounce',durationMs:600,easing:'linear'}}}]
]) test('La exportación conserva la animación '+name+' de títulos divididos', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-title-motion-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'black.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=black:s=320x320:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',file]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=black.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:320}});
    await cmd({type:'addClip',clip:{id:'base',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const p=await cmd({type:'title',text:'Texto',startMs:0,endMs:1000,size:160,x:.5,y:.5,color:'white',box:false,...animation});
    const render=async name=>{
      const r=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'small'});assert.equal(r.status,200);
      let j;for(let i=0;i<1000;i++){j=(await request(s,'/api/jobs/'+r.value.id)).value;if(j.status!=='running')break;await delay(100);}
      assert.equal(j.status,'complete',j.error);const out=path.join(dir,name+'.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+j.download)).arrayBuffer()));return out;
    };
    const before=await render('before');
    if(name==='de escala') {
      const extent=async time=>{
        const data=(await exec(ff,['-v','error','-ss',time,'-i',before,'-frames:v','1','-pix_fmt','gray','-f','rawvideo','pipe:1'],
          {encoding:'buffer',maxBuffer:1024*1024})).stdout;
        let left=320,right=-1;for(let i=0;i<data.length;i++)if(data[i]>8){left=Math.min(left,i%320);right=Math.max(right,i%320);}
        return right-left;
      };
      assert.ok(await extent('0.375')>await extent('0.04')*1.1,'El tamaño cambia durante la entrada');
    }
    await cmd({type:'splitText',kind:'title',id:p.titles[0].id,atMs:250,newId:'right'});
    const after=await render('after');
    const frame=async f=>(await exec(ff,['-v','error','-ss','0.375','-i',f,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:1024*1024})).stdout;
    const a=await frame(before),b=await frame(after);assert.equal(a.length,b.length);
    let diff=0,lit=0;for(let i=0;i<a.length;i++){diff+=Math.abs(a[i]-b[i]);lit+=a[i];}
    assert.ok(lit>10000);assert.ok(diff/a.length<3,'Diferencia media '+diff/a.length);
    await cmd({type:'deleteTitle',id:p.titles[0].id});
    await cmd({type:'textTiming',kind:'title',id:'right',startMs:0,endMs:750});
    const moved=await render('moved');
    const shifted=(await exec(ff,['-v','error','-ss','0.125','-i',moved,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:1024*1024})).stdout;
    diff=0;for(let i=0;i<a.length;i++)diff+=Math.abs(a[i]-shifted[i]);
    assert.ok(diff/a.length<3,'Diferencia al mover '+diff/a.length);
    if(animation.motion) {
      await cmd({type:'deleteTitle',id:'right'});
      const cap=await cmd({type:'caption',text:'Texto',startMs:0,endMs:1000,motion:animation.motion});
      const capBefore=await render('caption-before');
      await cmd({type:'splitText',kind:'caption',id:cap.captions[0].id,atMs:250,newId:'cap-right'});
      const capAfter=await render('caption-after'),ca=await frame(capBefore),cb=await frame(capAfter);
      let delta=0,light=0;for(let i=0;i<ca.length;i++){delta+=Math.abs(ca[i]-cb[i]);light+=ca[i];}
      assert.ok(light>10000);assert.ok(delta/ca.length<3,'El subtítulo conserva su animación al dividir');
      assert.equal((await request(s,'/api/command',{type:'caption',text:'Inválido',startMs:0,endMs:1000,motion:{enter:{type:'bad'}}})).status,400);
    }
  }finally{await cleanup(s,dir);}
});

test('Pegar atributos adapta las claves y es atómico y reversible', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-attributes-'));let s;
  try {
    const file=path.join(dir,'sample.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x160:r=24:d=2','-c:v','libx264','-pix_fmt','yuv420p',file]);
    s=await startServer(dir);
    const r=await fetch(s.url+'/api/import?name=sample.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(r.status,200);const m=await r.json();
    const cmd=async c=>{const v=await request(s,'/api/command',c);assert.equal(v.status,200,JSON.stringify(v.value));return v.value;};
    for(const [id,startMs,outMs] of [['source',0,1000],['short',1000,500],['long',1500,2000]])
      await cmd({type:'addClip',clip:{id,mediaId:m.id,trackId:'video-1',startMs,inMs:0,outMs}});
    await cmd({type:'setClipSettings',clipId:'source',settings:{brightness:30,opacityKeyframes:[{timeMs:0,opacityPct:0},{timeMs:1000,opacityPct:100}]}});
    const before=(await request(s,'/api/state')).value;
    const pasted=await cmd({type:'pasteAttributes',sourceClipId:'source',clipIds:['short','long'],groups:['color','opacity']});
    assert.equal(pasted.clips.find(c=>c.id==='short').brightness,30);
    assert.equal(pasted.clips.find(c=>c.id==='short').opacityKeyframes.at(-1).timeMs,500);
    assert.equal(pasted.clips.find(c=>c.id==='long').opacityKeyframes.at(-1).timeMs,2000);
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.clips,before.clips);
    await cmd({type:'setTrack',trackId:'video-1',muted:false,hidden:false,locked:true});
    const locked=(await request(s,'/api/state')).value;
    assert.equal((await request(s,'/api/command',{type:'pasteAttributes',sourceClipId:'source',clipIds:['short'],groups:['color']})).status,400);
    assert.deepEqual((await request(s,'/api/state')).value.clips,locked.clips);
    assert.equal((await request(s,'/api/command',{type:'pasteAttributes',sourceClipId:'source',clipIds:['short','missing'],groups:['color']})).status,400);
  }finally{await cleanup(s,dir);}
});

test('La opacidad fija y animada compone capas y conserva claves al editar', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-opacity-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';
    for(const color of ['red','blue'])await exec(ff,['-v','error','-f','lavfi','-i','color='+color+':s=160x160:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',path.join(dir,color+'.mp4')]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const media={};
    for(const color of ['red','blue']){
      const r=await fetch(s.url+'/api/import?name='+color+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(path.join(dir,color+'.mp4'))});
      assert.equal(r.status,200);media[color]=(await r.json()).id;
    }
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:160,height:160}});
    await cmd({type:'addClip',clip:{id:'base',mediaId:media.blue,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const p=await cmd({type:'addTrack',kind:'video'}),top=p.tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'top',mediaId:media.red,trackId:top,startMs:0,inMs:0,outMs:1000}});
    const render=async()=>{
      const r=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'small'});assert.equal(r.status,200);
      let j;for(let i=0;i<1000;i++){j=(await request(s,'/api/jobs/'+r.value.id)).value;if(j.status!=='running')break;await delay(100);}
      assert.equal(j.status,'complete',j.error);
      const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+j.download)).arrayBuffer()));return out;
    };
    const pixel=async (out,t)=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout.subarray(0,3);
    await cmd({type:'setClipSettings',clipId:'top',settings:{opacityPct:50}});
    let out=await render(),v=await pixel(out,.5);assert.ok(v[0]>80&&v[2]>80,JSON.stringify([...v]));
    const keys=[{timeMs:0,opacityPct:0,easing:'easeInOut'},{timeMs:1000,opacityPct:100}];
    await cmd({type:'setClipSettings',clipId:'top',settings:{opacityKeyframes:keys}});
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'top',settings:{opacityKeyframes:[{timeMs:0,opacityPct:101}]}})).status,400);
    out=await render();const early=await pixel(out,.08),late=await pixel(out,.88);
    assert.ok(early[2]>early[0]+100,JSON.stringify([...early]));assert.ok(late[0]>late[2]+100,JSON.stringify([...late]));
    let edited=await cmd({type:'split',clipId:'top',atMs:500,newId:'right'});
    assert.equal(edited.clips.find(c=>c.id==='right').opacityKeyframes[0].opacityPct,50);
    edited=await cmd({type:'setClipSettings',clipId:'right',settings:{speedPct:200}});
    assert.equal(edited.clips.find(c=>c.id==='right').opacityKeyframes.at(-1).timeMs,250);
    edited=await cmd({type:'trim',clipId:'top',inMs:100,outMs:400});
    assert.equal(edited.clips.find(c=>c.id==='top').opacityKeyframes[0].timeMs,0);
  }finally{await cleanup(s,dir);}
});

test('El fondo de lienzo sólido y desenfocado se exporta detrás del clip', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-canvas-bg-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'red.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'red',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const render=async mode=>{
      await cmd({type:'setClipSettings',clipId:'red',settings:{canvasBackground:{mode,color:'#00ff00',blur:60}}});
      const r=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(r.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const out=path.join(dir,mode+'.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const pixel=async y=>(await exec(ff,['-v','error','-ss','0.2','-i',out,'-frames:v','1','-vf','crop=2:2:iw/2:ih*'+y+',format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout.subarray(0,3);
      return [await pixel(.1),await pixel(.5)];
    };
    const [solid,center]=await render('color');
    assert.ok(solid[1]>solid[0]+100,JSON.stringify([...solid]));
    assert.ok(center[0]>center[1]+100,JSON.stringify([...center]));
    const [blurred,foreground]=await render('blur');
    assert.ok(blurred[0]>blurred[1]+80,JSON.stringify([...blurred]));
    assert.ok(foreground[0]>foreground[1]+100);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'red',settings:{canvasBackground:{mode:'color',color:'bad',blur:200}}})).status,400);
  }finally{await cleanup(s,dir);}
});

test('El lienzo personalizado se valida, persiste y exporta a sus dimensiones', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-canvas-'));let s;
  try {
    const source=path.join(dir,'source.mp4'),ff=process.env.FFMPEG||'ffmpeg';
    await exec(ff,['-v','error','-f','lavfi','-i','color=blue:s=160x90:r=24:d=0.5','-c:v','libx264',source]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    assert.equal((await request(s,'/api/command',{type:'setCanvas',canvas:'custom',canvasSize:{width:641,height:400}})).status,400);
    const size={width:640,height:400};
    const p=await cmd({type:'setCanvas',canvas:'custom',canvasSize:size});
    assert.deepEqual(p.canvasSize,size);
    const imp=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:500}});
    const render=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'small'});assert.equal(render.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const info=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_streams','-of','json',out])).stdout);
    assert.equal(info.streams[0].width,640);assert.equal(info.streams[0].height,400);
    const reframed=await request(s,'/api/reframe',{clipId:'c'});assert.equal(reframed.status,200);
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+reframed.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const state=(await request(s,'/api/state')).value;assert.equal(state.clips[0].fit,'cover');
    await cmd({type:'setCanvas',canvas:'portrait'});
    const reopened=await cmd({type:'openProject',project:state});assert.deepEqual(reopened.canvasSize,size);
  }finally{await cleanup(s,dir);}
});
test('API requires authentication, validates captions and rejects stale revisions', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bloodcut-api-')); let s;
  try {
    s = await startServer(dir);
    assert.equal((await fetch(s.url + '/api/state')).status, 403);
    assert.equal((await fetch(s.url + '/api/session', {headers:{origin:'https://example.com'}})).status, 403);
    assert.equal((await request(s, '/api/command', {type:'caption',startMs:5,endMs:2,text:'bad'})).status, 400);
    const added = await request(s, '/api/command', {type:'caption',startMs:0,endMs:1000,text:'Hola',expectedRevision:0});
    assert.equal(added.status, 200);
    assert.equal(added.value.captions[0].text, 'Hola');
    assert.equal((await request(s, '/api/command', {type:'undo',expectedRevision:0})).status, 400);
    const undone = await request(s, '/api/command', {type:'undo',expectedRevision:1});
    assert.equal(undone.status, 200);
    assert.equal(undone.value.captions.length, 0);
    assert.equal(undone.value.revision, 2);
  } finally {await cleanup(s, dir);}
});

test('Proyectos, pistas y subtítulos SRT conservan sus cambios',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-project-'));let s;
  try {
    s=await startServer(dir);
    const track=await request(s,'/api/command',{type:'addTrack',kind:'video',name:'Overlay'});
    assert.equal(track.value.tracks.filter(t=>t.kind==='video').length,2);
    const imported=await request(s,'/api/command',{type:'importSrt',text:'1\n00:00:01,000 --> 00:00:02,500\nHola mundo\n'});
    assert.equal(imported.status,200);assert.equal(imported.value.captions[0].startMs,1000);
    const cap=imported.value.captions[0];
    const edited=await request(s,'/api/command',{type:'updateCaption',id:cap.id,startMs:1000,endMs:2500,text:'Hola editado',style:'highlight'});
    assert.equal(edited.value.captions[0].style,'highlight');
    const srt=await fetch(s.url+'/api/captions.srt',{headers:{'x-bloodcut-token':s.token}});
    assert.match(await srt.text(),/00:00:01,000 --> 00:00:02,500\nHola editado/);
    const saved=edited.value;
    const empty=await request(s,'/api/command',{type:'newProject'});assert.equal(empty.value.captions.length,0);
    const reopened=await request(s,'/api/command',{type:'openProject',project:saved});
    assert.equal(reopened.status,200);assert.equal(reopened.value.captions[0].text,'Hola editado');
    assert.equal((await request(s,'/api/command',{type:'importSrt',text:'incorrecto'})).status,400);
  }finally{await cleanup(s,dir);}
});
test('FFmpeg exports a vertical video with visible captions', {timeout: 120000}, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bloodcut-render-')); let s;
  try {
    const media = path.join(dir, 'black.mp4');
    await exec(process.env.FFMPEG || 'ffmpeg', ['-v','error','-f','lavfi','-i','color=black:s=320x180:r=30:d=0.5','-f','lavfi','-i','sine=frequency=440:duration=0.5','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',media]);
    const project = {version:1,revision:0,media:[{id:'m',name:'black.mp4',path:media,durationMs:500,width:320,height:180,hasVideo:true,hasAudio:true}],tracks:[{id:'video-1',kind:'video',name:'Video 1'}],clips:[{id:'c',mediaId:'m',trackId:'video-1',startMs:0,inMs:0,outMs:500,keyframes:[{timeMs:0,scale:0.8,x:0,y:0},{timeMs:400,scale:1,x:0.02,y:0}]}],captions:[{id:'s',startMs:0,endMs:500,text:'Hola BloodCut'}]};
    await fs.writeFile(path.join(dir,'project.json'),JSON.stringify(project));
    s = await startServer(dir);
    const started = await request(s, '/api/export', {});
    assert.equal(started.status, 200, JSON.stringify(started.value));
    let job;
    for (let i=0;i<1000;i++) {
      job = (await request(s, '/api/jobs/' + started.value.id)).value;
      if (job.status !== 'running') break;
      await delay(100);
    }
    assert.equal(job.status, 'complete', job.error);
    const response = await fetch(s.url + job.download);
    assert.equal(response.status, 200);
    const out = path.join(dir,'out.mp4');
    await fs.writeFile(out, Buffer.from(await response.arrayBuffer()));
    const probe = JSON.parse((await exec(process.env.FFPROBE || 'ffprobe',['-v','error','-show_streams','-of','json',out])).stdout);
    assert.equal(probe.streams[0].width, 1080);
    assert.equal(probe.streams[0].height, 1920);
    assert.ok(probe.streams.some(s => s.codec_type === 'audio'), 'Export must retain audio');
    const frame = await exec(process.env.FFMPEG || 'ffmpeg',['-v','error','-i',out,'-frames:v','1','-vf','scale=270:480,format=gray','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:1024*1024});
    assert.ok(frame.stdout.some(v => v > 100), 'Caption must be visible in exported frame');
  } finally {await cleanup(s, dir);}
});
const engine = process.env.BLOODCUT_ENGINE || path.join(root,'blood','bloodcut-engine.exe');
test('Máscaras Bézier animadas se exportan y conservan sus claves al dividir', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-bezier-'));let s;
  try {
    const file=path.join(dir,'red.mp4'),ff=process.env.FFMPEG||'ffmpeg';
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=1','-c:v','libx264',file]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await imp.json();assert.equal(imp.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const rect=(x,z)=>bezierFromPoints([{x,y:100},{x:z,y:100},{x:z,y:900},{x,y:900}]);
    const a=rect(50,400),b=rect(600,950);
    await cmd({type:'setCanvas',canvas:'landscape'});
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'setClipSettings',clipId:'c',settings:{maskType:'bezier',maskBezier:a,maskKeyframes:[
      {timeMs:0,points:a,feather:0,easing:'linear'},{timeMs:1000,points:b,feather:0,easing:'linear'}]}});
    const job=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    let state;for(let i=0;i<1000;i++){state=(await request(s,'/api/jobs/'+job.value.id)).value;if(state.status!=='running')break;await delay(100);}
    assert.equal(state.status,'complete',state.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+state.download)).arrayBuffer()));
    const pixels=async t=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','scale=10:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const first=await pixels(0),last=await pixels(.9);
    assert.ok(first[2*3]>100&&first[8*3]<50,'Inicio '+[...first]);
    assert.ok(last[2*3]<50&&last[8*3]>100,'Final '+[...last]);
    const fast=await cmd({type:'setClipSettings',clipId:'c',settings:{speedPct:200}});
    assert.equal(fast.clips[0].maskKeyframes.at(-1).timeMs,500);
    await cmd({type:'undo'});
    const split=await cmd({type:'split',clipId:'c',atMs:500,newId:'right'});
    assert.equal(split.clips.find(c=>c.id==='right').maskKeyframes[0].timeMs,0);
    assert.equal(split.clips.find(c=>c.id==='c').maskKeyframes.at(-1).timeMs,500);
    const track=await cmd({type:'addTrack',kind:'video',name:'Overlay'});
    await cmd({type:'addClip',clip:{id:'static',mediaId:m.id,trackId:track.tracks.at(-1).id,startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'setClipSettings',clipId:'static',settings:{maskType:'bezier',maskBezier:rect(450,550)}});
    const again=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){state=(await request(s,'/api/jobs/'+again.value.id)).value;if(state.status!=='running')break;await delay(100);}
    assert.equal(state.status,'complete',state.error);
  }finally{await cleanup(s,dir);}
});
test('Color HSL se valida y se aplica a la exportación', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-hsl-'));let s;
  try {
    const file=path.join(dir,'red.mp4'),ff=process.env.FFMPEG||'ffmpeg';
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=0.5','-c:v','libx264',file]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await imp.json();assert.equal(imp.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:500}});
    const h=defaultHsl();h.red.hue=120;
    const invalid=structuredClone(h);invalid.red.hue=181;
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'c',settings:{hsl:invalid}})).status,400);
    await cmd({type:'setCanvas',canvas:'landscape'});
    await cmd({type:'setClipSettings',clipId:'c',settings:{hsl:h}});
    const job=await request(s,'/api/export',{resolution:720,fps:24,quality:'high'});
    let state;for(let i=0;i<1000;i++){state=(await request(s,'/api/jobs/'+job.value.id)).value;if(state.status!=='running')break;await delay(100);}
    assert.equal(state.status,'complete',state.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+state.download)).arrayBuffer()));
    const frame=await exec(ff,['-v','error','-i',out,'-frames:v','1','-vf','scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(frame.stdout[1]>150&&frame.stdout[1]>frame.stdout[0]+80,'El rojo debe pasar a verde: '+[...frame.stdout]);
    const png=path.join(dir,'overlay.png');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red@0.5:s=160x90,format=rgba','-frames:v','1','-threads','1',png]);
    const pi=await fetch(s.url+'/api/import?name=overlay.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(png)});
    const pm=await pi.json();assert.equal(pi.status,200);
    const tracks=await cmd({type:'addTrack',kind:'video',name:'Overlay'});
    const tid=tracks.tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'overlay',mediaId:pm.id,trackId:tid,startMs:0,inMs:0,outMs:500,fit:'cover'}});
    const h2=defaultHsl();h2.red.hue=-120;await cmd({type:'setClipSettings',clipId:'overlay',settings:{hsl:h2}});
    const mixed=await request(s,'/api/export',{resolution:720,fps:24,quality:'high'});
    for(let i=0;i<1000;i++){state=(await request(s,'/api/jobs/'+mixed.value.id)).value;if(state.status!=='running')break;await delay(100);}
    assert.equal(state.status,'complete',state.error);
    const out2=path.join(dir,'mixed.mp4');await fs.writeFile(out2,Buffer.from(await (await fetch(s.url+state.download)).arrayBuffer()));
    const pixel=await exec(ff,['-v','error','-i',out2,'-frames:v','1','-vf','scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(pixel.stdout[1]>60&&pixel.stdout[2]>60&&pixel.stdout[2]<220,'HSL debe conservar alfa: '+[...pixel.stdout]);
  }finally{await cleanup(s,dir);}
});
test('Pistas magnéticas integran inserción, movimiento y deshacer en el proyecto', {timeout:30000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-magnetic-'));let s;
  try {
    const file=path.join(dir,'sample.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=3','-c:v','libx264',file]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=sample.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await imp.json();assert.equal(imp.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const add=(id,startMs)=>cmd({type:'addClip',clip:{id,mediaId:m.id,trackId:'video-1',startMs,inMs:0,outMs:1000}});
    await add('a',500);await add('b',2000);
    let state=await cmd({type:'setTrack',trackId:'video-1',muted:false,hidden:false,magnetic:true});
    const pos=(s,id)=>s.clips.find(c=>c.id===id)?.startMs;
    assert.equal(pos(state,'a'),0);assert.equal(pos(state,'b'),1000);
    state=await add('c',800);assert.equal(pos(state,'c'),1000);assert.equal(pos(state,'b'),2000);
    state=await cmd({type:'move',clipId:'a',trackId:'video-1',startMs:3000});
    assert.equal(pos(state,'a'),2000);assert.equal(pos(state,'c'),0);assert.equal(pos(state,'b'),1000);
    state=await cmd({type:'undo'});assert.equal(pos(state,'a'),0);
    state=await cmd({type:'redo'});assert.equal(pos(state,'a'),2000);
    state=await cmd({type:'insertMedia',mediaId:m.id,trackId:'video-1',startMs:500,inMs:0,outMs:500,mode:'insert',clipId:'insert'});
    assert.equal(pos(state,'insert'),500);assert.equal(pos(state,'a'),2500);
    state=await cmd({type:'delete',clipId:'insert'});assert.equal(pos(state,'a'),2000);
    state=await cmd({type:'move',clipId:'a',trackId:'video-1',startMs:0});assert.equal(pos(state,'a'),0);
    state=await cmd({type:'trim',clipId:'a',inMs:0,outMs:700});assert.equal(pos(state,'c'),700);
    state=await cmd({type:'undo'});assert.equal(pos(state,'c'),1000);
    state=await cmd({type:'deleteGroup',clipIds:['a','b']});assert.equal(pos(state,'c'),0);
  }finally{await cleanup(s,dir);}
});
test('API y motor Blood: importar, añadir, dividir, mover, recortar y deshacer', {timeout:30000,skip:!fsSync.existsSync(engine)}, async () => {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-engine-api-'));let s;
  try {
    const source=path.join(dir,'sample.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=320x180:r=30:d=2','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=sample.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);
    const m=await imported.json();assert.ok(m.durationMs>=1900);
    let state=(await request(s,'/api/state')).value;
    const apply=async command=>{
      const r=await request(s,'/api/command',{...command,expectedRevision:state.revision});
      assert.equal(r.status,200,JSON.stringify(r.value));state=r.value;
    };
    await apply({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:m.durationMs}});
    await apply({type:'split',clipId:'c',atMs:1000,newId:'d'});assert.equal(state.clips.length,2);
    await apply({type:'move',clipId:'d',trackId:'video-1',startMs:1500});assert.equal(state.clips.find(c=>c.id==='d').startMs,1500);
    await apply({type:'trim',clipId:'d',inMs:1000,outMs:1800});assert.equal(state.clips.find(c=>c.id==='d').outMs,1800);
    await apply({type:'undo'});assert.equal(state.clips.find(c=>c.id==='d').outMs,m.durationMs);
    assert.equal((await request(s,'/api/command',{type:'trim',clipId:'d',inMs:0,outMs:999999})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Velocidad, efectos, duplicado, historial y exportación cuadrada', {timeout:120000,skip:!fsSync.existsSync(engine)}, async () => {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-effects-'));let s;
  try {
    const source=path.join(dir,'red.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=320x180:r=30:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const wave=await request(s,'/api/waveform/'+m.id);
    assert.equal(wave.status,200);assert.equal(wave.value.length,1024);
    assert.ok(wave.value.some(x=>x>0.01),'La forma de onda debe contener señal');
    let state=(await request(s,'/api/state')).value;
    const apply=async c=>{const r=await request(s,'/api/command',{...c,expectedRevision:state.revision});assert.equal(r.status,200,JSON.stringify(r.value));return state=r.value;};
    await apply({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});
    await apply({type:'setTransform',clipId:'c',keyframes:[{timeMs:0,scale:1,x:0,y:0},{timeMs:1000,scale:1,x:0,y:0}]});
    await apply({type:'setClipSettings',clipId:'c',settings:{speedPct:200,volumePct:50,look:'mono',fadeInMs:200,fadeOutMs:200}});
    assert.equal(state.clips[0].keyframes[1].timeMs,500);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'c',settings:{speedPct:0}})).status,400);
    await apply({type:'split',clipId:'c',atMs:500,newId:'right'});
    assert.equal(state.clips.find(c=>c.id==='right').inMs,1000);
    assert.equal(state.clips.find(c=>c.id==='right').startMs,500);
    await apply({type:'undo'});await apply({type:'redo'});assert.equal(state.clips.length,2);
    await apply({type:'undo'});
    await apply({type:'duplicate',clipId:'c',newId:'copy'});assert.equal(state.clips[1].startMs,1000);
    await apply({type:'undo'});
    await apply({type:'setCanvas',canvas:'square'});
    await apply({type:'title',text:'Título',startMs:200,endMs:800,size:100,x:.5,y:.5,color:'white',box:false});
    const title=state.titles[0];
    await apply({type:'updateTitle',...title,text:'Hola',animation:'rise',animationMs:200});
    const started=await request(s,'/api/export',{});assert.equal(started.status,200,JSON.stringify(started.value));
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+started.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const probe=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_streams','-show_format','-of','json',out])).stdout);
    assert.equal(probe.streams[0].width,1080);assert.equal(probe.streams[0].height,1080);
    assert.ok(Math.abs(Number(probe.format.duration)-1)<0.15);
    const pixel=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss','0.5','-i',out,'-frames:v','1','-vf','scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(Math.max(...pixel.stdout)-Math.min(...pixel.stdout)<8,'El filtro monocromo debe verse en la exportación');
    const titleFrame=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss','0.5','-i',out,'-frames:v','1','-vf','scale=270:270,format=gray','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:1024*1024});
    assert.ok(titleFrame.stdout.some(v=>v>160),'El título debe aparecer en la exportación');
    const early=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss','0.21','-i',out,'-frames:v','1','-vf','scale=270:270,format=gray','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:1024*1024});
    assert.ok(!early.stdout.some(v=>v>160),'El título animado debe entrar con fundido');
    assert.ok(probe.streams.some(x=>x.codec_type==='audio'));
    await apply({type:'duplicate',clipId:'c',newId:'next'});
    await apply({type:'duplicate',clipId:'c',newId:'last',startMs:2000});
    await apply({type:'crossfade',clipId:'next',durationMs:300});
    assert.equal(state.clips.find(c=>c.id==='next').startMs,700);
    assert.equal(state.clips.find(c=>c.id==='c').audioTailMs,300);
    assert.equal(state.clips.find(c=>c.id==='last').startMs,1700);
    await apply({type:'undo'});
    await apply({type:'rippleDelete',clipId:'next'});
    assert.equal(state.clips.find(c=>c.id==='last').startMs,1000);
    await apply({type:'setTrack',trackId:'video-1',muted:false,hidden:false,ripple:true});
    await apply({type:'duplicate',clipId:'c',newId:'middle',startMs:1000});
    await apply({type:'delete',clipId:'c'});
    assert.equal(state.clips.find(c=>c.id==='middle').startMs,0);
    await apply({type:'undo'});assert.equal(state.clips.find(c=>c.id==='middle').startMs,1000);
    await apply({type:'deleteGroup',clipIds:['c','middle']});assert.equal(state.clips.length,1);
    await apply({type:'deleteTitle',id:title.id});assert.equal(state.titles.length,0);
    await apply({type:'setTrack',trackId:'video-1',muted:true,hidden:false});
    assert.equal(state.tracks[0].muted,true);
  }finally{await cleanup(s,dir);}
});

test('Las imágenes fijas se importan y exportan como clips', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-image-'));let s;
  try {
    const image=path.join(dir,'still.png');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=160x90','-frames:v','1','-threads','1',image]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=still.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(image)});
    assert.equal(imported.status,200,await imported.clone().text());const m=await imported.json();assert.equal(m.hasImage,true);
    const add=await request(s,'/api/command',{type:'addClip',clip:{id:'still',mediaId:m.id,trackId:'video-1',startMs:0,inMs:1000,outMs:1500}});
    assert.equal(add.status,200,JSON.stringify(add.value));
    const started=await request(s,'/api/export',{});assert.equal(started.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+started.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',out,'-frames:v','1','-vf','crop=iw/2:ih/4,scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(pixel.stdout[2]>150,'La imagen azul debe verse en el video');
    const green=path.join(dir,'green.png');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=c=0x00ff00:s=160x90','-frames:v','1','-threads','1',green]);
    const gi=await fetch(s.url+'/api/import?name=green.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(green)});
    const gm=await gi.json();assert.equal(gi.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const tracks=(await cmd({type:'addTrack',kind:'video'})).tracks;
    await cmd({type:'addClip',clip:{id:'overlay',mediaId:gm.id,trackId:tracks.at(-1).id,startMs:0,inMs:0,outMs:500,keyColor:'green',contrast:110,saturation:90}});
    const second=await request(s,'/api/export',{});assert.equal(second.status,200);
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+second.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const composite=path.join(dir,'composite.mp4');await fs.writeFile(composite,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const keyed=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',composite,'-frames:v','1','-vf','crop=iw/2:ih/4,scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(keyed.stdout[2]>150&&keyed.stdout[1]<80,'La clave verde debe revelar la capa azul');
    await cmd({type:'setClipSettings',clipId:'still',settings:{fit:'cover'}});
    await cmd({type:'setClipSettings',clipId:'overlay',settings:{fit:'cover',keyColor:'none',maskType:'ellipse',maskWidth:40,maskHeight:40,maskFeather:20}});
    const masked=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    assert.equal(masked.status,200);
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+masked.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const maskFile=path.join(dir,'mask.mp4');await fs.writeFile(maskFile,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const sample=async(x,y)=>(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',maskFile,'-frames:v','1','-vf','crop=2:2:'+x+':'+y+',format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const center=await sample(360,640),outside=await sample(20,640);
    assert.ok(center[1]>150&&center[2]<80,'La máscara debe mostrar la capa superior en el centro');
    assert.ok(outside[2]>150&&outside[1]<80,'La máscara debe revelar la capa inferior fuera de la elipse');
    await cmd({type:'setClipSettings',clipId:'overlay',settings:{maskType:'rectangle',maskInverted:true}});
    const rectangle=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+rectangle.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    await fs.writeFile(maskFile,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const inverseCenter=await sample(360,640),inverseOutside=await sample(20,640);
    assert.ok(inverseCenter[2]>150&&inverseCenter[1]<80,'El rectángulo invertido revela el fondo en el centro');
    assert.ok(inverseOutside[1]>150&&inverseOutside[2]<80,'El rectángulo invertido muestra la capa exterior');
    await cmd({type:'setClipSettings',clipId:'overlay',settings:{maskType:'ellipse',maskInverted:false,maskBoundsKeys:[
      {timeMs:0,x:25,y:50,width:20,height:40,feather:0,easing:'linear'},
      {timeMs:400,x:75,y:50,width:20,height:40,feather:0,easing:'linear'}]}});
    const animated=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+animated.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    await fs.writeFile(maskFile,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const early=await sample(180,640);
    const late=(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss','0.42','-i',maskFile,'-frames:v','1','-vf','crop=2:2:540:640,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok(early[1]>150&&early[2]<80&&late[1]>150&&late[2]<80,'La elipse animada recorre el lienzo');
    const split=await cmd({type:'split',clipId:'overlay',atMs:200,newId:'overlay-right'});
    const splitRight=split.clips.find(c=>c.trackId===tracks.at(-1).id&&c.id!=='overlay');
    assert.equal(splitRight.maskBoundsKeys[0].timeMs,0);assert.equal(splitRight.maskBoundsKeys[0].x,50);
    await cmd({type:'undo'});
    await cmd({type:'delete',clipId:'overlay'});
    await cmd({type:'addClip',clip:{id:'next',mediaId:gm.id,trackId:'video-1',startMs:500,inMs:0,outMs:500,fit:'cover'}});
    await cmd({type:'crossfade',clipId:'next',durationMs:300});
    assert.equal((await request(s,'/api/export',{resolution:123})).status,400);
    const dissolve=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    assert.equal(dissolve.status,200);
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+dissolve.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const transition=path.join(dir,'transition.mp4');await fs.writeFile(transition,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const mixed=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss','0.35','-i',transition,'-frames:v','1','-vf','crop=iw/2:ih/4,scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(mixed.stdout[1]>35&&mixed.stdout[2]>35,'La disolución debe mezclar las dos capas');
    await cmd({type:'undo'});
    await cmd({type:'crossfade',clipId:'next',durationMs:300,transitionType:'wipeLeft'});
    const wipe=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+wipe.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const wipeFile=path.join(dir,'wipe.mp4');await fs.writeFile(wipeFile,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const at=async x=>(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss','0.35','-i',wipeFile,'-frames:v','1','-vf','crop=2:2:'+x+':640,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const left=await at(100),right=await at(600);
    assert.ok(left[1]>150&&right[2]>150,'El barrido debe revelar de izquierda a derecha');
  }finally{await cleanup(s,dir);}
});

test('GIF y PNG exportan la composición en el intervalo o fotograma elegido', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-stills-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:320}});
    for(const [color,startMs] of [['red',0],['blue',500]]) {
      const file=path.join(dir,color+'.png');
      await exec(ff,['-v','error','-f','lavfi','-i','color=c='+color+':s=160x160','-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+color+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);const m=await r.json();
      await cmd({type:'addClip',clip:{id:color,mediaId:m.id,trackId:'video-1',startMs,inMs:0,outMs:500,fit:'cover'}});
    }
    const render=async (options,name)=>{
      const r=await request(s,'/api/export',{resolution:'canvas',...options});assert.equal(r.status,200,JSON.stringify(r.value));
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const file=path.join(dir,name);await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return file;
    };
    const png=await render({format:'png',frameMs:750},'frame.png');
    const gif=await render({format:'gif',fps:15,quality:'high',gifLoop:false,range:{startMs:250,endMs:950}},'animation.gif');
    const pixel=async(file,time=0)=>(await exec(ff,['-v','error','-i',file,'-frames:v','1','-vf',"select='gte(t,"+time+")',crop=2:2:160:160,format=rgb24",'-fps_mode','passthrough','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const still=await pixel(png),first=await pixel(gif),last=await pixel(gif,.5);
    assert.ok(still[2]>150&&still[0]<80,'PNG del segundo clip');
    assert.ok(first[0]>150&&first[2]<80,'GIF comienza en rojo');
    assert.ok(last[2]>150&&last[0]<80,'GIF termina en azul');
    assert.equal((await fs.readFile(gif)).subarray(0,6).toString(),'GIF89a');
    assert.equal((await request(s,'/api/export',{format:'png',frameMs:1000})).status,400);
    assert.equal((await request(s,'/api/export',{format:'png',frameMs:0,range:'work'})).status,400);
    assert.equal((await request(s,'/api/export',{format:'mp4',fps:15})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Curva de velocidad: exportación con audio, división y recorte', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-ramp-'));let s;
  try {
    const source=path.join(dir,'source.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=160x90:r=30:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});
    const normalized=await request(s,'/api/normalize',{clipId:'c',target:-16});
    assert.equal(normalized.status,200);
    let analysis;for(let i=0;i<1000;i++){analysis=(await request(s,'/api/jobs/'+normalized.value.id)).value;if(analysis.status!=='running')break;await delay(100);}
    assert.equal(analysis.status,'complete',analysis.error);
    const normalizedState=(await request(s,'/api/state')).value;
    assert.ok(normalizedState.clips[0].gainDb>0&&normalizedState.clips[0].gainDb<=24);
    await cmd({type:'undo'});
    await cmd({type:'addClip',clip:{id:'voice',mediaId:m.id,trackId:'audio-1',startMs:500,inMs:0,outMs:1000}});
    const duck=await request(s,'/api/duck',{clipId:'c',voiceId:'voice',depth:18});
    assert.equal(duck.status,200);
    let duckJob;for(let i=0;i<1000;i++){duckJob=(await request(s,'/api/jobs/'+duck.value.id)).value;if(duckJob.status!=='running')break;await delay(100);}
    assert.equal(duckJob.status,'complete',duckJob.error);
    const ducked=(await request(s,'/api/state')).value.clips[0];
    assert.ok(ducked.duckKeyframes.some(k=>k.volumePct<20));
    await cmd({type:'clearDucking',clipId:'c'});await cmd({type:'delete',clipId:'voice'});
    const curve=[{at:0,rate:50,easing:'smooth'},{at:1000,rate:200}];
    await cmd({type:'setClipSettings',clipId:'c',settings:{speedCurve:curve}});
    await cmd({type:'setVolumeKeyframes',clipId:'c',keyframes:[{timeMs:0,volumePct:0,easing:'bezier',bezier:[.8,0,.9,0]},{timeMs:700,volumePct:100},{timeMs:1800,volumePct:0}]});
    const started=await request(s,'/api/export',{resolution:720,fps:30,quality:'small'});assert.equal(started.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+started.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const probe=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_format','-show_streams','-of','json',out])).stdout);
    assert.ok(Math.abs(Number(probe.format.duration)-sourceToTime({inMs:0,outMs:2000,speedCurve:curve},2000)/1000)<.15,probe.format.duration);
    assert.ok(probe.streams.some(x=>x.codec_type==='audio'));
    const rms=async(t)=>{
      const pcm=(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String(t),'-i',out,'-t','0.1','-vn','-ac','1','-ar','8000','-f','f32le','pipe:1'],{encoding:'buffer'})).stdout;
      let sum=0;for(let i=0;i+4<=pcm.length;i+=4)sum+=pcm.readFloatLE(i)**2;return Math.sqrt(sum/(pcm.length/4));
    };
    assert.ok(await rms(.65)>3*await rms(.05),'La automatización debe aumentar el volumen');
    assert.ok(await rms(.35)<.5*await rms(.65),'La entrada suave debe conservar su aceleración');
    const frozen=await cmd({type:'freeze',clipId:'c',atMs:900,durationMs:500});
    assert.equal(frozen.clips.length,3);
    const still=frozen.clips.find(x=>frozen.media.some(m=>m.id===x.mediaId&&m.derivedKind==='freeze'));
    assert.equal(still.startMs,900);assert.equal(still.outMs,500);
    assert.ok(frozen.clips.some(x=>x.id!==still.id&&x.startMs===1400));
    await cmd({type:'undo'});
    let state=await cmd({type:'split',clipId:'c',atMs:900,newId:'right'});
    assert.equal(state.clips[1].startMs,900);assert.equal(state.clips[0].speedCurve.at(-1).rate,state.clips[1].speedCurve[0].rate);
    assert.ok(state.clips[1].volumeKeyframes.length>=2);
    state=await cmd({type:'trim',clipId:'right',inMs:state.clips[1].inMs+100,outMs:2000});
    assert.equal(state.clips[1].speedCurve[0].at,0);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'c',settings:{speedCurve:[{at:0,rate:0}]}})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Cámara lenta fluida: interpolar, exportar y restaurar sin cambiar el original', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-smooth-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'motion.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','testsrc2=s=160x90:r=10:d=2',
      '-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=motion.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:500,outMs:1500}});
    assert.equal((await request(s,'/api/smooth-motion',{clipId:'c',fps:30})).status,400);
    await cmd({type:'setClipSettings',clipId:'c',settings:{speedPct:50}});
    const start=await request(s,'/api/smooth-motion',{clipId:'c',fps:30});assert.equal(start.status,200,JSON.stringify(start.value));
    let job;for(let i=0;i<600;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const state=(await request(s,'/api/state')).value,clip=state.clips.find(c=>c.id==='c');
    assert.equal(clip.mediaId,m.id);assert.equal(clip.inMs,500);
    const derived=state.media.find(x=>x.id===clip.smoothMotion.mediaId);
    assert.equal(derived.derivedFrom,m.id);assert.ok(derived.fps>=59);assert.ok(derived.hasAudio);
    const rendered=await request(s,'/api/export',{resolution:'canvas',fps:30,quality:'small'});
    for(let i=0;i<600;i++){job=(await request(s,'/api/jobs/'+rendered.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'export.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const probe=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_format','-show_streams','-of','json',out])).stdout);
    assert.ok(Math.abs(Number(probe.format.duration)-2)<.15);assert.ok(probe.streams.some(x=>x.codec_type==='audio'));
    const cleared=await cmd({type:'clearSmoothMotion',clipId:'c'});assert.ok(!cleared.clips[0].smoothMotion);
    const undo=await cmd({type:'undo'});assert.deepEqual(undo.clips[0].smoothMotion,clip.smoothMotion);
  }finally{await cleanup(s,dir);}
});

test('Estabilización local: analizar, aplicar, reutilizar y quitar', {timeout:120000,skip:!fsSync.existsSync(engine)}, async t=>{
  const ffmpeg=process.env.FFMPEG||'ffmpeg';
  const available=await exec(ffmpeg,['-hide_banner','-filters']);
  if(!available.stdout.includes('vidstabdetect')||!available.stdout.includes('vidstabtransform'))return t.skip('FFmpeg sin libvidstab');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-stab-'));let s;
  try {
    const source=path.join(dir,'shake.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=s=320x180:r=30:d=1.2','-vf',"crop=280:160:20+8*sin(n):10+4*cos(n)",'-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=shake.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const start=await request(s,'/api/stabilize',{clipId:'c',strength:'low'});assert.equal(start.status,200,JSON.stringify(start.value));
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    let state=(await request(s,'/api/state')).value;
    const derived=state.clips[0].stabilizedId;
    assert.ok(state.media.some(x=>x.id===derived&&x.derivedFrom===m.id));
    await cmd({type:'clearStabilization',clipId:'c'});
    const again=await request(s,'/api/stabilize',{clipId:'c',strength:'low'});
    for(let i=0;i<100;i++){job=(await request(s,'/api/jobs/'+again.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    state=(await request(s,'/api/state')).value;assert.equal(state.clips[0].stabilizedId,derived);
    const rendered=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+rendered.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
  }finally{await cleanup(s,dir);}
});

test('Invertir video por tramos y restaurar el origen recortado', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-reverse-'));let s;
  try {
    const source=path.join(dir,'colors.mp4'),ffmpeg=process.env.FFMPEG||'ffmpeg';
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=1.2',
      '-f','lavfi','-i','color=blue:s=160x90:r=24:d=1.2','-f','lavfi','-i','sine=frequency=440:duration=2.4',
      '-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0[v]','-map','[v]','-map','2:a','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=colors.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:100,outMs:2300}});
    const started=await request(s,'/api/reverse',{clipId:'c'});assert.equal(started.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+started.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    let state=(await request(s,'/api/state')).value;const reversed=state.clips[0];assert.ok(reversed.reverseSource);
    const proxy=path.join(dir,'reverse.mp4');await fs.writeFile(proxy,Buffer.from(await (await fetch(s.url+'/api/media/'+reversed.mediaId)).arrayBuffer()));
    const pixel=async t=>(await exec(ffmpeg,['-v','error','-ss',String(t),'-i',proxy,'-frames:v','1','-vf','scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok((await pixel(.1))[2]>150,'El primer fotograma debe ser azul');
    assert.ok((await pixel(2))[0]>150,'El último fotograma debe ser rojo');
    state=await cmd({type:'trim',clipId:'c',inMs:200,outMs:1800});
    state=await cmd({type:'clearReverse',clipId:'c'});
    assert.equal(state.clips[0].mediaId,m.id);assert.equal(state.clips[0].inMs,500);assert.equal(state.clips[0].outMs,2100);
  }finally{await cleanup(s,dir);}
});

test('Reencuadre automático sigue movimiento y exporta el recorte', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-reframe-'));let s;
  try {
    const source=path.join(dir,'moving.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i',
      "nullsrc=s=320x180:r=24:d=2,geq=lum='if(between(X,20+100*T,60+100*T)*between(Y,60,120),235,16)':cb=128:cr=128",
      '-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=moving.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const add=await request(s,'/api/command',{type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});
    assert.equal(add.status,200);
    const start=await request(s,'/api/reframe',{clipId:'c'});assert.equal(start.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const clip=(await request(s,'/api/state')).value.clips[0];
    assert.equal(clip.fit,'cover');assert.ok(clip.cropFrames.at(-1).x>clip.cropFrames[0].x+20);
    const render=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    for(const t of [.2,1.7]) {
      const frame=(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','scale=90:160,format=gray','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      assert.ok(frame.filter(v=>v>150).length>100,'El sujeto debe permanecer dentro del recorte · '+t+' · '+JSON.stringify(clip.cropFrames));
    }
  }finally{await cleanup(s,dir);}
});

test('Espejo y rotación se reflejan en la exportación', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-orientation-'));let s;
  try {
    const image=path.join(dir,'colors.png');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90,drawbox=x=80:y=0:w=80:h=90:color=blue:t=fill','-frames:v','1','-threads','1',image]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=colors.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(image)});
    assert.equal(imported.status,200);const m=await imported.json();
    for(const c of [{type:'setCanvas',canvas:'square'},{type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:500,fit:'cover',flipX:true,rotation:90}}]) {
      const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));
    }
    const render=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async y=>(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',out,'-frames:v','1','-vf','crop=2:2:360:'+y+',format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const top=await pixel(100),bottom=await pixel(620);
    assert.ok(top[2]>150&&bottom[0]>150,'El espejo y la rotación deben orientar los colores');
  }finally{await cleanup(s,dir);}
});

test('Exportación de audio WAV y MP3 sin video', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-audio-'));let s;
  try {
    const source=path.join(dir,'tone.wav');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:duration=1','-y',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=tone.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const add=await request(s,'/api/command',{type:'addClip',clip:{id:'a',mediaId:m.id,trackId:'audio-1',startMs:250,inMs:0,outMs:1000}});
    assert.equal(add.status,200);
    for(const format of ['wav','mp3']) {
      const start=await request(s,'/api/export',{format});assert.equal(start.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);assert.equal(job.format,format);
      const out=path.join(dir,'out.'+format);await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const probe=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_streams','-of','json',out])).stdout);
      assert.equal(probe.streams[0].codec_type,'audio');assert.equal(probe.streams.length,1);
    }
  }finally{await cleanup(s,dir);}
});

test('Fundido cruzado de audio: curvas, desplazamiento, historial y exportación', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-audio-crossfade-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'constant.wav');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','aevalsrc=0.2:s=48000:d=1','-y',source]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=constant.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    for(const [id,startMs] of [['a',0],['b',1000],['c',2000]])
      await cmd({type:'addClip',clip:{id,mediaId:m.id,trackId:'audio-1',startMs,inMs:0,outMs:1000}});
    assert.equal((await request(s,'/api/command',{type:'audioCrossfade',clipId:'b',durationMs:1000})).status,400);
    assert.equal((await request(s,'/api/command',{type:'audioCrossfade',clipId:'b',durationMs:500,curve:'bad'})).status,400);
    const render=async name=>{
      const start=await request(s,'/api/export',{format:'wav'});assert.equal(start.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const out=path.join(dir,name+'.wav');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const raw=(await exec(ffmpeg,['-v','error','-i',out,'-f','f32le','-ac','1','-ar','48000','-'],{encoding:'buffer',maxBuffer:2e6})).stdout;
      return raw.readFloatLE(36000*4);
    };
    const state=await cmd({type:'audioCrossfade',clipId:'b',durationMs:500,curve:'linear'});
    assert.equal(state.clips.find(c=>c.id==='b').startMs,500);
    assert.equal(state.clips.find(c=>c.id==='c').startMs,1500);
    const linear=await render('linear');
    await cmd({type:'undo'});
    const equal=await cmd({type:'audioCrossfade',clipId:'b',durationMs:500,curve:'equalPower'});
    assert.equal(equal.clips.find(c=>c.id==='a').audioFadeOutCurve,'equalPower');
    const power=await render('power');
    assert.ok(linear>0.05&&Math.abs(power/linear-Math.SQRT2)<0.03,{linear,power});
    await cmd({type:'setTrack',trackId:'audio-1',muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',{type:'audioCrossfade',clipId:'b',durationMs:100})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Los rangos de origen se validan, se recuerdan al insertar y admiten deshacer', {timeout:30000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-source-range-'));let s;
  try {
    const file=path.join(dir,'tone.wav');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:duration=1','-y',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=tone.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    assert.equal((await request(s,'/api/command',{type:'setSourceRange',mediaId:m.id,range:{inMs:500,outMs:2000}})).status,400);
    assert.equal((await request(s,'/api/command',{type:'setSourceRange',mediaId:'missing',range:null})).status,400);
    await cmd({type:'setSourceRange',mediaId:m.id,range:{inMs:100,outMs:600}});
    const inserted=await cmd({type:'insertMedia',clipId:'a',mediaId:m.id,trackId:'audio-1',startMs:200,inMs:200,outMs:800,mode:'insert',rememberSourceRange:true});
    assert.deepEqual(inserted.sourceRanges[m.id],{inMs:200,outMs:800});
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.sourceRanges[m.id],{inMs:100,outMs:600});
    const redone=await cmd({type:'redo'});assert.deepEqual(redone.sourceRanges[m.id],{inMs:200,outMs:800});
  }finally{await cleanup(s,dir);}
});

test('Inserción y sobrescritura de origen conservan grupos de video y audio', {timeout:60000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-source-patch-'));let s;
  try {
    const file=path.join(dir,'av.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=30:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-preset','ultrafast','-c:a','aac','-shortest','-y',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=av.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const insert=(id,startMs,inMs,outMs,mode='insert')=>({type:'insertMedia',clipId:id,mediaId:m.id,trackId:'video-1',audioTrackId:'audio-1',startMs,inMs,outMs,mode});
    const first=await cmd(insert('first',0,0,1000));
    assert.equal(first.clips.length,2);assert.ok(first.clips.find(c=>c.id==='first').muted);
    const partial={...insert('partial',500,0,300)};delete partial.audioTrackId;
    assert.equal((await request(s,'/api/command',partial)).status,400);
    const inserted=await cmd(insert('middle',500,1000,1500));
    assert.equal(inserted.clips.length,6);
    const checkLinks=state=>{
      const groups=new Map();
      for(const c of state.clips){assert.ok(c.linkId);const group=groups.get(c.linkId)||[];group.push(c);groups.set(c.linkId,group);}
      for(const group of groups.values()){assert.equal(group.length,2);assert.equal(group[0].startMs,group[1].startMs);assert.equal(group[0].outMs-group[0].inMs,group[1].outMs-group[1].inMs);}
    };
    checkLinks(inserted);
    const overwritten=await cmd(insert('replace',250,0,1000,'overwrite'));
    checkLinks(overwritten);assert.equal(overwritten.clips.find(c=>c.id==='replace').startMs,250);
    const undone=await cmd({type:'undo'});assert.deepEqual(undone.clips,inserted.clips);
    await cmd({type:'setTrack',trackId:'audio-1',muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',insert('locked',0,0,100))).status,400);
  }finally{await cleanup(s,dir);}
});

test('Mover grupos magnéticos abre cortes en pistas con límites distintos y conserva vínculos', {timeout:60000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-magnetic-group-'));let s;
  try {
    const file=path.join(dir,'av.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=30:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-preset','ultrafast','-c:a','aac','-shortest','-y',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=av.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    let state;
    for(let i=0;i<4;i++)state=await cmd({type:'addTrack',kind:'video'});
    const [,v2,v3,v4,v5]=state.tracks.filter(t=>t.kind==='video').map(t=>t.id);
    await cmd({type:'insertMedia',clipId:'linked',mediaId:m.id,trackId:v2,audioTrackId:'audio-1',startMs:0,inMs:0,outMs:1000,mode:'insert'});
    for(const [id,trackId,startMs,outMs] of [['b',v2,1000,1000],['c',v3,0,700],['d',v3,700,1300],['x',v4,0,200],['y',v5,250,200]])
      await cmd({type:'addClip',clip:{id,mediaId:m.id,trackId,startMs,inMs:0,outMs}});
    for(const trackId of [v2,v3])await cmd({type:'setTrack',trackId,muted:false,hidden:false,magnetic:true});
    const moved=await cmd({type:'moveGroup',clipIds:['x','y'],anchorId:'x',trackId:v2,startMs:500});
    assert.equal(moved.clips.find(c=>c.id==='x').startMs,500);
    assert.equal(moved.clips.find(c=>c.id==='y').startMs,750);
    for(const id of [v2,v3]) {
      const clips=moved.clips.filter(c=>c.trackId===id).sort((a,b)=>a.startMs-b.startMs);
      for(let i=1;i<clips.length;i++)assert.equal(clips[i].startMs,clips[i-1].startMs+clips[i-1].outMs-clips[i-1].inMs);
      assert.equal(clips[0].startMs,0);
    }
    const links=new Map();
    for(const c of moved.clips.filter(c=>c.linkId)){const group=links.get(c.linkId)||[];group.push(c);links.set(c.linkId,group);}
    assert.equal(links.size,2);
    for(const group of links.values()){assert.equal(group.length,2);assert.equal(group[0].startMs,group[1].startMs);}
    const undone=await cmd({type:'undo'});assert.equal(undone.clips.find(c=>c.id==='x').trackId,v4);
    const redone=await cmd({type:'redo'});assert.equal(redone.clips.find(c=>c.id==='y').startMs,750);
    await cmd({type:'undo'});
    await cmd({type:'setClipSettings',clipId:'linked',settings:{fadeInMs:700}});
    const unsafe=await request(s,'/api/command',{type:'moveGroup',clipIds:['x','y'],anchorId:'x',trackId:v2,startMs:500});
    assert.equal(unsafe.status,400);assert.match(unsafe.value.error,/fundido/);
  }finally{await cleanup(s,dir);}
});

test('Interpolación suave de transformaciones conserva la curva al dividir', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-ease-'));let s;
  try {
    const image=path.join(dir,'square.png'),ffmpeg=process.env.FFMPEG||'ffmpeg';
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=black:s=160x160,drawbox=x=70:y=70:w=20:h=20:color=white:t=fill','-frames:v','1','-threads','1',image]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=square.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(image)});
    const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000,fit:'cover'}});
    await cmd({type:'setTransform',clipId:'c',keyframes:[{timeMs:0,scale:1,x:-.3,y:0,easing:'easeIn'},{timeMs:1000,scale:1,x:.3,y:0}]});
    await cmd({type:'split',clipId:'c',atMs:400,newId:'right'});
    const render=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+render.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const frame=(await exec(ffmpeg,['-v','error','-ss','0.5','-i',out,'-frames:v','1','-vf','scale=90:90,format=gray','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    let sum=0,count=0;for(let i=0;i<frame.length;i++)if(frame[i]>160){sum+=i%90;count++;}
    assert.ok(count>5);assert.ok(Math.abs(sum/count/90-.35)<.04,'La interpolación debe mantener la aceleración después del corte');
  }finally{await cleanup(s,dir);}
});

test('Gráficos originales reutilizables y exportación MOV transparente', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-sticker-'));let s;
  try {
    s=await startServer(dir);
    const catalog=await request(s,'/api/stickers');assert.equal(catalog.value.length,7);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    const first=await cmd({type:'addSticker',stickerId:'arrow',startMs:0,durationMs:500,scale:1});
    assert.equal(first.clips.length,1);assert.equal(first.media[0].hasImage,true);
    const second=await cmd({type:'addSticker',stickerId:'arrow',startMs:500,durationMs:500});
    assert.equal(second.media.length,1);assert.equal(second.tracks.length,first.tracks.length);
    assert.equal((await request(s,'/api/command',{type:'addSticker',stickerId:'missing'})).status,400);
    const start=await request(s,'/api/export',{format:'mov',resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mov');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const probe=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_streams','-of','json',out])).stdout);
    assert.ok(probe.streams.some(x=>x.codec_type==='video'));
    const sample=async(x,y)=>(await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',out,'-frames:v','1','-vf',`crop=2:2:${x}:${y},format=rgb24`,'-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const center=await sample(300,350),corner=await sample(10,10);
    assert.ok(center[0]>120&&corner[0]<40,'El gráfico debe conservar su transparencia sobre el fondo');
  }finally{await cleanup(s,dir);}
});

test('Selección de grupo y bloqueo de pistas son atómicos y reversibles', {timeout:30000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-group-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const first=await cmd({type:'addSticker',stickerId:'arrow',startMs:1000,durationMs:500});
    const second=await cmd({type:'addSticker',stickerId:'check',startMs:2000,durationMs:500});
    const ids=second.clips.map(c=>c.id),track=first.clips[0].trackId;
    const moved=await cmd({type:'moveGroup',clipIds:ids,anchorId:ids[0],trackId:track,startMs:1500});
    assert.deepEqual(moved.clips.map(c=>c.startMs),[1500,2500]);
    await cmd({type:'setTrack',trackId:track,muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',{type:'delete',clipId:ids[0]})).status,400);
    assert.equal((await request(s,'/api/command',{type:'deleteGroup',clipIds:ids})).status,400);
    assert.equal((await request(s,'/api/command',{type:'moveGroup',clipIds:ids,anchorId:ids[0],trackId:track,startMs:0})).status,400);
    await cmd({type:'setTrack',trackId:track,muted:false,hidden:false,locked:false});
    assert.equal((await cmd({type:'deleteGroup',clipIds:ids})).clips.length,0);
    assert.equal((await cmd({type:'undo'})).clips.length,2);
    assert.equal((await request(s,'/api/command',{type:'moveGroup',clipIds:ids,anchorId:ids[0],trackId:track,startMs:0})).status,200);
    assert.equal((await request(s,'/api/command',{type:'moveGroup',clipIds:ids,anchorId:ids[1],trackId:track,startMs:0})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Máscara poligonal cóncava y suavizada conserva la composición al exportar', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-polygon-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const importColor=async color=>{
      const file=path.join(dir,color+'.png');
      await exec(ffmpeg,['-v','error','-f','lavfi','-i',`color=c=${color}:s=160x160`,'-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+color+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);return r.json();
    };
    const blue=await importColor('blue'),green=await importColor('lime');
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'base',mediaId:blue.id,trackId:'video-1',startMs:0,inMs:0,outMs:400}});
    const track=(await cmd({type:'addTrack',kind:'video'})).tracks.at(-1).id;
    const points=[{x:100,y:100},{x:900,y:100},{x:500,y:500},{x:900,y:900},{x:100,y:900}];
    await cmd({type:'addClip',clip:{id:'top',mediaId:green.id,trackId:track,startMs:0,inMs:0,outMs:400,maskType:'polygon',maskPoints:points,maskFeather:20}});
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'top',settings:{maskPoints:[points[0],points[2],points[1],points[4]]}})).status,400);
    const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const sample=async(x,y)=>(await exec(ffmpeg,['-v','error','-i',out,'-frames:v','1','-vf',`crop=2:2:${x}:${y},format=rgb24`,'-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const inside=await sample(180,360),notch=await sample(620,360),edge=await sample(78,360);
    assert.ok(inside[1]>150&&inside[2]<80,'Interior verde');
    assert.ok(notch[2]>150&&notch[1]<80,'La concavidad revela el azul');
    assert.ok(edge[2]>edge[1]&&edge[1]>15,'El borde suavizado mezcla ambas capas');
    await cmd({type:'setClipSettings',clipId:'top',settings:{maskInverted:true}});
    const inverse=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+inverse.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const inverseInside=await sample(180,360),inverseNotch=await sample(620,360);
    assert.ok(inverseInside[2]>150&&inverseInside[1]<80,'El interior invertido revela el fondo');
    assert.ok(inverseNotch[1]>150&&inverseNotch[2]<80,'La concavidad invertida muestra la capa superior');
    await cmd({type:'setClipSettings',clipId:'top',settings:{maskInverted:false}});
    await cmd({type:'setClipSettings',clipId:'top',settings:{blendMode:'multiply'}});
    const mixed=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+mixed.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const combined=path.join(dir,'combined.mp4');await fs.writeFile(combined,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async(x,y)=>(await exec(ffmpeg,['-v','error','-i',combined,'-frames:v','1','-vf',`crop=2:2:${x}:${y},format=rgb24`,'-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const dark=await pixel(180,360),notched=await pixel(620,360);
    assert.ok(dark[1]<80&&dark[2]<80&&notched[2]>150,'La mezcla respeta la máscara');
  }finally{await cleanup(s,dir);}
});

test('Modos de mezcla respetan el fondo y la transparencia de la capa', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-blend-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const color=async hex=>{
      const file=path.join(dir,hex+'.png');
      await exec(ffmpeg,['-v','error','-f','lavfi','-i',`color=c=0x${hex}:s=160x160`,'-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+hex+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);return r.json();
    };
    const base=await color('8040c0'),top=await color('c88c50');
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'base',mediaId:base.id,trackId:'video-1',startMs:0,inMs:0,outMs:250}});
    const track=(await cmd({type:'addTrack',kind:'video'})).tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'top',mediaId:top.id,trackId:track,startMs:0,inMs:0,outMs:250,keyframes:[{timeMs:0,scale:.5,x:0,y:0}]}});
    let normal;
    for(const mode of ['normal','multiply','screen','overlay','darken','lighten','difference']) {
      if(mode!=='normal')await cmd({type:'setClipSettings',clipId:'top',settings:{blendMode:mode}});
      const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',mode+': '+job.error);
      const out=path.join(dir,mode+'.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const sample=async(x,y)=>(await exec(ffmpeg,['-v','error','-i',out,'-frames:v','1','-vf',`crop=2:2:${x}:${y},format=rgb24`,'-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout.subarray(0,3);
      const center=await sample(360,360),outside=await sample(20,20);
      if(mode==='normal'){normal={center,outside};continue;}
      const expected=[0,1,2].map(i=>{const a=normal.outside[i],b=normal.center[i];return mode==='multiply'?a*b/255:mode==='screen'?255-(255-a)*(255-b)/255:mode==='overlay'?(a<128?2*a*b/255:255-2*(255-a)*(255-b)/255):mode==='darken'?Math.min(a,b):mode==='lighten'?Math.max(a,b):Math.abs(a-b);});
      for(let i=0;i<3;i++){assert.ok(Math.abs(center[i]-expected[i])<22,`${mode}: ${[...center]} vs ${expected}`);assert.ok(Math.abs(outside[i]-normal.outside[i])<15,mode+' altera el exterior');}
    }
  }finally{await cleanup(s,dir);}
});

test('Curvas RGB modifican canales y conservan el alfa al exportar', {timeout:120000,skip:!fsSync.existsSync(engine)}, async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-curves-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const color=async hex=>{
      const file=path.join(dir,hex+'.png');await exec(ffmpeg,['-v','error','-f','lavfi','-i',`color=c=0x${hex}:s=160x160`,'-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+hex+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});return r.json();
    };
    const base=await color('0000ff'),top=await color('c88c50');
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'base',mediaId:base.id,trackId:'video-1',startMs:0,inMs:0,outMs:250}});
    const track=(await cmd({type:'addTrack',kind:'video'})).tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'top',mediaId:top.id,trackId:track,startMs:0,inMs:0,outMs:250,keyframes:[{timeMs:0,scale:.5,x:0,y:0}]}});
    const sampleExport=async label=>{
      const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const out=path.join(dir,label+'.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      return async (x,y)=>(await exec(ffmpeg,['-v','error','-i',out,'-frames:v','1','-vf',`crop=2:2:${x}:${y},format=rgb24`,'-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout.subarray(0,3);
    };
    const before=await sampleExport('before'),original=await before(360,360);
    const id=[{x:0,y:0},{x:255,y:255}],curves={master:id,r:[{x:0,y:0},{x:255,y:128}],g:id,b:id};
    await cmd({type:'setClipSettings',clipId:'top',settings:{colorCurves:curves}});
    const after=await sampleExport('after'),center=await after(360,360),outside=await after(20,20);
    assert.ok(Math.abs(center[0]-original[0]*128/255)<18,`${[...center]} vs ${[...original]}`);
    assert.ok(Math.abs(center[1]-original[1])<18&&Math.abs(center[2]-original[2])<18);
    assert.ok(outside[2]>150&&outside[0]<50,'El alfa exterior debe conservarse');
    const curved={...curves,master:[{x:0,y:0},{x:75,y:35},{x:175,y:210},{x:255,y:255}]};
    await cmd({type:'setClipSettings',clipId:'top',settings:{colorCurves:curved}});
    const nonlinear=await sampleExport('nonlinear'),pixel=await nonlinear(360,360);
    assert.ok(pixel[1]>original[1]&&pixel[2]<original[2],'La curva maestra modifica luces y sombras');
  }finally{await cleanup(s,dir);}
});

test('Inserción, sobrescritura y deslizamiento conservan el montaje y la automatización', {timeout:30000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-insert-'));let s;
  try {
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const initial=await cmd({type:'addSticker',stickerId:'arrow',startMs:0,durationMs:2000});
    const clip=initial.clips[0],mediaId=initial.media[0].id,trackId=clip.trackId;
    await cmd({type:'setTransform',clipId:clip.id,keyframes:[{timeMs:0,scale:1,x:0,y:0},{timeMs:2000,scale:2,x:0,y:0}]});
    const inserted=await cmd({type:'insertMedia',mediaId,trackId,startMs:800,inMs:100,outMs:600,mode:'insert',clipId:'inserted'});
    assert.equal(inserted.clips.length,3);
    const right=inserted.clips.find(c=>c.startMs===1300);assert.ok(right);assert.ok(right.keyframes.length>=2);
    assert.equal(right.keyframes[0].scale,1.4);
    const overwrite=await cmd({type:'insertMedia',mediaId,trackId,startMs:500,inMs:0,outMs:1000,mode:'overwrite',clipId:'overwrite'});
    assert.equal(overwrite.clips.filter(c=>c.startMs<1500&&c.startMs+Math.round((c.outMs-c.inMs))>500).length,1);
    const slipped=await cmd({type:'slip',clipId:'overwrite',offsetMs:250});
    const changed=slipped.clips.find(c=>c.id==='overwrite');assert.equal(changed.startMs,500);assert.equal(changed.inMs,250);assert.equal(changed.outMs,1250);
    assert.equal((await request(s,'/api/command',{type:'slip',clipId:'overwrite',offsetMs:-500})).status,400);
    assert.equal((await cmd({type:'undo'})).clips.find(c=>c.id==='overwrite').inMs,0);
  }finally{await cleanup(s,dir);}
});

test('Transiciones de deslizamiento y zoom mantienen el movimiento al exportar', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-motion-transition-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const color=async name=>{
      const file=path.join(dir,name+'.png');await exec(ffmpeg,['-v','error','-f','lavfi','-i',`color=${name}:s=160x160`,'-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+name+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});return r.json();
    };
    const blue=await color('blue'),green=await color('lime');
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'a',mediaId:blue.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'addClip',clip:{id:'b',mediaId:green.id,trackId:'video-1',startMs:1000,inMs:0,outMs:1000}});
    for(const type of ['slideLeft','slideRight','slideUp','slideDown','zoomIn','zoomOut']) {
      await cmd({type:'crossfade',clipId:'b',durationMs:500,transitionType:type});
      const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',type+': '+job.error);
      const file=path.join(dir,type+'.mp4');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const sample=async(x,y)=>(await exec(ffmpeg,['-v','error','-ss','0.75','-i',file,'-frames:v','1','-vf',`crop=2:2:${x}:${y},format=rgb24`,'-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      const a=await sample(20,20),b=await sample(700,700),center=await sample(360,360);
      if(type.startsWith('slide'))assert.ok((a[1]>150&&b[2]>150)||(a[2]>150&&b[1]>150),type+': '+[...a]+' / '+[...b]);
      if(type==='zoomIn')assert.ok(a[2]>150&&center[1]>150,'zoomIn: '+[...a]+' / '+[...center]);
      if(type==='zoomOut')assert.ok(a[1]>150&&center[1]>150,'zoomOut: '+[...a]+' / '+[...center]);
      await cmd({type:'undo'});
    }
  }finally{await cleanup(s,dir);}
});

test('Iris, aperturas, giro y pasos de color se renderizan durante la transición', {timeout:180000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-shapes-transition-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const color=async name=>{
      const file=path.join(dir,name+'.png');
      await exec(ffmpeg,['-v','error','-f','lavfi','-i','color='+name+':s=160x160','-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+name+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);return r.json();
    };
    const blue=await color('blue'),red=await color('red');
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'a',mediaId:red.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'addClip',clip:{id:'b',mediaId:blue.id,trackId:'video-1',startMs:1000,inMs:0,outMs:1000}});
    for(const type of ['iris','centerX','centerY','diagonal','spin','dipBlack','dipWhite']) {
      await cmd({type:'crossfade',clipId:'b',durationMs:500,transitionType:type});
      const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
      let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',type+': '+job.error);
      const file=path.join(dir,type+'.mp4');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const sample=async(t,x,y)=>(await exec(ffmpeg,['-v','error','-ss',String(t),'-i',file,'-frames:v','1','-vf','crop=2:2:'+x+':'+y+',format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      const center=await sample(.75,360,360),corner=await sample(.75,20,20),right=await sample(.75,700,700);
      const blueish=p=>p[2]>150&&p[2]>p[0]*1.5,reddish=p=>p[0]>150&&p[0]>p[2]*1.5;
      if(type==='iris'||type==='centerX'||type==='centerY'||type==='spin')assert.ok(blueish(center)&&reddish(corner),type+': '+[...center]+' / '+[...corner]);
      if(type==='diagonal')assert.ok(blueish(corner)&&reddish(right),type+': '+[...corner]+' / '+[...right]);
      if(type==='dipBlack')assert.ok([...center].every(v=>v<40),type+': '+[...center]);
      if(type==='dipWhite')assert.ok([...center].every(v=>v>210),type+': '+[...center]);
      await cmd({type:'undo'});
    }
  }finally{await cleanup(s,dir);}
});

test('Desenfoque y nitidez animados se exportan y conservan claves al dividir', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-layer-effects-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'edge.png');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=gray:s=160x160,drawbox=x=80:y=0:w=80:h=160:color=white:t=fill','-frames:v','1','-threads','1',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=edge.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'a',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});
    const render=async name=>{
      const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200,JSON.stringify(start.value));
      let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const out=path.join(dir,name+'.mp4');
      await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return out;
    };
    const sample=async(out,t)=>(await exec(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','crop=32:2:344:360,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const baseline=await sample(await render('base'),.75);
    const keys=[{timeMs:0,blur:0,sharpen:0},{timeMs:1000,blur:100,sharpen:0}];
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'a',settings:{layerEffectKeys:[{timeMs:3000,blur:100,sharpen:0}]}})).status,400);
    await cmd({type:'setClipSettings',clipId:'a',settings:{layerEffectKeys:keys}});
    const out=await render('blur'),early=await sample(out,0),late=await sample(out,.75);
    const diff=(a,b)=>[...a].reduce((s,v,i)=>s+Math.abs(v-b[i]),0);
    assert.ok(diff(baseline,late)>diff(baseline,early)+100,'El desenfoque aumenta con el tiempo');
    await cmd({type:'setClipSettings',clipId:'a',settings:{layerEffects:{blur:0,sharpen:100},layerEffectKeys:[]}});
    const sharp=await sample(await render('sharp'),.75);assert.ok(diff(baseline,sharp)>100,'La nitidez modifica el borde');
    await cmd({type:'setClipSettings',clipId:'a',settings:{layerEffectKeys:keys}});
    const split=await cmd({type:'split',clipId:'a',atMs:500,newId:'b'});
    assert.equal(split.clips.find(c=>c.id==='b').layerEffectKeys[0].blur,50);
    const changed=await cmd({type:'setClipSettings',clipId:'b',settings:{speedPct:200}});
    assert.equal(changed.clips.find(c=>c.id==='b').layerEffectKeys.at(-1).timeMs,250);
  }finally{await cleanup(s,dir);}
});

test('Viñeta y grano animados modifican la exportación y el grano cambia entre fotogramas', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-grain-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'gray.png');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=gray:s=160x160','-frames:v','1','-threads','1',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=gray.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'a',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});
    await cmd({type:'setClipSettings',clipId:'a',settings:{layerEffectKeys:[
      {timeMs:0,blur:0,sharpen:0,vignette:0,grain:0},{timeMs:1000,blur:0,sharpen:0,vignette:100,grain:100}]}});
    const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200,JSON.stringify(start.value));
    let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);const out=path.join(dir,'effects.mp4');
    await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const sample=async(t,x,y)=>(await exec(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','crop=32:32:'+x+':'+y+',format=gray','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const stats=p=>{const mean=[...p].reduce((a,b)=>a+b,0)/p.length;return {mean,sd:Math.sqrt([...p].reduce((a,b)=>a+(b-mean)**2,0)/p.length)};};
    const base=stats(await sample(0,344,344)),center=stats(await sample(.75,344,344)),corner=stats(await sample(.75,16,16));
    assert.ok(center.mean>corner.mean+20,JSON.stringify({center,corner}));
    assert.ok(center.sd>base.sd+1,JSON.stringify({base,center}));
    const next=await sample(.875,344,344),prior=await sample(.75,344,344);
    assert.ok([...next].some((v,i)=>Math.abs(v-prior[i])>2),'El grano cambia con el tiempo');
    await cmd({type:'setClipSettings',clipId:'a',settings:{layerEffectKeys:[]}});
    const sticker=await cmd({type:'addSticker',stickerId:'arrow',startMs:0,durationMs:1000});
    const graphic=sticker.clips.find(c=>c.id!=='a');
    await cmd({type:'setClipSettings',clipId:graphic.id,settings:{layerEffects:{blur:30,sharpen:40,vignette:80,grain:60}}});
    const combined=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(combined.status,200);
    for(let i=0;i<1200;i++){job= (await request(s,'/api/jobs/'+combined.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const transparent=stats(await sample(.75,16,16));
    assert.ok(Math.abs(transparent.mean-base.mean)<8,'Los efectos conservan el alfa del gráfico '+JSON.stringify(transparent));
  }finally{await cleanup(s,dir);}
});

test('Eliminación local de fondo conserva alfa, audio y permite restaurar imágenes y videos', {timeout:180000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-background-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',image=path.join(dir,'subject.png'),video=path.join(dir,'subject.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=gray:s=160x120,drawbox=x=50:y=15:w=60:h=90:color=red:t=fill',
      '-frames:v','1','-threads','1',image]);
    await exec(ffmpeg,['-v','error','-loop','1','-framerate','4','-i',image,'-f','lavfi','-i','sine=frequency=440:duration=1',
      '-t','1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',video]);
    s=await startServer(dir);
    const upload=async file=>{const r=await fetch(s.url+'/api/import?name='+path.basename(file),{method:'POST',
      headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});assert.equal(r.status,200);return r.json();};
    const [im,vid]=[await upload(image),await upload(video)];
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const wait=async id=>{let job;for(let i=0;i<1500;i++){job=(await request(s,'/api/jobs/'+id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);return job;};
    await cmd({type:'addClip',clip:{id:'image',mediaId:im.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'addClip',clip:{id:'video',mediaId:vid.id,trackId:'video-1',startMs:1000,inMs:250,outMs:750}});
    for(const clipId of ['image','video']) {
      const start=await request(s,'/api/remove-background',{clipId});assert.equal(start.status,200,JSON.stringify(start.value));
      await wait(start.value.id);
    }
    let state=(await request(s,'/api/state')).value;
    const imageClip=state.clips.find(c=>c.id==='image'),videoClip=state.clips.find(c=>c.id==='video');
    const imageMedia=state.media.find(m=>m.id===imageClip.mediaId),videoMedia=state.media.find(m=>m.id===videoClip.mediaId);
    assert.ok(imageMedia.hasAlpha&&videoMedia.hasAlpha&&videoMedia.hasAudio);
    assert.equal(videoClip.inMs,0);assert.equal(videoClip.outMs,500);
    state=await cmd({type:'openProject',project:state});
    assert.equal(state.media.find(m=>m.id===videoMedia.id).hasAlpha,true,'La transparencia se detecta al reabrir');
    const alpha=(await exec(ffmpeg,['-v','error','-c:v','libvpx-vp9','-i',videoMedia.path,'-frames:v','1','-vf','alphaextract',
      '-f','rawvideo','-pix_fmt','gray','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok(Math.max(...alpha.subarray(0,1000))>Math.min(...alpha.subarray(0,1000))||new Set(alpha).size>4,'El modelo produce una máscara variable');
    await cmd({type:'setCanvas',canvas:'square'});
    const render=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(render.status,200);
    const exported=await wait(render.value.id),out=path.join(dir,'composite.mp4');
    await fs.writeFile(out,Buffer.from(await (await fetch(s.url+exported.download)).arrayBuffer()));
    const streams=JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_streams','-of','json',out])).stdout).streams;
    assert.ok(streams.some(x=>x.codec_type==='audio'),'La exportación conserva el audio');
    let best={sum:Infinity,x:0,y:0};
    for(let y=5;y<115;y+=5)for(let x=5;x<155;x+=5) {
      let sum=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)sum+=alpha[(y+dy)*160+x+dx];
      if(sum<best.sum)best={sum,x,y};
    }
    assert.ok(best.sum<25*45,'La máscara de prueba contiene una zona transparente');
    const x=Math.round(best.x*4.5/2)*2,y=Math.round((90+best.y*4.5)/2)*2;
    const pixel=(await exec(ffmpeg,['-v','error','-ss','1','-i',out,'-frames:v','1','-vf','crop=2:2:'+x+':'+y+',format=rgb24',
      '-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    assert.ok([...pixel].every(v=>v<55),'La exportación compone el alfa del video');
    const restored=await cmd({type:'clearBackground',clipId:'video'});
    assert.equal(restored.clips.find(c=>c.id==='video').mediaId,vid.id);
    assert.equal(restored.clips.find(c=>c.id==='video').inMs,250);
    assert.equal(restored.clips.find(c=>c.id==='video').outMs,750);
    assert.equal((await cmd({type:'clearBackground',clipId:'image'})).clips.find(c=>c.id==='image').mediaId,im.id);
    await cmd({type:'trim',clipId:'video',inMs:0,outMs:1000});
    const cancelled=await request(s,'/api/remove-background',{clipId:'video'});
    const cancel=await request(s,'/api/cancel/'+cancelled.value.id,{});
    assert.equal(cancel.value.status,'cancelled');
    assert.equal((await request(s,'/api/state')).value.clips.find(c=>c.id==='video').mediaId,vid.id);
  }finally{await cleanup(s,dir);}
});

test('Ecualización, panorama y compresión modifican el audio exportado', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-audio-mix-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'tones.wav');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','aevalsrc=0.15*sin(2*PI*100*t)+0.15*sin(2*PI*1000*t)+0.15*sin(2*PI*4000*t):s=48000:d=1','-c:a','pcm_s16le',file]);
    s=await startServer(dir);
    const uploaded=await fetch(s.url+'/api/import?name=tones.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await uploaded.json();assert.equal(uploaded.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'audio',mediaId:m.id,trackId:'audio-1',startMs:0,inMs:0,outMs:1000}});
    const render=async name=>{
      const start=await request(s,'/api/export',{format:'wav'});assert.equal(start.status,200);
      let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const out=path.join(dir,name+'.wav');
      await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      return out;
    };
    const base=await render('base');
    const mix={eq:[0,0,12,0,0],pan:100,compressor:{thresholdDb:-24,ratio:1,attackMs:5,releaseMs:100}};
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'audio',settings:{audioMix:{...mix,pan:101}}})).status,400);
    await cmd({type:'setClipSettings',clipId:'audio',settings:{audioMix:mix}});
    const eqOut=await render('equalized');
    await cmd({type:'setClipSettings',clipId:'audio',settings:{audioMix:{...mix,compressor:{...mix.compressor,ratio:4}}}});
    const out=await render('mixed');
    const samples=async f=>(await exec(ffmpeg,['-v','error','-i',f,'-ar','48000','-ac','2','-f','f32le','pipe:1'],{encoding:'buffer'})).stdout;
    const raw=await samples(out),original=await samples(base),equalized=await samples(eqOut);
    const energy=(buf,ch)=>{let s=0;for(let i=ch*4;i<buf.length;i+=8)s+=buf.readFloatLE(i)**2;return Math.sqrt(s/(buf.length/8));};
    assert.ok(energy(raw,0)<energy(raw,1)*.02,'El panorama desplaza al canal derecho');
    const tone=(buf,ch,f)=>{let re=0,im=0;for(let n=12000;n<36000;n++){const v=buf.readFloatLE(n*8+ch*4),a=2*Math.PI*f*n/48000;re+=v*Math.cos(a);im+=v*Math.sin(a);}return Math.hypot(re,im);};
    assert.ok(tone(equalized,1,1000)>tone(original,1,1000)*2,'El ecualizador amplifica la banda elegida');
    assert.ok(energy(raw,1)<energy(equalized,1)*.8,'El compresor reduce el nivel');
    const undone=await cmd({type:'undo'});assert.equal(undone.clips[0].audioMix.compressor.ratio,1);
    const restored=await cmd({type:'undo'});assert.equal(restored.clips[0].audioMix?.pan??0,0);
  }finally{await cleanup(s,dir);}
});

test('Tipografía de títulos y subtítulos se valida y se renderiza con fuentes y contorno', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-type-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'black.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=black:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',file]);
    s=await startServer(dir);
    const uploaded=await fetch(s.url+'/api/import?name=black.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await uploaded.json();assert.equal(uploaded.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const typography={font:'mono',weight:'bold',align:'right',outline:8,outlineColor:'#00ff00',shadow:12,shadowColor:'#0000ff',boxOpacity:50,spacing:8};
    const title={type:'title',text:'TEXTO\nABC',startMs:0,endMs:500,size:120,x:.5,y:.5,color:'#ff0000',box:true,typography};
    assert.equal((await request(s,'/api/command',{...title,typography:{...typography,font:'../bad'}})).status,400);
    const state=await cmd(title);assert.deepEqual(state.titles[0].typography,typography);
    const caption=await cmd({type:'caption',text:'Subtítulo',startMs:500,endMs:1000,style:'classic',typography:{...typography,font:'serif'}});
    assert.equal(caption.captions[0].typography.font,'serif');
    const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const frame=async t=>(await exec(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','scale=360:360,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:1024*1024})).stdout;
    const count=(buf,ch)=>{let n=0;for(let i=0;i<buf.length;i+=3)if(buf[i+ch]>110&&buf[i+ch]>buf[i+(ch+1)%3]*1.5&&buf[i+ch]>buf[i+(ch+2)%3]*1.5)n++;return n;};
    const first=await frame(.25),second=await frame(.75);
    assert.ok(count(first,0)>30,'Relleno rojo');assert.ok(count(first,1)>20,'Contorno verde');
    assert.ok(count(first,2)>10,'Sombra azul');assert.ok(second.some(v=>v>150),'Subtítulo visible');
    const reopened=await request(s,'/api/command',{type:'openProject',project:caption});assert.equal(reopened.status,200);
  }finally{await cleanup(s,dir);}
});

test('Giro animado se exporta y conserva interpolación al dividir y recortar', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-rotation-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'red.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=red:s=320x100:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',file]);
    s=await startServer(dir);
    const upload=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await upload.json();assert.equal(upload.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'square'});
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const keys=[{timeMs:0,scale:1,x:0,y:0,rotation:0,easing:'linear'},{timeMs:1000,scale:1,x:0,y:0,rotation:90}];
    await cmd({type:'setTransform',clipId:'c',keyframes:keys});
    assert.equal((await request(s,'/api/command',{type:'setTransform',clipId:'c',keyframes:[{...keys[0],rotation:3601}]})).status,400);
    const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const shape=async t=>{
      const pixels=(await exec(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','scale=180:180,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      let x0=180,x1=0,y0=180,y1=0;
      for(let i=0;i<pixels.length;i+=3)if(pixels[i]>130&&pixels[i]>pixels[i+1]*1.7){const n=i/3,x=n%180,y=Math.floor(n/180);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
      return {w:x1-x0,h:y1-y0};
    };
    const early=await shape(.04),late=await shape(.92);
    assert.ok(early.w>early.h*2,JSON.stringify(early));assert.ok(late.h>late.w*1.7,JSON.stringify(late));
    const split=await cmd({type:'split',clipId:'c',atMs:500,newId:'right'});
    assert.ok(Math.abs(split.clips.find(c=>c.id==='right').keyframes[0].rotation-45)<.01);
    const restored=await cmd({type:'undo'});assert.equal(restored.clips[0].keyframes[1].rotation,90);
    const trimmed=await cmd({type:'trim',clipId:'c',inMs:250,outMs:750,startMs:0});
    assert.ok(Math.abs(trimmed.clips[0].keyframes[0].rotation-22.5)<.01);
    assert.ok(Math.abs(trimmed.clips[0].keyframes.at(-1).rotation-67.5)<.01);
    await cmd({type:'undo'});
    const shifted=await cmd({type:'setClipSettings',clipId:'c',settings:{rotation:30,speedPct:200}});
    assert.equal(shifted.clips[0].keyframes.at(-1).rotation,120);
    assert.equal(shifted.clips[0].keyframes.at(-1).timeMs,500);
    const global=await cmd({type:'setTransform',clipId:'c',rotation:60});
    assert.equal(global.clips[0].keyframes.at(-1).rotation,150);
  }finally{await cleanup(s,dir);}
});

test('Separar audio conserva sincronía, mezcla y deshacer sin duplicar sonido', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-detach-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'source.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=24:d=2','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=2','-c:v','libx264','-preset','ultrafast','-c:a','aac','-shortest',file]);
    s=await startServer(dir);
    const upload=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await upload.json();assert.equal(upload.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'video',mediaId:m.id,trackId:'video-1',startMs:300,inMs:200,outMs:1400}});
    await cmd({type:'setClipSettings',clipId:'video',settings:{speedPct:150,volumePct:80,gainDb:-3,fadeInMs:100,fadeOutMs:100,
      audioMix:{eq:[0,0,3,0,0],pan:25,compressor:{thresholdDb:-18,ratio:2,attackMs:10,releaseMs:200}}}});
    await cmd({type:'setVolumeKeyframes',clipId:'video',keyframes:[{timeMs:0,volumePct:80},{timeMs:800,volumePct:120}]});
    const render=async name=>{
      const start=await request(s,'/api/export',{format:'wav'});
      let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const out=path.join(dir,name+'.wav');
      await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      return (await exec(ffmpeg,['-v','error','-i',out,'-ar','48000','-ac','2','-f','f32le','pipe:1'],{encoding:'buffer'})).stdout;
    };
    const before=await render('before');
    await cmd({type:'setTrack',trackId:'audio-1',muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',{type:'detachAudio',clipId:'video',trackId:'audio-1'})).status,400);
    const state=await cmd({type:'detachAudio',clipId:'video',audioClipId:'audio'});
    const video=state.clips.find(c=>c.id==='video'),audio=state.clips.find(c=>c.id==='audio');
    assert.equal(video.muted,true);assert.equal(audio.startMs,300);assert.equal(audio.inMs,200);assert.equal(audio.outMs,1400);
    assert.equal(audio.speedPct,150);assert.deepEqual(audio.audioMix,video.audioMix);assert.deepEqual(audio.volumeKeyframes,video.volumeKeyframes);
    assert.equal(state.tracks.find(t=>t.id===audio.trackId).kind,'audio');assert.notEqual(audio.trackId,'audio-1');
    assert.equal((await request(s,'/api/command',{type:'detachAudio',clipId:'video'})).status,400);
    const after=await render('after'),rms=b=>{let sum=0;for(let i=0;i<b.length;i+=4)sum+=b.readFloatLE(i)**2;return Math.sqrt(sum/(b.length/4));};
    assert.ok(Math.abs(rms(after)/rms(before)-1)<.02,'La separación conserva el nivel sin duplicarlo');
    await cmd({type:'setClipSettings',clipId:'audio',settings:{gainDb:-9}});
    const quieter=await render('quieter');assert.ok(rms(quieter)<rms(after)*.55,'El audio separado se edita de forma independiente');
    await cmd({type:'undo'});const undone=await cmd({type:'undo'});
    assert.equal(undone.clips.length,1);assert.ok(!undone.clips[0].muted);
    const redone=await cmd({type:'redo'});assert.equal(redone.clips.length,2);
  }finally{await cleanup(s,dir);}
});

test('Seguimiento guiado local usa el sujeto elegido y guarda referencias reutilizables', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-subject-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'subject.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i',
      "nullsrc=s=320x180:r=24:d=2,geq=lum='if(between(X,20+40*T,60+40*T)*between(Y,45,85),80+mod(floor((X-40*T)/3)*17+floor(Y/3)*31,160),if(between(X,200,300)*between(Y,20,150),230,30+mod(X*7+Y*11,40)))':cb=128:cr=128",
      '-c:v','libx264','-crf','12','-pix_fmt','yuv420p',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=subject.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await imported.json();assert.equal(imported.status,200);
    const added=await request(s,'/api/command',{type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:2000}});assert.equal(added.status,200);
    const anchors=[{sourceMs:0,x:63,y:250,width:125,height:222},{sourceMs:1500,x:250,y:250,width:125,height:222}];
    assert.equal((await request(s,'/api/track-subject',{clipId:'c',anchors:[{...anchors[0],width:1000}]})).status,400);
    const censor={mode:'blur',shape:'ellipse',strength:85,padding:20};
    const planned=await request(s,'/api/track-subject',{clipId:'c',anchors,mode:'censor',censor});assert.equal(planned.status,200);
    let planJob;for(let i=0;i<1200;i++){planJob=(await request(s,'/api/jobs/'+planned.value.id)).value;if(planJob.status!=='running')break;await delay(100);}
    assert.equal(planJob.status,'complete',planJob.error);
    const plan=planJob.result,unchanged=(await request(s,'/api/state')).value;
    assert.equal(unchanged.revision,added.value.revision);assert.equal(unchanged.adjustments.length,0);
    assert.ok(plan.settings.censor.keys.length>=2&&plan.settings.censor.keys.length<=32);
    assert.ok(plan.settings.censor.keys.at(-1).x>plan.settings.censor.keys[0].x);
    const applied=await request(s,'/api/command',{type:'addAdjustment',settings:plan.settings,expectedRevision:plan.revision});
    assert.equal(applied.status,200,JSON.stringify(applied.value));assert.equal(applied.value.adjustments.length,1);
    const undoPlan=await request(s,'/api/command',{type:'undo'});assert.equal(undoPlan.status,200);
    assert.equal(undoPlan.value.adjustments.length,0);
    assert.equal((await request(s,'/api/track-subject',{clipId:'c',anchors,mode:'censor',censor:{...censor,padding:101}})).status,400);
    const start=await request(s,'/api/track-subject',{clipId:'c',anchors});assert.equal(start.status,200);
    let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);assert.ok(job.quality.frames>=10);
    const state=(await request(s,'/api/state')).value,clip=state.clips[0];
    assert.deepEqual(clip.trackingAnchors,anchors);assert.equal(clip.fit,'cover');
    const cropW=(9/16)/(320/180),center=k=>(cropW/2+(1-cropW)*k.x/100)*320;
    for(const [key,expected] of [[clip.cropFrames[0],40],[clip.cropFrames.find(k=>k.timeMs>=1000),80],[clip.cropFrames.at(-1),120]])
      assert.ok(Math.abs(center(key)-Math.max(320*cropW/2,expected))<20,JSON.stringify({key,expected}));
    const reopened=await request(s,'/api/command',{type:'openProject',project:state});assert.equal(reopened.status,200);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setClipSettings',clipId:'c',settings:{fit:'contain'}});
    const trackOnly=await request(s,'/api/track-subject',{clipId:'c',anchors,mode:'track'});assert.equal(trackOnly.status,200);
    for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+trackOnly.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const sticker=await cmd({type:'addSticker',stickerId:'arrow',startMs:0,durationMs:2000}),overlay=sticker.clips.at(-1);
    const linked=await cmd({type:'attachSubject',sourceClipId:'c',overlayClipId:overlay.id});
    const linkedClip=linked.clips.find(x=>x.id===overlay.id);assert.equal(linkedClip.subjectLink.sourceClipId,'c');
    assert.ok(linkedClip.keyframes.at(-1).x>linkedClip.keyframes[0].x+.15,'El gráfico sigue al sujeto');
    const rendered=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+rendered.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'linked.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const redCenter=async t=>{
      const pixels=(await exec(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','scale=90:160,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      let sum=0,n=0;for(let i=0;i<pixels.length;i+=3)if(pixels[i]>150&&pixels[i]>pixels[i+1]*1.5&&pixels[i]>pixels[i+2]*1.4){sum+=(i/3)%90;n++;}
      assert.ok(n>20,'El gráfico debe verse');return sum/n;
    };
    assert.ok(await redCenter(1.7)>await redCenter(.2)+10,'El gráfico exportado sigue la trayectoria');
    const transformed=await cmd({type:'setTransform',clipId:'c',keyframes:[{timeMs:0,scale:1,x:.1,y:0}]});
    const refreshed=transformed.clips.find(x=>x.id===overlay.id);
    assert.ok(Math.abs(refreshed.keyframes[0].x-linkedClip.keyframes[0].x-.1)<.001,'El vínculo se actualiza al transformar el origen');
    await cmd({type:'setTrack',trackId:overlay.trackId,muted:false,hidden:false,locked:true});
    const locked=await cmd({type:'setTransform',clipId:'c',keyframes:[{timeMs:0,scale:1,x:.2,y:0}]});
    assert.equal(locked.clips.find(x=>x.id===overlay.id).keyframes[0].x,refreshed.keyframes[0].x);
    const unlocked=await cmd({type:'setTrack',trackId:overlay.trackId,muted:false,hidden:false,locked:false});
    assert.ok(Math.abs(unlocked.clips.find(x=>x.id===overlay.id).keyframes[0].x-linkedClip.keyframes[0].x-.2)<.001);
    const detached=await cmd({type:'detachSubject',clipId:overlay.id});assert.equal(detached.clips.find(x=>x.id===overlay.id).subjectLink,null);
    const cleared=await request(s,'/api/command',{type:'clearReframe',clipId:'c'});assert.equal(cleared.value.clips[0].trackingAnchors,null);
  }finally{await cleanup(s,dir);}
});

test('El seguimiento local informa oclusiones y recuperaciones en el proyecto', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-occlusion-'));let s;
  try {
    const file=path.join(dir,'occlusion.mp4'),left="if(lt(T,1),20+30*T,190+20*(T-1.5))";
    const lum="if((lt(T,0.8)+gte(T,1.5))*between(X,"+left+","+left+"+40)*between(Y,45,85),80+mod(floor((X-("+left+"))/3)*17+floor((Y-45)/3)*31,160),30)";
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i',
      "nullsrc=s=320x180:r=24:d=3,geq=lum='"+lum+"':cb=128:cr=128",'-c:v','libx264','-crf','12','-pix_fmt','yuv420p',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=occlusion.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    const m=await imported.json();assert.equal(imported.status,200);
    const added=await request(s,'/api/command',{type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:3000}});
    assert.equal(added.status,200);
    const start=await request(s,'/api/track-subject',{clipId:'c',mode:'track',anchors:[{sourceMs:0,x:63,y:250,width:125,height:222}]});
    assert.equal(start.status,200);let job;
    for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    assert.ok(job.quality.occluded>=1,JSON.stringify(job.quality));
    assert.ok(job.quality.reacquired>=1,JSON.stringify(job.quality));
    const state=(await request(s,'/api/state')).value,clip=state.clips[0];
    assert.ok(clip.trackingFrames.some(f=>f.status==='occluded'));
    assert.ok(clip.trackingFrames.some(f=>f.status==='reacquired'));
    const end=clip.trackingFrames.at(-1);assert.ok(Math.abs((end.x+end.width/2)*320/1000-238)<15,JSON.stringify(end));
    const reopened=await request(s,'/api/command',{type:'openProject',project:state});assert.equal(reopened.status,200);
  }finally{await cleanup(s,dir);}
});

test('La automatización de panorama y EQ se exporta y conserva al dividir', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-audio-automation-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'tone.wav');
    await exec(ff,['-v','error','-f','lavfi','-i','aevalsrc=0.1*sin(2*PI*80*t)|0:s=48000:d=2','-c:a','pcm_s16le',source]);
    s=await startServer(dir);
    const r=await fetch(s.url+'/api/import?name=tone.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(r.status,200);const m=await r.json();
    const cmd=async c=>{const v=await request(s,'/api/command',c);assert.equal(v.status,200,JSON.stringify(v.value));return v.value;};
    await cmd({type:'addClip',clip:{id:'tone',mediaId:m.id,trackId:'audio-1',startMs:0,inMs:0,outMs:2000}});
    const keys=[{timeMs:0,pan:0,eq:[0,0,0,0,0],easing:'linear'},{timeMs:2000,pan:100,eq:[12,0,0,0,0]}];
    await cmd({type:'setClipSettings',clipId:'tone',settings:{audioMixKeys:keys}});
    const render=async name=>{
      const start=await request(s,'/api/export',{format:'wav'});assert.equal(start.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const file=path.join(dir,name+'.wav');
      await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return file;
    };
    const before=await render('before');
    const sample=async (file,time)=>{
      const b=(await exec(ff,['-v','error','-ss',String(time),'-i',file,'-t','0.1','-ac','2','-f','f32le','pipe:1'],{encoding:'buffer'})).stdout;
      let l=0,r=0,n=0;for(let i=0;i+7<b.length;i+=8){l+=b.readFloatLE(i)**2;r+=b.readFloatLE(i+4)**2;n++;}
      return [Math.sqrt(l/n),Math.sqrt(r/n)];
    };
    const early=await sample(before,.05),late=await sample(before,1.8);
    assert.ok(early[0]>early[1]*5,'Panorama inicial a la izquierda');
    assert.ok(late[1]>late[0]*5,'Panorama final a la derecha');
    assert.ok(Math.hypot(...late)>Math.hypot(...early)*2,'La banda grave aumenta la señal');
    const split=await cmd({type:'split',clipId:'tone',atMs:1000,newId:'right'});
    assert.equal(split.clips.find(c=>c.id==='right').audioMixKeys[0].pan,50);
    const after=await render('after'),shifted=await sample(after,1.8);
    assert.ok(Math.abs(shifted[1]-late[1])/late[1]<.03,'La mezcla continúa después del corte');
    const fast=await cmd({type:'setClipSettings',clipId:'right',settings:{speedPct:200}});
    assert.ok(fast.clips.find(c=>c.id==='right').audioMixKeys.at(-1).timeMs<=500);
  } finally {await cleanup(s,dir);}
});

test('Retirar medios sin uso protege referencias y permite deshacer', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-remove-media-'));let s;
  try {
    s=await startServer(dir);const file=path.join(dir,'tone.wav');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:duration=1',file]);
    const upload=async()=>{const r=await fetch(s.url+'/api/import?name=tone.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});assert.equal(r.status,200);return r.json();};
    const used=await upload(),unused=await upload();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'addClip',clip:{id:'audio',mediaId:used.id,trackId:'audio-1',startMs:0,inMs:0,outMs:500}});
    await cmd({type:'setSourceRange',mediaId:unused.id,range:{inMs:100,outMs:500}});
    assert.equal((await request(s,'/api/command',{type:'removeMedia',mediaIds:[used.id,unused.id]})).status,400);
    const removed=await cmd({type:'removeMedia',mediaIds:[unused.id]});assert.equal(removed.media.length,1);assert.ok(!removed.sourceRanges[unused.id]);
    assert.ok((await fs.stat(unused.path)).size>0,'El archivo local se conserva');
    const restored=await cmd({type:'undo'});assert.equal(restored.media.length,2);assert.deepEqual(restored.sourceRanges[unused.id],{inMs:100,outMs:500});
  } finally {await cleanup(s,dir);}
});

test('Biblioteca organiza medios y conserva carpetas en paquetes portátiles', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-library-'));let a,b;
  try {
    a=await startServer(path.join(dir,'a'));b=await startServer(path.join(dir,'b'));
    const cmd=async c=>{const r=await request(a,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'mediaBinAdd',id:'shoot',name:'Rodaje'});
    await cmd({type:'mediaBinAdd',id:'cam',name:'Cámara',parentId:'shoot'});
    assert.equal((await request(a,'/api/command',{type:'mediaBinUpdate',id:'shoot',settings:{parentId:'cam'}})).status,400);
    const file=path.join(dir,'tone.wav');await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:duration=1',file]);
    const imported=await fetch(a.url+'/api/import?name=tone.wav&binId=cam',{method:'POST',headers:{'x-bloodcut-token':a.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();assert.equal(m.binId,'cam');
    const state=await cmd({type:'setMediaInfo',mediaIds:[m.id],settings:{name:'Voz principal',favorite:true,tags:['Voz','Estudio']}});
    assert.equal(state.media[0].name,'Voz principal');assert.equal(state.media[0].path,m.path);
    assert.equal((await request(a,'/api/command',{type:'mediaBinDelete',id:'cam'})).status,400);
    assert.equal((await request(a,'/api/command',{type:'setMediaInfo',mediaIds:[m.id],settings:{tags:['Voz','voz']}})).status,400);
    const bundle=await (await fetch(a.url+'/api/project/bundle?key='+a.token)).arrayBuffer();
    const importedBundle=await fetch(b.url+'/api/project/import',{method:'POST',headers:{'x-bloodcut-token':b.token,'x-bloodcut-revision':'0'},body:bundle});
    assert.equal(importedBundle.status,200,await importedBundle.clone().text());const restored=await importedBundle.json();
    assert.equal(restored.mediaBins[1].parentId,'shoot');assert.deepEqual(restored.media[0].tags,['Voz','Estudio']);assert.equal(restored.media[0].favorite,true);
    await cmd({type:'setMediaInfo',mediaIds:[m.id],settings:{binId:null}});
    await cmd({type:'mediaBinDelete',id:'cam'});await cmd({type:'mediaBinDelete',id:'shoot'});
    const undone=await cmd({type:'undo'});assert.equal(undone.mediaBins.length,1);
  } finally {if(b){b.child.kill();await new Promise(r=>b.child.exitCode!==null?r():b.child.once('close',r));}await cleanup(a,dir);}
});

test('Ordenar pistas cambia la composición exportada y respeta bloqueos', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-track-order-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:320}});
    const image=async color=>{
      const file=path.join(dir,color+'.png');await exec(ff,['-v','error','-f','lavfi','-i','color=c='+color+':s=160x160','-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+color+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);return r.json();
    };
    const red=await image('red'),blue=await image('blue');
    const v2=(await cmd({type:'addTrack',kind:'video'})).tracks.at(-1).id;
    for(const [id,mediaId,trackId] of [['red',red.id,'video-1'],['blue',blue.id,v2]])
      await cmd({type:'addClip',clip:{id,mediaId,trackId,startMs:0,inMs:0,outMs:500,fit:'cover'}});
    const pixel=async name=>{
      const r=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:100});assert.equal(r.status,200,JSON.stringify(r.value));
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const out=path.join(dir,name+'.png');
      await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const {stdout}=await exec(ff,['-v','error','-i',out,'-vf','scale=1:1,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});return stdout;
    };
    const before=await pixel('before');assert.ok(before[2]>before[0]+100);
    const order=[v2,'audio-1','video-1'];await cmd({type:'setTrackOrder',trackIds:order});
    const after=await pixel('after');assert.ok(after[0]>after[2]+100);
    await cmd({type:'undo'});const restored=await pixel('restored');assert.ok(restored[2]>restored[0]+100);
    await cmd({type:'setTrack',trackId:'video-1',muted:false,hidden:false,locked:true});
    assert.equal((await request(s,'/api/command',{type:'setTrackOrder',trackIds:order})).status,400);
    assert.equal((await request(s,'/api/command',{type:'setTrackOrder',trackIds:['video-1','video-1',v2]})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Mezclador de pistas exporta solo, ganancia y panorama', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-track-mix-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'stereo.wav');
    await exec(ff,['-v','error','-f','lavfi','-i','aevalsrc=0.2*sin(2*PI*440*t)|0.2*sin(2*PI*440*t):s=48000:d=1','-c:a','pcm_s16le',file]);
    s=await startServer(dir);
    const upload=await fetch(s.url+'/api/import?name=stereo.wav',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(upload.status,200);const m=await upload.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const track=(await cmd({type:'addTrack',kind:'audio'})).tracks.at(-1).id;
    for(const [id,trackId] of [['one','audio-1'],['two',track]])await cmd({type:'addClip',clip:{id,trackId,mediaId:m.id,startMs:0,inMs:0,outMs:800}});
    await cmd({type:'setTrackAudio',tracks:[{trackId:'audio-1',audio:{solo:true}}]});
    const render=async name=>{
      const r=await request(s,'/api/export',{format:'wav'});assert.equal(r.status,200,JSON.stringify(r.value));
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const out=path.join(dir,name+'.wav');
      await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
      const {stdout}=await exec(ff,['-v','error','-i',out,'-ac','2','-ar','48000','-f','f32le','pipe:1'],{encoding:'buffer'});
      let l=0,rmsR=0,n=0;for(let i=0;i+7<stdout.length;i+=8){l+=stdout.readFloatLE(i)**2;rmsR+=stdout.readFloatLE(i+4)**2;n++;}
      return [Math.sqrt(l/n),Math.sqrt(rmsR/n)];
    };
    const neutral=await render('neutral');
    await cmd({type:'setTrackAudio',tracks:[{trackId:'audio-1',audio:{gainDb:-6}}]});
    const quiet=await render('quiet');assert.ok(Math.abs(quiet[0]/neutral[0]-.501)<.02);
    await cmd({type:'setTrackAudio',tracks:[{trackId:'audio-1',audio:{pan:-100}}]});
    const left=await render('left');assert.ok(left[0]>.02&&left[1]<.001);
    await cmd({type:'undo'});const state=(await request(s,'/api/state')).value;
    assert.equal(state.tracks.find(t=>t.id==='audio-1').audio.pan,0);
    const invalid=await request(s,'/api/command',{type:'setTrackAudio',tracks:[{trackId:'audio-1',audio:{gainDb:99}}]});assert.equal(invalid.status,400);
  } finally {await cleanup(s,dir);}
});

test('Portapapeles conserva grupos vinculados tras cortar y pegar con un solo historial', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-clipboard-'));let s;
  try {
    const file=path.join(dir,'av.mp4');
    await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=160x90:r=24:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-preset','ultrafast','-c:a','aac','-shortest',file]);
    s=await startServer(dir);
    const upload=await fetch(s.url+'/api/import?name=av.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(upload.status,200);const m=await upload.json();
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    for(const [id,trackId,startMs] of [['v','video-1',0],['a','audio-1',0],['v2','video-1',700]])
      await cmd({type:'addClip',clip:{id,mediaId:m.id,trackId,startMs,inMs:0,outMs:500}});
    await cmd({type:'linkClips',clipIds:['v','a']});
    const copied=await request(s,'/api/clipboard',{clipIds:['v','v2'],anchorId:'v'});
    assert.equal(copied.status,200);assert.equal(copied.value.clipIds.length,3);
    const clipboardId=copied.value.id;
    const overlap=await request(s,'/api/command',{type:'pasteClips',clipboardId,startMs:100});assert.equal(overlap.status,400);
    await cmd({type:'deleteGroup',clipIds:copied.value.clipIds});
    const pasted=await cmd({type:'pasteClips',clipboardId,startMs:200,newIds:['V','A','V2']});
    assert.equal(pasted.clips.length,3);
    const v=pasted.clips.find(c=>c.id==='V'),a=pasted.clips.find(c=>c.id==='A'),v2=pasted.clips.find(c=>c.id==='V2');
    assert.equal(v.startMs,200);assert.equal(v2.startMs,900);assert.ok(v.linkId);assert.equal(v.linkId,a.linkId);
    const undone=await cmd({type:'undo'});assert.equal(undone.clips.length,0);
    const redone=await cmd({type:'redo'});assert.equal(redone.clips.length,3);
    assert.equal((await request(s,'/api/command',{type:'pasteClips',clipboardId:'missing',startMs:0})).status,400);
    assert.equal((await request(s,'/api/clipboard',{clipIds:['missing'],anchorId:'missing'})).status,400);
  } finally {await cleanup(s,dir);}
});

test('Clave personalizada y limpieza de derrame se exportan', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-key-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:320}});
    const image=async(name,filter)=>{
      const file=path.join(dir,name+'.png');
      await exec(ff,['-v','error','-f','lavfi','-i',filter,'-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+name+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);return r.json();
    };
    const base=await image('base','color=c=blue:s=160x160');
    const top=await image('top','color=c=0xff00ff:s=160x160,drawbox=x=40:y=40:w=80:h=80:color=0x90c090:t=fill');
    await cmd({type:'addClip',clip:{id:'base',mediaId:base.id,trackId:'video-1',startMs:0,inMs:0,outMs:500,fit:'cover'}});
    const track=(await cmd({type:'addTrack',kind:'video'})).tracks.at(-1).id;
    await cmd({type:'addClip',clip:{id:'top',mediaId:top.id,trackId:track,startMs:0,inMs:0,outMs:500,fit:'cover',
      keyColor:'custom',keyCustomColor:'#ff00ff',keySimilarity:10,keyBlend:0}});
    const render=async name=>{
      const r=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'high'});
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);const file=path.join(dir,name+'.mp4');
      await fs.writeFile(file,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return file;
    };
    const pixel=async (file,x,y)=>(await exec(ff,['-v','error','-i',file,'-frames:v','1','-vf','crop=2:2:'+x+':'+y+',format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const custom=await render('custom'),edge=await pixel(custom,10,10),center=await pixel(custom,160,160);
    assert.ok(edge[2]>150&&edge[0]<80,'La clave magenta revela el fondo');
    assert.ok(center[1]>center[0]+20,'El primer plano se conserva');
    await cmd({type:'setClipSettings',clipId:'top',settings:{keyColor:'green',keySpill:0}});
    const raw=await render('raw'),a=await pixel(raw,160,160);
    await cmd({type:'setClipSettings',clipId:'top',settings:{keySpill:100}});
    const cleaned=await render('cleaned'),b=await pixel(cleaned,160,160);
    assert.ok(b[1]-b[0]<a[1]-a[0]-5,'La limpieza reduce el tinte verde');
    const bad=await request(s,'/api/command',{type:'setClipSettings',clipId:'top',settings:{keyCustomColor:'invalid'}});
    assert.equal(bad.status,400);
  } finally {await cleanup(s,dir);}
});

test('Proxies locales conservan duración, usan video ligero y nunca sustituyen el original', {timeout:120000,skip:!fsSync.existsSync(engine)},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-proxy-'));let s;
  try {
    const ffmpeg=process.env.FFMPEG||'ffmpeg',file=path.join(dir,'source.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=s=1280x720:r=30:d=1','-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-preset','ultrafast','-c:a','aac','-shortest',file]);
    s=await startServer(dir);
    const imported=await fetch(s.url+'/api/import?name=source.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
    assert.equal(imported.status,200);const m=await imported.json();
    const before=await request(s,'/api/proxies?profile=540');assert.equal(before.value.items[0].auto,false);
    const queued=await request(s,'/api/proxies',{mediaIds:[m.id],profile:540});assert.equal(queued.status,200);
    const id=queued.value.items[0].jobId;assert.ok(id);
    const duplicate=await request(s,'/api/proxies',{mediaIds:[m.id],profile:540});assert.equal(duplicate.value.items[0].jobId,id);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+id)).value;if(!['queued','running'].includes(job.status))break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const list=await request(s,'/api/proxies?profile=540');assert.equal(list.value.items[0].status,'ready');assert.ok(list.value.items[0].bytes>0);
    const range=await fetch(s.url+'/api/proxy-media/'+m.id+'?profile=540',{headers:{range:'bytes=0-99'}});
    assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,100);
    const proxy=path.join(dir,'proxy.mp4');await fs.writeFile(proxy,Buffer.from(await (await fetch(s.url+'/api/proxy-media/'+m.id+'?profile=540')).arrayBuffer()));
    const probe=async f=>JSON.parse((await exec(process.env.FFPROBE||'ffprobe',['-v','error','-show_streams','-show_format','-of','json',f])).stdout);
    const info=await probe(proxy);assert.equal(info.streams[0].width,960);assert.equal(info.streams[0].height,540);assert.ok(info.streams.some(x=>x.codec_name==='aac'));
    assert.ok(Math.abs(+info.format.duration-1)<.1);
    const original=await probe(file);assert.equal(original.streams[0].width,1280);assert.ok(original.streams.some(x=>x.codec_type==='audio'));
    const portrait=path.join(dir,'portrait.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=blue:s=720x1280:r=24:d=0.5','-c:v','libx264','-preset','ultrafast',portrait]);
    const pi=await fetch(s.url+'/api/import?name=portrait.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(portrait)});
    const pm=await pi.json();assert.equal(pi.status,200);
    const pq=await request(s,'/api/proxies',{mediaIds:[pm.id],profile:540});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+pq.value.items[0].jobId)).value;if(!['queued','running'].includes(job.status))break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const portraitProxy=path.join(dir,'portrait-proxy.mp4');await fs.writeFile(portraitProxy,Buffer.from(await (await fetch(s.url+'/api/proxy-media/'+pm.id)).arrayBuffer()));
    const pp=await probe(portraitProxy);assert.equal(pp.streams[0].width,540);assert.equal(pp.streams[0].height,960);
    const alpha=path.join(dir,'alpha.mov');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=c=red@0.5:s=160x90:r=24:d=0.5,format=rgba','-c:v','qtrle','-pix_fmt','argb',alpha]);
    const ai=await fetch(s.url+'/api/import?name=alpha.mov',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(alpha)});
    const am=await ai.json();assert.equal(ai.status,200);assert.equal(am.hasAlpha,true);
    const aq=await request(s,'/api/proxies',{mediaIds:[am.id]});assert.equal(aq.value.items[0].status,'unavailable');
    const uhd=path.join(dir,'uhd.mp4');
    await exec(ffmpeg,['-v','error','-f','lavfi','-i','color=black:s=3840x2160:r=6:d=0.5','-c:v','libx264','-threads','2','-preset','ultrafast',uhd]);
    const ui=await fetch(s.url+'/api/import?name=uhd.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(uhd)});
    const um=await ui.json();assert.equal(ui.status,200);
    const ul=await request(s,'/api/proxies?profile=720');assert.equal(ul.value.items.find(x=>x.mediaId===um.id).auto,true);
    const uq=await request(s,'/api/proxies',{mediaIds:[um.id],profile:720});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+uq.value.items[0].jobId)).value;if(!['queued','running'].includes(job.status))break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const uhdProxy=path.join(dir,'uhd-proxy.mp4');await fs.writeFile(uhdProxy,Buffer.from(await (await fetch(s.url+'/api/proxy-media/'+um.id+'?profile=720')).arrayBuffer()));
    const up=await probe(uhdProxy);assert.equal(up.streams[0].width,1280);assert.equal(up.streams[0].height,720);
    const add=await request(s,'/api/command',{type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});assert.equal(add.status,200);
    const exported=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+exported.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const output=path.join(dir,'export.mp4');await fs.writeFile(output,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    assert.ok((await probe(output)).streams.some(x=>x.codec_type==='audio'),'La exportación usa el audio original');
    const cleared=await request(s,'/api/proxies/clear',{});assert.equal(cleared.value.count,3);
    assert.equal((await fetch(s.url+'/api/proxy-media/'+m.id+'?profile=540')).status,404);
    assert.equal((await fetch(s.url+'/api/media/'+m.id)).status,200);
    assert.equal((await request(s,'/api/proxies?profile=999')).status,400);
  }finally{await cleanup(s,dir);}
});

test('La animación de clips se exporta y conserva su fase al dividir', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-motion-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'red.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imp=await fetch(s.url+'/api/import?name=red.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    await cmd({type:'addClip',clip:{id:'c',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const motion={enter:{type:'left',durationMs:400,easing:'easeInOut'},exit:{type:'fade',durationMs:400,easing:'linear'}};
    await cmd({type:'setClipSettings',clipId:'c',settings:{clipMotion:motion}});
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'c',settings:{clipMotion:{...motion,enter:{...motion.enter,type:'bad'}}}})).status,400);
    const r=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'small'});assert.equal(r.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+r.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async(t,x)=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-vf','crop=2:2:'+x+':90,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout[0];
    assert.ok(await pixel(.04,306)<40,'La entrada desplazada deja visible el fondo');
    assert.ok(await pixel(.5,306)>180,'El clip llega a su posición');
    assert.ok(await pixel(.95,150)<80,'La salida atenúa la imagen');
    await cmd({type:'setClipSettings',clipId:'c',settings:{clipMotion:{
      enter:{type:'zoomIn',durationMs:400,easing:'linear'},exit:{type:'zoomOut',durationMs:200,easing:'easeOut'}}}});
    const zoom=await request(s,'/api/export',{resolution:'canvas',fps:24,quality:'small'});assert.equal(zoom.status,200);
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+zoom.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    assert.ok(await pixel(.04,5)<40,'El acercamiento comienza con una imagen reducida');
    assert.ok(await pixel(.5,5)>180,'La escala recupera el tamaño del lienzo');
    const p=await cmd({type:'split',clipId:'c',atMs:250,newId:'right'});
    assert.deepEqual(p.clips.find(c=>c.id==='right').clipMotion.window,{offsetMs:250,totalMs:1000});
  }finally{await cleanup(s,dir);}
});

test('Las miniaturas de línea de tiempo muestran el tiempo solicitado y reutilizan caché', {timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-film-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',source=path.join(dir,'colors.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=red:s=320x180:r=24:d=0.5','-f','lavfi','-i','color=blue:s=320x180:r=24:d=0.5',
      '-filter_complex_threads','1','-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0','-c:v','libx264','-pix_fmt','yuv420p',source]);
    s=await startServer(dir);
    const imp=await fetch(s.url+'/api/import?name=colors.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(source)});
    assert.equal(imp.status,200);const m=await imp.json();
    const url=at=>s.url+'/api/film-frame/'+m.id+'?at='+at;
    const frames=await Promise.all([100,100,800].map(async at=>{
      const r=await fetch(url(at));assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/image\/jpeg/);
      return Buffer.from(await r.arrayBuffer());
    }));
    assert.deepEqual(frames[0],frames[1]);assert.notDeepEqual(frames[0],frames[2]);
    const files=await fs.readdir(path.join(dir,'film-frames'));assert.equal(files.length,2);
    const color=async(frame,name)=>{
      const file=path.join(dir,name+'.jpg');await fs.writeFile(file,frame);
      return (await exec(ff,['-v','error','-i',file,'-vf','scale=2:2,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    };
    const red=await color(frames[0],'red'),blue=await color(frames[2],'blue');
    assert.ok(red[0]>180&&red[2]<60);assert.ok(blue[2]>180&&blue[0]<60);
    assert.equal((await fetch(url(-1))).status,400);
    assert.equal((await fetch(url(1000))).status,400);
  }finally{await cleanup(s,dir);}
});

test('Las máscaras combinadas se exportan con huecos y límites animados',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-multi-mask-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const state=await cmd({type:'addTrack',kind:'video',name:'Máscara'}),top=state.tracks.at(-1).id;
    const media=[];
    for(const color of ['blue','lime']) {
      const file=path.join(dir,color+'.mp4');
      await exec(ff,['-v','error','-f','lavfi','-i','color='+color+':s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',file]);
      const r=await fetch(s.url+'/api/import?name='+color+'.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});
      assert.equal(r.status,200);media.push(await r.json());
    }
    await cmd({type:'addClip',clip:{id:'bg',mediaId:media[0].id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const hole={type:'ellipse',operation:'subtract',x:50,y:50,width:30,height:40,feather:0,inverted:false};
    await cmd({type:'addClip',clip:{id:'fg',mediaId:media[1].id,trackId:top,startMs:0,inMs:0,outMs:1000,
      maskType:'rectangle',maskWidth:90,maskHeight:90,extraMasks:[hole]}});
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'fg',settings:{extraMasks:[{...hole,width:0}]}})).status,400);
    const render=async()=>{
      const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
      let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
      assert.equal(job.status,'complete',job.error);
      const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));return out;
    };
    const pixel=async(file,x,y,t=0)=>(await exec(ff,['-v','error','-ss',String(t),'-i',file,'-vf',`scale=320:180,crop=2:2:${x}:${y},format=rgb24`,'-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    let out=await render();const center=await pixel(out,160,90),side=await pixel(out,80,90);
    assert.ok(center[2]>150&&center[1]<80,'El hueco revela el fondo azul');
    assert.ok(side[1]>150&&side[2]<80,'La zona restante conserva el verde');
    await cmd({type:'setClipSettings',clipId:'fg',settings:{maskBoundsKeys:[
      {timeMs:0,x:25,y:50,width:45,height:80,feather:0},{timeMs:1000,x:75,y:50,width:45,height:80,feather:0}]}});
    out=await render();const early=await pixel(out,50,90,.04),late=await pixel(out,50,90,.92),right=await pixel(out,260,90,.92);
    assert.ok(early[1]>150&&late[2]>150&&right[1]>150,'La máscara principal animada conserva su movimiento');
    const moving={...hole,width:20,height:40,keys:[{timeMs:0,x:25,y:50,width:20,height:40,feather:0,easing:'easeIn'},
      {timeMs:1000,x:75,y:50,width:20,height:40,feather:0,easing:'linear'}]};
    await cmd({type:'setClipSettings',clipId:'fg',settings:{maskBoundsKeys:[],extraMasks:[moving]}});
    out=await render();const holeStart=await pixel(out,80,90,.04),holeEnd=await pixel(out,230,90,.90),middle=await pixel(out,160,90,.90);
    assert.ok(holeStart[2]>150&&holeEnd[2]>150&&middle[1]>150,'El hueco se desplaza en la exportación '+JSON.stringify([Array.from(holeStart),Array.from(holeEnd),Array.from(middle)]));
    let split=await cmd({type:'split',clipId:'fg',atMs:500,newId:'fg-right'});
    const key=split.clips.find(c=>c.id==='fg-right').extraMasks[0].keys[0];
    assert.equal(key.timeMs,0);assert.equal(key.x,37.5);
    split=await cmd({type:'setClipSettings',clipId:'fg-right',settings:{speedPct:200}});
    assert.equal(split.clips.find(c=>c.id==='fg-right').extraMasks[0].keys.at(-1).timeMs,250);
    const trimmed=await cmd({type:'trim',clipId:'fg',inMs:100,outMs:400});
    assert.equal(trimmed.clips.find(c=>c.id==='fg').extraMasks[0].keys[0].timeMs,0);
  }finally{await cleanup(s,dir);}
});

test('El color animado cambia los píxeles exportados y conserva claves al editar',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-grade-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',src=path.join(dir,'gray.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=gray:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',src]);
    s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const imported=await fetch(s.url+'/api/import?name=gray.mp4',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(src)});
    assert.equal(imported.status,200);const m=await imported.json();
    await cmd({type:'addClip',clip:{id:'grade',mediaId:m.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    const keys=[{timeMs:0,brightness:-60,contrast:100,saturation:100,easing:'linear'},{timeMs:1000,brightness:60,contrast:100,saturation:100}];
    await cmd({type:'setClipSettings',clipId:'grade',settings:{colorKeys:keys}});
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'grade',settings:{colorKeys:[{...keys[0],contrast:201}]}})).status,400);
    const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
    let job;for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async(t)=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-vf','scale=2:2,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const early=await pixel(.04),late=await pixel(.9);assert.ok(late[0]>early[0]+80,'El brillo cambia durante la exportación');
    let state=await cmd({type:'split',clipId:'grade',atMs:500,newId:'grade-right'});
    assert.equal(state.clips.find(c=>c.id==='grade-right').colorKeys[0].brightness,0);
    state=await cmd({type:'setClipSettings',clipId:'grade-right',settings:{speedPct:200}});
    assert.equal(state.clips.find(c=>c.id==='grade-right').colorKeys.at(-1).timeMs,250);
  }finally{await cleanup(s,dir);}
});

test('HSL animado exporta gamas y conserva transparencia y claves',{timeout:120000},async()=>{
  const {defaultHsl}=await import('../public/hsl.js');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-hsl-keys-'));let s;
  try {
    const ff=process.env.FFMPEG||'ffmpeg',src=path.join(dir,'key.mp4'),bg=path.join(dir,'blue.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=lime:s=320x180:r=24:d=1','-vf','drawbox=x=80:y=30:w=160:h=120:color=red:t=fill','-c:v','libx264','-pix_fmt','yuv420p',src]);
    await exec(ff,['-v','error','-f','lavfi','-i','color=blue:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',bg]);
    s=await startServer(dir);const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const track=(await cmd({type:'addTrack',kind:'video',name:'Color'})).tracks.at(-1).id;
    const media=[];for(const file of [bg,src]){const r=await fetch(s.url+'/api/import?name='+path.basename(file),{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});assert.equal(r.status,200);media.push(await r.json());}
    await cmd({type:'addClip',clip:{id:'bg',mediaId:media[0].id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'addClip',clip:{id:'fg',mediaId:media[1].id,trackId:track,startMs:0,inMs:0,outMs:1000}});
    const a=defaultHsl(),b=defaultHsl();b.red.hue=120;
    await cmd({type:'setClipSettings',clipId:'fg',settings:{keyColor:'green',maskType:'rectangle',maskWidth:100,maskHeight:100,
      maskBoundsKeys:[{timeMs:0,x:50,y:50,width:100,height:100,feather:0},{timeMs:1000,x:50,y:50,width:100,height:100,feather:0}],
      extraMasks:[{type:'ellipse',operation:'subtract',x:95,y:95,width:5,height:5,feather:0,inverted:false}],
      hslKeys:[{timeMs:0,hsl:a},{timeMs:1000,hsl:b}]}});
    const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
    let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async(t,x,y)=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-vf',`scale=320:180,crop=2:2:${x}:${y},format=rgb24`,'-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const early=await pixel(.04,160,90),late=await pixel(.9,160,90),outside=await pixel(.9,20,20);
    assert.ok(early[0]>150&&late[1]>120&&outside[2]>150,'HSL cambia la gama y conserva el fondo transparente '+JSON.stringify([Array.from(early),Array.from(late),Array.from(outside)]));
    let state=await cmd({type:'split',clipId:'fg',atMs:500,newId:'right'});
    assert.equal(state.clips.find(c=>c.id==='right').hslKeys[0].hsl.red.hue,60);
    state=await cmd({type:'setClipSettings',clipId:'right',settings:{speedPct:200}});
    assert.equal(state.clips.find(c=>c.id==='right').hslKeys.at(-1).timeMs,250);
  }finally{await cleanup(s,dir);}
});

test('Curvas RGB animadas exportan color y alfa y conservan claves al cortar',{timeout:120000},async()=>{
  const {defaultCurves}=await import('../public/color-curves.js');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-rgb-keys-'));let s;
  try{
    const ff=process.env.FFMPEG||'ffmpeg',src=path.join(dir,'fg.mp4'),bg=path.join(dir,'bg.mp4');
    await exec(ff,['-v','error','-f','lavfi','-i','color=lime:s=320x180:r=24:d=1','-vf','drawbox=x=80:y=30:w=160:h=120:color=red:t=fill','-c:v','libx264','-pix_fmt','yuv420p',src]);
    await exec(ff,['-v','error','-f','lavfi','-i','color=blue:s=320x180:r=24:d=1','-c:v','libx264','-pix_fmt','yuv420p',bg]);
    s=await startServer(dir);const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const track=(await cmd({type:'addTrack',kind:'video',name:'RGB'})).tracks.at(-1).id;
    const media=[];for(const file of [bg,src]){const r=await fetch(s.url+'/api/import?name='+path.basename(file),{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});assert.equal(r.status,200);media.push(await r.json());}
    await cmd({type:'addClip',clip:{id:'bg',mediaId:media[0].id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'addClip',clip:{id:'fg',mediaId:media[1].id,trackId:track,startMs:0,inMs:0,outMs:1000}});
    const a=defaultCurves(),b=defaultCurves();b.r=[{x:0,y:0},{x:255,y:40}];
    await cmd({type:'setClipSettings',clipId:'fg',settings:{keyColor:'green',curveKeys:[{timeMs:0,curves:a},{timeMs:1000,curves:b}]}});
    const start=await request(s,'/api/export',{resolution:720,fps:24,quality:'small'});assert.equal(start.status,200);
    let job;for(let i=0;i<1200;i++){job=(await request(s,'/api/jobs/'+start.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const pixel=async(t,x,y)=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-vf',`scale=320:180,crop=2:2:${x}:${y},format=rgb24`,'-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const early=await pixel(.04,160,90),late=await pixel(.9,160,90),outside=await pixel(.9,20,20);
    assert.ok(early[0]>180&&late[0]<85&&outside[2]>150,JSON.stringify([Array.from(early),Array.from(late),Array.from(outside)]));
    let state=await cmd({type:'split',clipId:'fg',atMs:500,newId:'right'});
    assert.equal(state.clips.find(c=>c.id==='right').curveKeys[0].timeMs,0);
    state=await cmd({type:'setClipSettings',clipId:'right',settings:{speedPct:200}});
    assert.equal(state.clips.find(c=>c.id==='right').curveKeys.at(-1).timeMs,250);
    assert.equal((await request(s,'/api/command',{type:'setClipSettings',clipId:'right',settings:{curveKeys:[{timeMs:251,curves:a}]}})).status,400);
  }finally{await cleanup(s,dir);}
});

test('Revelado de títulos y subtítulos se exporta y conserva su fase al dividir',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-reveal-'));let s;
  try{
    s=await startServer(dir);const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    const reveal={unit:'character',enterMs:1000,exitMs:500,easing:'linear'};
    let state=await cmd({type:'title',text:'BLOOD CUT',startMs:0,endMs:2000,size:90,x:.5,y:.3,color:'white',box:false,reveal});
    const titleId=state.titles[0].id;
    const {makeWordHighlight}=await import('../public/caption-words.js');
    state=await cmd({type:'caption',text:'UNO DOS',startMs:0,endMs:2000,style:'classic',reveal:{...reveal,unit:'word'},
      wordHighlight:makeWordHighlight('UNO DOS',2000,{color:'#ffff00',mode:'progressive'})});
    const captionId=state.captions[0].id;
    assert.equal((await request(s,'/api/command',{type:'caption',text:'{invalid}',startMs:0,endMs:1000,reveal})).status,400);
    const job=await request(s,'/api/export',{format:'mp4',resolution:720,fps:24,quality:'small'});assert.equal(job.status,200,JSON.stringify(job.value));
    let result;for(let i=0;i<600;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
    assert.equal(result.status,'complete',result.error);
    const out=path.join(dir,'out.mp4');await fs.writeFile(out,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
    const ff=process.env.FFMPEG||'ffmpeg',pixels=async t=>(await exec(ff,['-v','error','-ss',String(t),'-i',out,'-vf','scale=320:180,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
    const count=(buf,from,to)=>{let n=0;for(let y=from;y<to;y++)for(let x=0;x<320;x++){const i=(y*320+x)*3;if(buf[i]>160&&buf[i+1]>160)n++;}return n;};
    const early=await pixels(.04),full=await pixels(1.2),late=await pixels(1.95);
    assert.ok(count(full,0,95)>count(early,0,95)*2&&count(full,0,95)>50,'El título aparece gradualmente');
    assert.ok(count(full,95,180)>count(early,95,180)&&count(full,95,180)>50,'El subtítulo aparece por palabras');
    let yellow=0;for(let y=95;y<180;y++)for(let x=0;x<320;x++){const i=(y*320+x)*3;if(full[i]>160&&full[i+1]>160&&full[i+2]<90)yellow++;}
    assert.ok(yellow>20,'El resaltado por palabras se conserva con el revelado');
    assert.ok(count(late,0,95)<count(full,0,95)/2,'La salida oculta el texto');
    state=await cmd({type:'splitText',kind:'title',id:titleId,atMs:500,newId:'right-title'});
    assert.deepEqual(state.titles.find(t=>t.id==='right-title').revealRange,{startMs:0,endMs:2000});
    state=await cmd({type:'splitText',kind:'caption',id:captionId,atMs:500,newId:'right-caption'});
    assert.deepEqual(state.captions.find(t=>t.id==='right-caption').revealRange,{startMs:0,endMs:2000});
  }finally{await cleanup(s,dir);}
});

test('La interpolación de transiciones modifica la exportación de disolución, barrido y paso de color',{timeout:120000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-transition-ease-'));let s;
  try{
    const ff=process.env.FFMPEG||'ffmpeg';s=await startServer(dir);
    const cmd=async c=>{const r=await request(s,'/api/command',c);assert.equal(r.status,200,JSON.stringify(r.value));return r.value;};
    const color=async name=>{const file=path.join(dir,name+'.png');await exec(ff,['-v','error','-f','lavfi','-i','color='+name+':s=160x90','-frames:v','1','-threads','1',file]);
      const r=await fetch(s.url+'/api/import?name='+name+'.png',{method:'POST',headers:{'x-bloodcut-token':s.token},body:await fs.readFile(file)});assert.equal(r.status,200);return r.json();};
    const red=await color('red'),blue=await color('blue');
    await cmd({type:'setCanvas',canvas:'custom',canvasSize:{width:320,height:180}});
    await cmd({type:'addClip',clip:{id:'a',mediaId:red.id,trackId:'video-1',startMs:0,inMs:0,outMs:1000}});
    await cmd({type:'addClip',clip:{id:'b',mediaId:blue.id,trackId:'video-1',startMs:1000,inMs:0,outMs:1000}});
    for(const type of ['dissolve','wipeLeft','dipWhite','slideLeft','zoomIn','spin']){
      await cmd({type:'crossfade',clipId:'b',durationMs:500,transitionType:type,transitionEasing:'easeIn'});
      const job=await request(s,'/api/export',{format:'png',resolution:'canvas',frameMs:750});assert.equal(job.status,200,JSON.stringify(job.value));
      let result;for(let i=0;i<500;i++){result=(await request(s,'/api/jobs/'+job.value.id)).value;if(result.status!=='running')break;await delay(100);}
      assert.equal(result.status,'complete',type+': '+result.error);
      const file=path.join(dir,type+'.png');await fs.writeFile(file,Buffer.from(await (await fetch(s.url+result.download)).arrayBuffer()));
      const pixel=async x=>(await exec(ff,['-v','error','-i',file,'-vf','crop=2:2:'+x+':80,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'})).stdout;
      const p=await pixel(128);
      if(type==='dissolve')assert.ok(p[0]>140&&p[2]>35&&p[2]<110,JSON.stringify([...p]));
      if(type==='wipeLeft')assert.ok(p[0]>170&&p[2]<70,JSON.stringify([...p]));
      if(type==='dipWhite')assert.ok(p[0]>180&&p[1]>70&&p[1]<190,JSON.stringify([...p]));
      if(type==='slideLeft')assert.ok(p[0]>170&&p[2]<70,JSON.stringify([...p]));
      if(type==='zoomIn'){const edge=await pixel(35);assert.ok(edge[0]>170&&edge[2]<70,JSON.stringify([...edge]));}
      if(type==='spin')assert.ok(p[2]>150,JSON.stringify([...p]));
      await cmd({type:'undo'});
    }
    assert.equal((await request(s,'/api/command',{type:'crossfade',clipId:'b',durationMs:500,transitionEasing:'bad'})).status,400);
  }finally{await cleanup(s,dir);}
});
