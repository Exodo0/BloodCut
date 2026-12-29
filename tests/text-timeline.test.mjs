import test from 'node:test';
import assert from 'node:assert/strict';
import {packTextLanes,textDragTiming,titleTimingRange,validMotionRange} from '../public/text-timeline.js';
import {titleMotion,titleMotionExpr} from '../public/title-motion.js';

test('Los textos solapados usan carriles y sus bordes se pueden ajustar',()=>{
  const items=[{startMs:0,endMs:100},{startMs:50,endMs:150},{startMs:100,endMs:200}];
  assert.deepEqual(packTextLanes(items).map(l=>l.length),[2,1]);
  assert.deepEqual(textDragTiming(items[0],'move',-50),{startMs:0,endMs:100});
  assert.deepEqual(textDragTiming(items[0],'left',500),{startMs:99,endMs:100});
  assert.deepEqual(textDragTiming(items[0],'right',-500),{startMs:0,endMs:1});
  assert.deepEqual(textDragTiming(items[0],'move',40,n=>n===140?150:n),{startMs:50,endMs:150});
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
