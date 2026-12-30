import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sampleTransform,editTransformFrames} from '../public/visual-transform.js';
import {interpolationFactor,validTransformInterpolation,interpolationExpression,effectiveBezier} from '../public/interpolation.js';
import {opacityAt,sliceOpacity,validOpacityKeys} from '../public/opacity.js';
import {graphBezier,insertGraphKey,moveGraphKey,setGraphCurve} from '../public/keyframe-graph.js';

const clip={startMs:0,inMs:0,outMs:1000,rotation:0,keyframes:[
  {timeMs:0,scale:1,x:0,y:0,channelEasings:{x:{easing:'bezier',bezier:[0,0]},y:{easing:'bezier',bezier:[1,1]}}},
  {timeMs:1000,scale:2,x:1,y:1}],opacityKeyframes:[{timeMs:0,opacityPct:0,easing:'bezier',bezier:[0,1]},{timeMs:1000,opacityPct:100}]};
test('Curvas independientes y controles cúbicos válidos',()=>{
  const v=sampleTransform(clip.keyframes,500);assert.equal(v.x,.125);assert.equal(v.y,.875);assert.equal(v.scale,1.5);
  assert.equal(opacityAt(clip,500),50);assert.ok(validOpacityKeys(clip.opacityKeyframes,1000));
  assert.ok(validTransformInterpolation(clip.keyframes[0]));
  assert.equal(validTransformInterpolation({channelEasings:{x:{easing:'bezier',bezier:[-1,0]}}}),false);
  assert.match(interpolationExpression({easing:'bezier',bezier:[0,0]},'p'),/p/);
  assert.ok(Math.abs(graphBezier({easing:'easeIn'})[3]-1/3)<.0001);
});
test('Tiradores temporales y recortes conservan la curva cúbica',()=>{
  const curve={easing:'bezier',bezier:[.7,.05,.9,.8]},part={...curve,easeFrom:.2,easeTo:.8};
  const normalized={easing:'bezier',bezier:effectiveBezier(part)};
  assert.ok(interpolationFactor(curve,.5)<.25);
  for(const p of [.01,.2,.5,.8,.99])assert.ok(Math.abs(interpolationFactor(part,p)-interpolationFactor(normalized,p))<1e-7);
  assert.match(interpolationExpression(curve,'p'),/st\(8,/);
});

test('Editar un recorte conserva tiradores normalizados fuera del segmento',()=>{
  const curve={easing:'bezier',bezier:[.9588679562,.6017531725,.0180885344,.4414697859],easeFrom:.4492148656,easeTo:.9238455264};
  const handles=effectiveBezier(curve),normalized={easing:'bezier',bezier:handles};
  assert.ok(handles.some(v=>v<0||v>1));assert.ok(validTransformInterpolation(normalized));
  assert.equal(validTransformInterpolation({easing:'bezier',bezier:[1.8,0,0,1]}),false);
  for(const p of [0,.1,.3,.5,.7,.9,1])assert.ok(Math.abs(interpolationFactor(curve,p)-interpolationFactor(normalized,p))<1e-7);
});
test('FFmpeg reproduce curvas temporales y segmentos extremos',{timeout:30000},async()=>{
  const exec=promisify(execFile);
  const sliced=effectiveBezier({easing:'bezier',bezier:[.9588679562,.6017531725,.0180885344,.4414697859],easeFrom:.4492148656,easeTo:.9238455264});
  for(const bezier of [[.8,0,.9,1],[0,1,0,1],[1,0,0,1],sliced]) {
    const curve={easing:'bezier',bezier,easeFrom:.1,easeTo:.9},expr=interpolationExpression(curve,'T');
    const {stdout}=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','nullsrc=s=4x4:r=100:d=1.01',
      '-vf',`format=gray,geq=lum='255*(${expr})'`,'-filter_threads','1','-pix_fmt','gray','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.equal(stdout.length,101*16);
    for(let i=0;i<=100;i++)assert.ok(Math.abs(stdout[i*16]/255-interpolationFactor(curve,i/100))<.006,`${bezier} ${i}`);
  }
});
test('Insertar claves conserva las curvas de cada canal y opacidad',()=>{
  const frames=insertGraphKey(clip,'x',437),opacity=insertGraphKey(clip,'opacityPct',437);
  for(const t of [0,100,399,400,700,999]) {
    const a=sampleTransform(clip.keyframes,t),b=sampleTransform(frames,t);
    assert.ok(Math.abs(a.x-b.x)<1e-8&&Math.abs(a.y-b.y)<1e-8);
    assert.ok(Math.abs(opacityAt(clip,t)-opacityAt({opacityKeyframes:opacity},t))<1e-8);
  }
  const part=sliceOpacity(clip,200,800);
  assert.ok(Math.abs(opacityAt({opacityKeyframes:part},300)-opacityAt(clip,500))<1e-8);
  const moved=moveGraphKey(frames,1,'x',1200,9,1000);assert.equal(moved[1].timeMs,999);assert.equal(moved[1].x,2);
  const edited=setGraphCurve(frames,0,'x',{easing:'linear'});assert.equal(edited[0].channelEasings.y.easing,'bezier');
});
