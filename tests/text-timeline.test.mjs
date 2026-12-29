import test from 'node:test';
import assert from 'node:assert/strict';
import {packTextLanes,textDragTiming,titleTimingRange,validMotionRange,captionOffsets} from '../public/text-timeline.js';
import {titleMotion,titleMotionExpr,validTitleMotion,defaultTitleMotion,captionMotionExpr,textSizeFilter} from '../public/title-motion.js';

test('Los textos solapados usan carriles y sus bordes se pueden ajustar',()=>{
  const items=[{startMs:0,endMs:100},{startMs:50,endMs:150},{startMs:100,endMs:200}];
  assert.deepEqual(packTextLanes(items).map(l=>l.length),[2,1]);
  assert.deepEqual(textDragTiming(items[0],'move',-50),{startMs:0,endMs:100});
  assert.deepEqual(textDragTiming(items[0],'left',500),{startMs:99,endMs:100});
  assert.deepEqual(textDragTiming(items[0],'right',-500),{startMs:0,endMs:1});
  assert.deepEqual(textDragTiming(items[0],'move',40,n=>n===140?150:n),{startMs:50,endMs:150});
});

test('Los subtítulos simultáneos ocupan carriles con espacio para varias líneas',()=>{
  const offsets=captionOffsets([{id:'a',startMs:0,endMs:1000,text:'Uno\nDos'},
    {id:'b',startMs:500,endMs:1500,text:'Tres'},{id:'c',startMs:1500,endMs:2000,text:'Cuatro'}]);
  assert.equal(offsets.get('a'),150);assert.ok(offsets.get('b')>=310);
  assert.equal(offsets.get('c'),150);
});

test('Entrada y salida independientes respetan dirección, duración y curvas',()=>{
  const motion={enter:{type:'up',durationMs:400,easing:'easeOut'},exit:{type:'left',durationMs:800,easing:'linear'}};
  const t={startMs:1000,endMs:3000,x:.5,y:.5,motion};
  assert.equal(validTitleMotion(motion),true);
  assert.equal(validTitleMotion({...motion,exit:{...motion.exit,durationMs:0}}),false);
  assert.equal(titleMotion(t,1000).y,.1);
  assert.equal(titleMotion(t,1200).opacity,.75);
  assert.equal(titleMotion(t,2000).opacity,1);
  assert.equal(titleMotion(t,2600).x,-.1);
  const cut={...t,startMs:1250,motionRange:titleTimingRange(t,1250,3000)};
  for(const ms of [1250,1400,2300,2800])assert.deepEqual(titleMotion(cut,ms),titleMotion(t,ms));
  assert.ok(titleMotionExpr(t).alpha.includes('clip('));
  assert.equal(validTitleMotion(defaultTitleMotion()),true);
});

test('Escala tipográfica y rebote conservan la fase al dividir',()=>{
  for(const type of ['pop','zoom','bounce']) {
    const motion={enter:{type,durationMs:400,easing:'linear'},exit:{type:'none',durationMs:300,easing:'linear'}};
    const t={startMs:1000,endMs:3000,x:.5,y:.5,motion};
    assert.equal(validTitleMotion(motion),true);
    assert.ok(titleMotion(t,1000).scale<1);
    assert.equal(titleMotion(t,1400).scale,1);
    const cut={...t,startMs:1100,motionRange:titleTimingRange(t,1100,3000)};
    for(const ms of [1100,1220,1390,2000])assert.deepEqual(titleMotion(cut,ms),titleMotion(t,ms));
    assert.ok(textSizeFilter(80,titleMotionExpr(t)).includes('fontsize='));
    assert.ok(captionMotionExpr(t,150).scale);
  }
  const t={startMs:0,endMs:2000,motion:{enter:{type:'bounce',durationMs:1000,easing:'linear'},exit:{type:'none',durationMs:300,easing:'linear'}}};
  assert.ok(titleMotion(t,550).scale>1);
  assert.ok(titleMotion(t,780).scale<1);
});
test('La animación de títulos conserva su intervalo al cortar y mover',()=>{
  const t={startMs:1000,endMs:3000,animation:'fade',animationMs:500};
  const right={...t,startMs:1250,motionRange:titleTimingRange(t,1250,3000)};
  assert.equal(validMotionRange(right.motionRange,right),true);
  for(const at of [1250,1500,2200,2900])assert.deepEqual(titleMotion(right,at),titleMotion(t,at));
  const moved={...right,startMs:250,endMs:2000,motionRange:titleTimingRange(right,250,2000)};
  assert.deepEqual(titleMotion(moved,500),titleMotion(right,1500));
  assert.ok(titleMotionExpr(moved).alpha.includes('clip('));
});
