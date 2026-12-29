import test from 'node:test';
import assert from 'node:assert/strict';
import {packTracks,magneticPlace,magneticTrim,trackBlocks,shiftLinked,planMagneticCuts,magneticGroupTarget} from '../public/magnetic.js';
const c=(id,startMs,outMs=1000,trackId='v')=>({id,startMs,inMs:0,outMs,trackId});
const p=clips=>({tracks:[{id:'v',magnetic:true},{id:'w',magnetic:true},{id:'a'}],clips});
const positions=p=>Object.fromEntries(p.clips.map(c=>[c.id,[c.trackId,c.startMs]]));
test('Pista magnética compacta bloques y conserva transiciones superpuestas',()=>{
  const project=p([c('a',500),c('b',1300),c('c',3000)]);
  const packed=packTracks(project,['v']);
  assert.deepEqual(positions(packed),{a:['v',0],b:['v',800],c:['v',1800]});
  assert.equal(trackBlocks(packed.clips,'v').length,2);assert.equal(project.clips[0].startMs,500);
});
test('Insertar, mover y sacar clips desplaza la pista magnética',()=>{
  const before=p([c('a',0),c('b',1000),c('c',2000)]);
  const inserted=magneticPlace(before,{...before,clips:[...before.clips,c('new',1100,500)]},['new'],'new');
  assert.deepEqual(positions(inserted),{a:['v',0],b:['v',1500],c:['v',2500],new:['v',1000]});
  const moved=magneticPlace(before,{...before,clips:before.clips.map(x=>x.id==='a'?{...x,startMs:3000}:x)},['a'],'a');
  assert.deepEqual(positions(moved),{a:['v',2000],b:['v',0],c:['v',1000]});
  const out=magneticPlace(before,{...before,clips:before.clips.map(x=>x.id==='b'?{...x,trackId:'a',startMs:500}:x)},['b'],'b');
  assert.deepEqual(positions(out),{a:['v',0],b:['a',500],c:['v',1000]});
});
test('Los grupos conservan sus distancias y rechazan bordes incompatibles',()=>{
  const before=p([c('a',0),c('b',1000),c('c',2000)]);
  const after={...before,clips:before.clips.map(x=>x.id==='a'?{...x,startMs:3000}:x.id==='b'?{...x,startMs:4000}:x)};
  assert.deepEqual(positions(magneticPlace(before,after,['a','b'],'a')),{a:['v',1000],b:['v',2000],c:['v',0]});
  const multi=p([c('x',0,1000),c('y',0,1000,'w'),c('v1',1000,1000),c('w1',1000,1500,'w')]);
  const shifted={...multi,clips:multi.clips.map(x=>['x','y'].includes(x.id)?{...x,startMs:x.id==='x'?2000:2250}:x)};
  assert.throws(()=>magneticPlace(multi,shifted,['x','y'],'x'),/borde magnético común/);
});
test('Recortar una pista magnética desplaza los cortes siguientes y conserva transiciones',()=>{
  const before=p([c('a',0),c('b',800),c('c',1800)]);
  const after={...before,clips:before.clips.map(x=>x.id==='a'?{...x,inMs:200,startMs:200}:x)};
  const result=magneticTrim(before,after,'a');
  assert.deepEqual(positions(result),{a:['v',0],b:['v',600],c:['v',1600]});
  assert.equal(result.clips[0].inMs,200);
});
test('Los cortes de inserción conservan distancias y aprovechan los huecos del grupo',()=>{
  const base=p([c('a',0,2000),c('b',0,2000,'w')]);
  const moving=[c('x',500,200),c('y',750,200,'w'),c('z',1000,200)];
  const plan=planMagneticCuts(base,moving,['v','w']);
  assert.equal(plan.delta,0);
  assert.deepEqual(plan.events,[{trackId:'v',at:500,length:200},{trackId:'v',at:800,length:200},{trackId:'w',at:750,length:200}]);
  assert.throws(()=>planMagneticCuts(p([]),moving,['v','w']),/No hay espacio/);
});
test('Los desplazamientos magnéticos mantienen la sincronía vinculada',()=>{
  const project=p([{...c('v',0),linkId:'l'},{...c('a',0,1000,'a'),linkId:'l'}]);
  assert.deepEqual(positions(shiftLinked(project,new Map([['v',300]]))),{v:['v',300],a:['a',300]});
  assert.throws(()=>shiftLinked(project,new Map([['v',300],['a',0]])),/incompatibles/);
});
test('La guía anticipa el punto de inserción cuando los cortes no coinciden',()=>{
  const before=p([c('a',0,1000),c('b',1000,1000),c('c',0,700,'w'),c('d',700,1300,'w'),
    c('x',0,200,'a'),c('y',250,200,'a')]);
  const after={...before,clips:before.clips.map(x=>x.id==='x'?{...x,trackId:'v',startMs:500}:
    x.id==='y'?{...x,trackId:'w',startMs:750}:x)};
  assert.equal(magneticGroupTarget(before,after,['x','y'],'x'),500);
});
