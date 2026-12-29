import test from 'node:test';
import assert from 'node:assert/strict';
import {packTracks,magneticPlace,magneticTrim,trackBlocks} from '../public/magnetic.js';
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
