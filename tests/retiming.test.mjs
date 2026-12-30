import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceToTime,timeToSource,rateAtSource,sliceCurve,validCurve,ptsExpression} from '../public/retiming.js';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {duration,clipDefaults,validSettings} from '../public/editing.js';
test('Curvas de velocidad integran, invierten y conservan el tramo al dividir',()=>{
  const clip={inMs:1000,outMs:5000,speedCurve:[{at:0,rate:50},{at:400,rate:200},{at:1000,rate:100}]};
  assert.equal(validCurve(clip.speedCurve),true);
  assert.equal(validCurve([{at:0,rate:0},{at:1000,rate:100}]),false);
  assert.equal(validSettings(clipDefaults(clip),duration(clip)),true);
  for(const x of [-500,0,100,1600,2700,4000,4500])assert.ok(Math.abs(timeToSource(clip,sourceToTime(clip,x))-x)<1e-7);
  assert.equal(rateAtSource(clip,1600),2);
  const cut=2100,left={...clip,outMs:clip.inMs+cut,speedCurve:sliceCurve(clip,0,cut)};
  const right={...clip,inMs:clip.inMs+cut,speedCurve:sliceCurve(clip,cut,4000)};
  assert.ok(Math.abs(sourceToTime(left,cut)+sourceToTime(right,4000-cut)-sourceToTime(clip,4000))<2);
});

test('Rampas suaves conservan reloj, inversión y recortes',()=>{
  const clip={inMs:1000,outMs:5000,speedCurve:[{at:0,rate:50,easing:'smooth'},{at:600,rate:250,easing:'smooth'},{at:1000,rate:100}]};
  assert.ok(validCurve(clip.speedCurve));
  assert.equal(rateAtSource(clip,1200),1.5);
  assert.ok(rateAtSource(clip,600)<1); // Más lenta que la interpolación lineal.
  for(let x=0;x<=4000;x+=40)assert.ok(Math.abs(timeToSource(clip,sourceToTime(clip,x))-x)<1e-7);
  const cut=1731,left={...clip,outMs:clip.inMs+cut,speedCurve:sliceCurve(clip,0,cut)};
  const right={...clip,inMs:clip.inMs+cut,speedCurve:sliceCurve(clip,cut,4000)};
  assert.ok(validCurve(left.speedCurve)&&validCurve(right.speedCurve));
  assert.ok(Math.abs(sourceToTime(left,cut)+sourceToTime(right,4000-cut)-sourceToTime(clip,4000))<3);
  const extreme={inMs:0,outMs:10000,speedCurve:[{at:0,rate:92,easing:'smooth'},{at:400,rate:26,easing:'smooth'},{at:1000,rate:34}]};
  const split=6654,first={...extreme,outMs:split,speedCurve:sliceCurve(extreme,0,split)};
  const second={...extreme,inMs:split,speedCurve:sliceCurve(extreme,split,10000)};
  assert.ok(Math.abs(sourceToTime(first,split)+sourceToTime(second,10000-split)-sourceToTime(extreme,10000))<.05);
  assert.equal(validCurve([{at:0,rate:100,easing:'smooth',easeFrom:.8,easeTo:.2},{at:1000,rate:100}]),false);
});

test('FFmpeg usa el mismo reloj para rampas suaves densas',{timeout:30000},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-ramp-'));
  try {
    const clip={inMs:0,outMs:1000,speedCurve:Array.from({length:12},(_,i)=>({at:Math.round(i*1000/11),rate:i%2?200:50,...(i<11?{easing:'smooth'}:{})}))};
    const script=path.join(dir,'filter.txt');
    await fs.writeFile(script,"[0:v]settb=AVTB,setpts='"+ptsExpression(clip)+"',showinfo[out]");
    const exec=promisify(execFile),ffmpeg=process.env.FFMPEG||'ffmpeg';
    const {stdout}=await exec(ffmpeg,['-version']);
    const major=Number(stdout.match(/ffmpeg version n?(\d+)/)?.[1]||0);
    const {stderr}=await exec(ffmpeg,['-v','info','-f','lavfi','-i','testsrc2=s=16x16:r=20:d=1',
      major>=9?'-/filter_complex':'-filter_complex_script',script,'-map','[out]','-fps_mode','passthrough','-f','null','-'],{maxBuffer:4*1024*1024});
    const times=[...stderr.matchAll(/pts_time:([\d.e+-]+)/g)].map(m=>Number(m[1]));
    assert.equal(times.length,20);
    times.forEach((t,i)=>assert.ok(Math.abs(t-sourceToTime(clip,i*50)/1000)<.00002,`fotograma ${i}: ${t}`));
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
