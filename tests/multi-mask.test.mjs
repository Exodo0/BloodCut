import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultExtraMask,validExtraMasks,rasterizeMultiMask,hasAnimatedMultiMask,extraMaskAt,sliceExtraMasks,retimeExtraMasks} from '../public/multi-mask.js';
import {clipDefaults,validSettings} from '../public/editing.js';
import {copyAttributes,pasteAttributes} from '../public/clip-attributes.js';

test('Las máscaras adicionales combinan alfa en orden y validan sus límites',()=>{
  const extra=defaultExtraMask(),base=clipDefaults({maskType:'rectangle',maskWidth:90,maskHeight:90,extraMasks:[extra]});
  assert.equal(validSettings(base,1000),true);
  assert.equal(validExtraMasks([{...extra,width:0}]),false);
  assert.equal(validExtraMasks(Array(4).fill(extra)),false);
  assert.equal(validSettings({...base,maskType:'none'},1000),false);
  const at=(a,x,y)=>a[y*100+x];
  let a=rasterizeMultiMask(base,0,100,100);
  assert.equal(at(a,50,50),0);assert.equal(at(a,25,50),255);assert.equal(at(a,0,0),0);
  a=rasterizeMultiMask({...base,extraMasks:[{...extra,operation:'intersect'}]},0,100,100);
  assert.equal(at(a,50,50),255);assert.equal(at(a,25,50),0);
  a=rasterizeMultiMask({...base,extraMasks:[extra,{...extra,operation:'add',width:10,height:10}]},0,100,100);
  assert.equal(at(a,50,50),255);assert.equal(at(a,60,50),0);
  a=rasterizeMultiMask({...base,extraMasks:[{...extra,inverted:true,operation:'intersect'}]},0,100,100);
  assert.equal(at(a,50,50),0);assert.equal(at(a,25,50),255);
  const animated={...base,maskBoundsKeys:[{timeMs:0,x:25,y:50,width:40,height:80,feather:0},{timeMs:1000,x:75,y:50,width:40,height:80,feather:0}]};
  assert.equal(hasAnimatedMultiMask(animated),true);
  assert.equal(at(rasterizeMultiMask(animated,0,100,100),15,50),255);
  assert.equal(at(rasterizeMultiMask(animated,1000,100,100),15,50),0);
  const copied=copyAttributes({...base,inMs:0,outMs:1000},['video']);
  const pasted=pasteAttributes({inMs:0,outMs:500},['video'],copied,['mask']);
  assert.deepEqual(pasted.extraMasks,[extra]);assert.notEqual(pasted.extraMasks[0],extra);
});

test('La animación de máscaras adicionales conserva la trayectoria al cortar y retimar',()=>{
  const m={...defaultExtraMask(),keys:[{timeMs:0,x:20,y:50,width:30,height:40,feather:0,easing:'easeIn'},
    {timeMs:1000,x:80,y:50,width:50,height:60,feather:20,easing:'linear'}]};
  assert.equal(validExtraMasks([m],1000),true);assert.equal(validExtraMasks([m],999),false);
  assert.equal(hasAnimatedMultiMask({maskType:'rectangle',extraMasks:[m]}),true);
  assert.equal(extraMaskAt(m,500).x,35);
  const right=sliceExtraMasks([m],400,1000)[0];
  assert.ok(Math.abs(extraMaskAt(right,100).x-extraMaskAt(m,500).x)<1e-8);
  const fast=retimeExtraMasks([m],t=>Math.round(t/2))[0];
  assert.equal(extraMaskAt(fast,250).x,35);
  const base=clipDefaults({maskType:'rectangle',extraMasks:[m]});
  const a=rasterizeMultiMask(base,0,100,100),b=rasterizeMultiMask(base,1000,100,100);
  assert.notDeepEqual(a,b);
  const copied=copyAttributes({...base,inMs:0,outMs:1000},['video']);
  const pasted=pasteAttributes({inMs:0,outMs:500},['video'],copied,['mask']);
  assert.equal(pasted.extraMasks[0].keys[1].timeMs,500);
});
