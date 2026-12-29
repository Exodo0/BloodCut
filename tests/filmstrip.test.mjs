import test from 'node:test';
import assert from 'node:assert/strict';
import {filmstripTimes} from '../public/filmstrip.js';
import {filmFrameTime} from '../film-frame.mjs';
import {timeToSource} from '../public/retiming.js';
import {duration} from '../public/editing.js';

test('La tira muestrea el origen según la curva de velocidad y el recorte',()=>{
  const clip={inMs:2000,outMs:12000,speedPct:100,speedCurve:[{at:0,rate:50},{at:1000,rate:400}]};
  const times=filmstripTimes(clip,{durationMs:15000},8);
  assert.equal(times.length,8);
  assert.ok(times.every((v,i)=>v>=2000&&v<=12000&&(!i||v>=times[i-1])));
  const ideal=clip.inMs+timeToSource(clip,duration(clip)*.5/8);
  assert.ok(Math.abs(times[0]-ideal)<=250);
  assert.deepEqual(filmstripTimes(clip,{durationMs:0},8),[]);
  assert.equal(filmstripTimes(clip,{durationMs:15000},100).length,16);
});

test('Los tiempos de miniatura se validan y agrupan en intervalos de 100 ms',()=>{
  assert.equal(filmFrameTime('149',1000),100);
  assert.equal(filmFrameTime('151',1000),200);
  assert.equal(filmFrameTime('999',1000),900);
  for(const value of [null,'-1','1.5','1000','abc','9007199254740999'])
    assert.throws(()=>filmFrameTime(value,1000));
});
