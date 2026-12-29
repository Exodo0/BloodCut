import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineContentWidth,timelineZoomFactor,rulerTicks,rulerTime,parseTimelineTime} from '../public/timeline-view.js';
import {IntervalIndex} from '../public/timeline-index.js';

test('Los intervalos visibles incluyen clips largos y excluyen límites contiguos',()=>{
  const items=[{id:'long',startMs:0,endMs:10000},{id:'a',startMs:100,endMs:200},{id:'b',startMs:200,endMs:300}];
  const index=new IntervalIndex(items);
  assert.deepEqual(index.overlapping(200,250).map(x=>x.id),['long','b']);
  assert.deepEqual(index.overlapping(9000,10000).map(x=>x.id),['long']);
  assert.deepEqual(index.overlapping(300,300),[]);
});

test('El zoom conserva la escala de ajuste y permite precisión en montajes largos',()=>{
  assert.equal(timelineContentWidth(1170,170,0),1170);
  assert.equal(timelineContentWidth(1170,170,10),2170);
  assert.equal(timelineZoomFactor(2170,1170,170),2);
  assert.equal(timelineContentWidth(1170,170,140),8000000);
  const ticks=rulerTicks(1798000,1802000,3600000,3600000);
  assert.ok(ticks.length>10&&ticks.length<100);
  assert.ok(ticks.every(t=>t.ms>=1797000&&t.ms<=1803000));
  assert.equal(rulerTime(3661234,100),'01:01:01.234');
});
test('El salto acepta segundos, minutos y horas con milisegundos',()=>{
  assert.equal(parseTimelineTime('01:02.500'),62500);
  assert.equal(parseTimelineTime('01:02:03.04'),3723040);
  assert.equal(parseTimelineTime('12.5'),12500);
  for(const value of ['','-2','1:60','1:60:00','1:2:3:4','1.2345'])assert.equal(parseTimelineTime(value),null);
});
