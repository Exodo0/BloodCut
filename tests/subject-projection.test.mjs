import test from 'node:test';
import assert from 'node:assert/strict';
import {subjectPosition,subjectOverlayFrames} from '../public/subject-projection.js';
test('Seguimiento proyecta el sujeto con giro animado y conserva el giro del gráfico',()=>{
  const source={inMs:0,outMs:1000,speedPct:100,startMs:0,rotation:0,fit:'contain',
    trackingFrames:[{sourceMs:0,x:700,y:400,width:100,height:200},{sourceMs:1000,x:700,y:400,width:100,height:200}],
    keyframes:[{timeMs:0,scale:1,x:0,y:0,rotation:0},{timeMs:1000,scale:1,x:0,y:0,rotation:90}]};
  const medium={width:100,height:100},canvas={width:100,height:100};
  const end=subjectPosition(source,medium,canvas,1000);
  assert.ok(Math.abs(end.x)<1e-8);assert.ok(Math.abs(end.y-.25)<1e-8);
  const overlay={startMs:0,inMs:0,outMs:1000,speedPct:100,
    keyframes:[{timeMs:0,scale:1,x:0,y:0,rotation:15},{timeMs:1000,scale:1,x:0,y:0,rotation:30}]};
  const keys=subjectOverlayFrames(source,overlay,medium,canvas);
  assert.equal(keys[0].rotation,15);assert.equal(keys.at(-1).rotation,30);
});

test('El seguimiento proyecta el sujeto dentro del recorte de origen',()=>{
  const source={inMs:0,outMs:1000,speedPct:100,startMs:0,fit:'contain',
    sourceCrop:{x:500,y:0,width:500,height:1000},
    trackingFrames:[{sourceMs:0,x:700,y:400,width:100,height:200}]};
  const p=subjectPosition(source,{width:200,height:100},{width:100,height:100},0);
  assert.ok(Math.abs(p.x)<1e-8);assert.ok(Math.abs(p.y)<1e-8);
});
