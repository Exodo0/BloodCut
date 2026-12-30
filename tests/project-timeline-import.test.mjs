import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {importProjectTimeline} from '../project-timeline-import.mjs';
import {parseCube} from '../public/color-luts.js';
import {validCompoundLibrary} from '../public/compound-clips.js';

const project=()=>({projectId:randomUUID(),canvas:'landscape',media:[],tracks:[],clips:[],titles:[],captions:[],adjustments:[],markers:[]});
test('Importa capas, medios derivados, vínculos, LUT y texto animado con identificadores independientes',()=>{
  const target=project(),source=project(),lutId=randomUUID();
  const lut=parseCube('LUT_3D_SIZE 2\n'+Array(8).fill('0 0 0').join('\n'),{id:lutId,name:'Negro'});
  source.colorLuts=[lut];source.tracks=[{id:'v',kind:'video'},{id:'a',kind:'audio'}];
  source.media=[{id:'m',path:'/shared/video.mp4',durationMs:2000,hasVideo:true,hasAudio:true},
    {id:'r',path:'/shared/reverse.mp4',durationMs:2000,hasVideo:true,derivedFrom:'m'}];
  source.clips=[{id:'v1',trackId:'v',mediaId:'r',startMs:100,inMs:0,outMs:500,linkId:'pair',lutId,
    reverseSource:{mediaId:'m',inMs:0,outMs:500,stabilizedId:null}},
    {id:'a1',trackId:'a',mediaId:'m',startMs:100,inMs:0,outMs:500,linkId:'pair'}];
  source.titles=[{id:'t',startMs:100,endMs:500,motionRange:{startMs:50,endMs:550}}];
  source.markers=[{id:'mark',timeMs:200,label:'Marca'}];source.sourceRanges={m:{inMs:0,outMs:500}};
  const before=structuredClone(source),out=importProjectTimeline(target,source,{startMs:1000});
  assert.deepEqual(source,before);assert.equal(target.clips.length,0);
  assert.equal(out.clips[0].startMs,1100);assert.equal(out.clips[0].linkId,out.clips[1].linkId);
  assert.notEqual(out.clips[0].linkId,'pair');assert.equal(out.clips[0].lutId,out.colorLuts[0].id);
  assert.equal(out.media[1].derivedFrom,out.media[0].id);assert.equal(out.clips[0].reverseSource.mediaId,out.media[0].id);
  assert.equal(out.media[0].path,source.media[0].path);assert.deepEqual(out.sourceRanges[out.media[0].id],source.sourceRanges.m);
  assert.deepEqual(out.titles[0].motionRange,{startMs:1050,endMs:1550});assert.equal(out.markers[0].timeMs,1200);
  const twice=importProjectTimeline(out,source,{startMs:0});
  assert.equal(twice.colorLuts.length,1);assert.notEqual(twice.clips[0].id,twice.clips[2].id);
});
test('Rechaza lienzos distintos sin autorización, solo y tiempos inválidos',()=>{
  const target=project(),source=project();source.canvas='vertical';source.titles=[{id:'t',startMs:0,endMs:100}];
  assert.throws(()=>importProjectTimeline(target,source,{startMs:0}),/lienzos/);
  assert.equal(importProjectTimeline(target,source,{startMs:0,allowCanvasMismatch:true}).titles.length,1);
  source.canvas='landscape';source.tracks=[{id:'v',kind:'video',audio:{solo:true}}];
  assert.throws(()=>importProjectTimeline(target,source,{startMs:0}),/solo/);
  source.tracks=[];assert.throws(()=>importProjectTimeline(target,source,{startMs:-1}),/inválidos/);
});
test('Conserva definiciones de compuestos anidados y sus pistas',()=>{
  const target=project(),source=project(),track={id:'v',kind:'video'};
  source.tracks=[track];source.media=[{id:'m',durationMs:1000,hasVideo:true},
    {id:'compound',durationMs:500,hasVideo:true,compound:{version:1,durationMs:500,trackId:'v',tracks:[track],
      clips:[{id:'inner',trackId:'v',mediaId:'m',startMs:0,inMs:0,outMs:500}]}}];
  source.clips=[{id:'outer',trackId:'v',mediaId:'compound',startMs:0,inMs:0,outMs:500}];
  assert.ok(validCompoundLibrary(source));
  const out=importProjectTimeline(target,source,{startMs:250});
  assert.ok(validCompoundLibrary(out));assert.equal(out.clips[0].mediaId,out.media[1].id);
  assert.equal(out.media[1].compound.clips[0].mediaId,out.media[0].id);
  assert.equal(out.media[1].compound.trackId,out.tracks[0].id);
});
