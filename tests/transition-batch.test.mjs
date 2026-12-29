import test from 'node:test';
import assert from 'node:assert/strict';
import {transitionCuts,planTransitionBatch} from '../public/transition-batch.js';

const clip=(id,trackId,startMs,len=2000,extra={})=>({id,trackId,startMs,inMs:0,outMs:len,...extra});
const project=()=>({tracks:[{id:'v',kind:'video'},{id:'a',kind:'audio'}],clips:[
  clip('v1','v',0,2000,{linkId:'g1'}),clip('v2','v',2000,2000,{linkId:'g2'}),clip('v3','v',4000),
  clip('a1','a',0,2000,{linkId:'g1'}),clip('a2','a',2000,2000,{linkId:'g2'})]});
const options={trackId:'v',clipIds:['v2','v3'],durationMs:500,transitionType:'iris'};

test('El lote desplaza cortes y audio vinculado sin modificar el original',()=>{
  const p=project(),snapshot=structuredClone(p),cuts=transitionCuts(p,'v',500);
  assert.deepEqual(cuts.map(c=>c.clipId),['v2','v3']);
  const plan=planTransitionBatch(p,options);assert.equal(plan.error,undefined);
  const c=id=>plan.clips.find(x=>x.id===id);
  assert.equal(c('v2').startMs,1500);assert.equal(c('a2').startMs,1500);
  assert.equal(c('v3').startMs,3000);assert.equal(c('v2').transitionType,'iris');
  assert.equal(c('a1').audioTailMs,500);assert.equal(c('a2').fadeInMs,500);
  assert.equal(plan.shiftMs,1000);assert.equal(plan.linkedShiftCount,1);
  assert.deepEqual(p,snapshot);
});
test('El lote protege fundidos, bloqueos y clips ajenos',()=>{
  const p=project();p.tracks[1].locked=true;
  assert.match(planTransitionBatch(p,options).error,/bloqueada/);
  const q=project();q.clips.push(clip('other','a',1500,400));
  assert.match(planTransitionBatch(q,options).error,/superpondría/);
  const r=project();r.clips[1].fadeInMs=200;
  assert.match(planTransitionBatch(r,options).error,/fundido/);
  assert.match(planTransitionBatch(project(),{...options,clipIds:['v2','v2']}).error,/Selecciona/);
  assert.match(planTransitionBatch(project(),{...options,durationMs:2000}).error,/cabe/);
});
test('Un corte parcial desplaza los siguientes clips sin crear otras transiciones',()=>{
  const plan=planTransitionBatch(project(),{...options,clipIds:['v3']});
  assert.equal(plan.error,undefined);
  assert.equal(plan.clips.find(c=>c.id==='v2').startMs,2000);
  assert.equal(plan.clips.find(c=>c.id==='v3').startMs,3500);
  assert.equal(plan.clips.find(c=>c.id==='v3').fadeInMs,500);
});
