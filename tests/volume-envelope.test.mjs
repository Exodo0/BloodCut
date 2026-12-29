import test from 'node:test';
import assert from 'node:assert/strict';
import {envelopePosition,envelopeCoordinate,validEnvelope,insertEnvelopePoint,moveEnvelopePoint,
  envelopePreset,envelopePath,envelopeWavePath} from '../public/volume-envelope.js';
import {volumeAt} from '../public/editing.js';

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
