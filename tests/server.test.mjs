import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import fsSync from 'node:fs';

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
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
    await apply({type:'updateTitle',...title,text:'Hola'});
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
    await cmd({type:'addClip',clip:{id:'overlay',mediaId:gm.id,trackId:tracks.at(-1).id,startMs:0,inMs:0,outMs:500,keyColor:'green'}});
    const second=await request(s,'/api/export',{});assert.equal(second.status,200);
    for(let i=0;i<1000;i++){job=(await request(s,'/api/jobs/'+second.value.id)).value;if(job.status!=='running')break;await delay(100);}
    assert.equal(job.status,'complete',job.error);
    const composite=path.join(dir,'composite.mp4');await fs.writeFile(composite,Buffer.from(await (await fetch(s.url+job.download)).arrayBuffer()));
    const keyed=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',composite,'-frames:v','1','-vf','crop=iw/2:ih/4,scale=2:2,format=rgb24','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.ok(keyed.stdout[2]>150&&keyed.stdout[1]<80,'La clave verde debe revelar la capa azul');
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
  }finally{await cleanup(s,dir);}
});
