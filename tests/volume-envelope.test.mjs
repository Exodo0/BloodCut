import test from 'node:test';
import assert from 'node:assert/strict';
import {envelopePosition,envelopeCoordinate,validEnvelope,insertEnvelopePoint,moveEnvelopePoint,
  envelopePreset,envelopePath,envelopeWavePath,setEnvelopeCurve} from '../public/volume-envelope.js';
import {volumeAt} from '../public/editing.js';
import {sliceVolumeKeys,validVolumeKeys} from '../public/volume-automation.js';

test('La gráfica convierte coordenadas y limita puntos sin cruzarlos',()=>{
  const p=envelopePosition(500,125,1000);
  assert.deepEqual(envelopeCoordinate(p.x,p.y,1000),{timeMs:500,volumePct:125});
  assert.deepEqual(envelopeCoordinate(-100,999,1000),{timeMs:0,volumePct:0});
  const keys=[{timeMs:0,volumePct:100},{timeMs:500,volumePct:80},{timeMs:1000,volumePct:100}];
  assert.deepEqual(moveEnvelopePoint(keys,1,2000,250,1000)[1],{timeMs:999,volumePct:200});
  assert.equal(insertEnvelopePoint(keys,500,40,1000),null);
  const added=insertEnvelopePoint(keys,250,90,1000);
  assert.equal(added.index,1);assert.ok(validEnvelope(added.keys,1000));
  assert.equal(validEnvelope([...keys].reverse(),1000),false);
});

test('La automatización de volumen conserva curvas al insertar y recortar',()=>{
  const keys=[{timeMs:0,volumePct:20,easing:'bezier',bezier:[.7,.05,.9,.8]},{timeMs:1000,volumePct:180}];
  const clip={volumeKeyframes:keys},inserted=insertEnvelopePoint(keys,400,Math.round(volumeAt(clip,400)),1000);
  assert.ok(validVolumeKeys(inserted.keys,1000));
  assert.equal(inserted.keys[0].easeTo,.4);assert.equal(inserted.keys[1].easeFrom,.4);
  const sliced=sliceVolumeKeys(keys,200,800);
  assert.ok(validVolumeKeys(sliced,600));
  for(const t of [0,50,200,350,599,600])
    assert.ok(Math.abs(volumeAt({volumeKeyframes:sliced},t)-volumeAt(clip,t+200))<1e-5);
  assert.equal(setEnvelopeCurve(keys,0,{easing:'easeIn'})[0].bezier,undefined);
  assert.equal(validVolumeKeys([{timeMs:0,volumePct:10,easing:'bezier',bezier:[2,0] }],1000),false);
  assert.notEqual(envelopePath(keys,100,1000),envelopePath(keys.map(({timeMs,volumePct})=>({timeMs,volumePct})),100,1000));
});
test('Los preajustes producen envolventes lineales editables',()=>{
  for(const kind of ['in','out','both','dip'])for(const len of [2,17,1000,10000])
    assert.ok(validEnvelope(envelopePreset(kind,len,100,500,25),len),kind+' '+len);
  const dip=envelopePreset('dip',10000,100,500,25);
  assert.equal(volumeAt({volumeKeyframes:dip},5000),25);
  const both=envelopePreset('both',4000,100,1000);
  assert.equal(volumeAt({volumeKeyframes:both},500),50);
  assert.equal(volumeAt({volumeKeyframes:both},3500),50);
  assert.match(envelopePath(both,100,4000),/^M.*L/);
  assert.match(envelopePath([],80,4000),/^M.*L/);
});
test('La forma de onda respeta el recorte y la curva de velocidad',()=>{
  const bins=Array(1024).fill(0);bins[700]=1;
  const medium={durationMs:10000},clip={inMs:6000,outMs:9000,speedCurve:[{at:0,rate:50},{at:1000,rate:200}]};
  assert.match(envelopeWavePath(bins,medium,clip),/^M.* Z$/);
  assert.equal(envelopeWavePath(null,medium,clip),'');
  assert.notEqual(envelopeWavePath(bins,medium,clip),envelopeWavePath(Array(1024).fill(0),medium,clip));
});
