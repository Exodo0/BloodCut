import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleTransform,editTransformFrames,editRotation,visualBounds,gestureTransform,insideVisualBounds} from '../public/visual-transform.js';
test('Transformación visual conserva curvas y modifica una clave o toda la trayectoria',()=>{
  const keys=[{timeMs:0,scale:1,x:0,y:0,easing:'easeIn'},{timeMs:1000,scale:2,x:1,y:0}];
  const mid=sampleTransform(keys,500);assert.equal(mid.x,.25);
  const split=editTransformFrames(keys,500,mid,true);
  for(const t of [100,400,500,800])assert.ok(Math.abs(sampleTransform(split,t).x-sampleTransform(keys,t).x)<.0001);
  const moved=editTransformFrames(keys,500,{...mid,x:mid.x+.2},false);
  assert.equal(moved[0].x,.2);assert.equal(moved[1].x,1.2);
  const first=editTransformFrames([],500,{scale:2,x:.1,y:0},true);
  assert.equal(first.length,2);assert.equal(first[0].timeMs,0);assert.equal(first[1].timeMs,500);
});
test('Giro visual crea claves, conserva vueltas y desplaza la trayectoria',()=>{
  const keys=[{timeMs:0,scale:1,x:0,y:0,rotation:0,easing:'easeIn'},
    {timeMs:1000,scale:1,x:0,y:0,rotation:720}];
  assert.equal(sampleTransform(keys,500).rotation,180);
  const inserted=editTransformFrames(keys,500,{scale:2,x:.2,y:0},true);
  for(const t of [100,400,500,800])assert.ok(Math.abs(sampleTransform(inserted,t).rotation-sampleTransform(keys,t).rotation)<.01);
  const moved=editRotation(keys,500,210,false,0);
  assert.equal(moved.keyframes[0].rotation,30);assert.equal(moved.keyframes[1].rotation,750);
  const animated=editRotation(keys,500,200,true,0);
  assert.equal(animated.keyframes[1].rotation,200);
  assert.equal(editRotation([],0,-90,false).rotation,270);
});
test('Geometría visual respeta ajuste, giro y límites de gestos',()=>{
  const transform={scale:1,x:0,y:0},frame={width:200,height:400};
  const b=visualBounds({...frame,mediaWidth:400,mediaHeight:200,transform});
  assert.deepEqual([b.cx,b.cy,b.width,b.height],[100,200,200,100]);
  assert.ok(insideVisualBounds({x:100,y:200},b));assert.ok(!insideVisualBounds({x:100,y:100},b));
  const move=gestureTransform('move',{x:100,y:200},{x:120,y:240},b,transform,0,frame);
  assert.equal(move.x,.1);assert.equal(move.y,.1);
  const resize=gestureTransform('resize',{x:200,y:250},{x:300,y:300},b,transform,0,frame);
  assert.equal(resize.scale,2);
  const rotate=gestureTransform('rotate',{x:150,y:200},{x:100,y:250},b,transform,0,frame);
  assert.equal(rotate.rotation,90);
  const tilted=visualBounds({...frame,mediaWidth:400,mediaHeight:200,transform,rotation:90});
  assert.ok(insideVisualBounds({x:100,y:280},tilted));assert.ok(!insideVisualBounds({x:180,y:200},tilted));
});
