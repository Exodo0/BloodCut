import test from 'node:test';
import assert from 'node:assert/strict';
import {boundsAt,sliceBounds,validBoundsKeys,boundsExpression} from '../public/mask-bounds.js';
import {maskStyle,maskFilter} from '../public/masks.js';

test('Límites animados conservan interpolación al recortar',()=>{
  const keys=[{timeMs:0,x:20,y:40,width:30,height:50,feather:0,easing:'easeInOut'},
    {timeMs:1000,x:80,y:60,width:60,height:70,feather:40}];
  const s={maskType:'ellipse',maskBoundsKeys:keys};
  assert.equal(validBoundsKeys(keys,1000),true);
  assert.equal(validBoundsKeys([keys[1],keys[0]],1000),false);
  assert.equal(validBoundsKeys([{...keys[0],width:0}],1000),false);
  const cut={...s,maskBoundsKeys:sliceBounds(s,250,750)};
  assert.equal(validBoundsKeys(cut.maskBoundsKeys,500),true);
  for(const t of [0,50,250,400,500])for(const f of ['x','y','width','height','feather'])
    assert.ok(Math.abs(boundsAt(cut,t)[f]-boundsAt(s,t+250)[f])<1e-8);
  assert.ok(boundsExpression(keys,'x',50).includes('T'));
  assert.notEqual(maskStyle(s,0).image,maskStyle(s,1000).image);
  assert.ok(maskFilter(s).includes('lt(T,'));
});
