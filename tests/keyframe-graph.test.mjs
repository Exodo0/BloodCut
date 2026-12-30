import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleTransform,editTransformFrames} from '../public/visual-transform.js';
import {interpolationFactor,validTransformInterpolation,interpolationExpression} from '../public/interpolation.js';
import {opacityAt,sliceOpacity,validOpacityKeys} from '../public/opacity.js';
import {graphBezier,insertGraphKey,moveGraphKey,setGraphCurve} from '../public/keyframe-graph.js';

const clip={startMs:0,inMs:0,outMs:1000,rotation:0,keyframes:[
  {timeMs:0,scale:1,x:0,y:0,channelEasings:{x:{easing:'bezier',bezier:[0,0]},y:{easing:'bezier',bezier:[1,1]}}},
  {timeMs:1000,scale:2,x:1,y:1}],opacityKeyframes:[{timeMs:0,opacityPct:0,easing:'bezier',bezier:[0,1]},{timeMs:1000,opacityPct:100}]};
test('Curvas independientes y controles cúbicos válidos',()=>{
  const v=sampleTransform(clip.keyframes,500);assert.equal(v.x,.125);assert.equal(v.y,.875);assert.equal(v.scale,1.5);
  assert.equal(opacityAt(clip,500),50);assert.ok(validOpacityKeys(clip.opacityKeyframes,1000));
  assert.ok(validTransformInterpolation(clip.keyframes[0]));
  assert.equal(validTransformInterpolation({channelEasings:{x:{easing:'bezier',bezier:[-1,0]}}}),false);
  assert.match(interpolationExpression({easing:'bezier',bezier:[0,0]},'p'),/p/);
  assert.ok(Math.abs(graphBezier({easing:'easeIn'})[1]-1/3)<.0001);
});
test('Insertar claves conserva las curvas de cada canal y opacidad',()=>{
  const frames=insertGraphKey(clip,'x',437),opacity=insertGraphKey(clip,'opacityPct',437);
  for(const t of [0,100,399,400,700,999]) {
    const a=sampleTransform(clip.keyframes,t),b=sampleTransform(frames,t);
    assert.ok(Math.abs(a.x-b.x)<1e-8&&Math.abs(a.y-b.y)<1e-8);
    assert.ok(Math.abs(opacityAt(clip,t)-opacityAt({opacityKeyframes:opacity},t))<1e-8);
  }
  const part=sliceOpacity(clip,200,800);
  assert.ok(Math.abs(opacityAt({opacityKeyframes:part},300)-opacityAt(clip,500))<1e-8);
  const moved=moveGraphKey(frames,1,'x',1200,9,1000);assert.equal(moved[1].timeMs,999);assert.equal(moved[1].x,2);
  const edited=setGraphCurve(frames,0,'x',{easing:'linear'});assert.equal(edited[0].channelEasings.y.easing,'bezier');
});
