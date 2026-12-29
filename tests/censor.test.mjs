import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCensor,validCensor,censorBounds,sliceCensor,trackedCensorKeys,censorMaskExpression} from '../public/censor.js';
import {adjustmentDefaults,validAdjustment} from '../public/adjustments.js';

test('Censura valida límites, interpola y conserva la zona al recortar',()=>{
  const c=defaultCensor();c.keys.push({...c.keys[0],timeMs:1000,x:75,width:20,easing:'easeInOut'});
  assert.equal(validCensor(c,1000),true);
  assert.equal(validCensor({...c,keys:[{...c.keys[0],x:1}]},1000),false);
  assert.equal(validCensor({...c,mode:'unknown'},1000),false);
  assert.equal(validAdjustment({...adjustmentDefaults(),id:'a',trackId:'t',startMs:0,endMs:1000,censor:c}),true);
  assert.equal(validAdjustment({...adjustmentDefaults(),id:'a',trackId:'t',startMs:0,endMs:1000,censor:c,blur:10}),false);
  const sliced=sliceCensor(c,200,800);
  assert.equal(validCensor(sliced,600),true);
  for(const t of [0,100,300,600])assert.ok(Math.abs(censorBounds(sliced,t).x-censorBounds(c,t+200).x)<1e-6);
  assert.match(censorMaskExpression(c,2),/T-\(2\)/);
});
test('El seguimiento se copia al lienzo con transformación y margen',()=>{
  const clip={inMs:0,outMs:1000,startMs:0,fit:'contain',speedPct:100,trackingFrames:[
    {sourceMs:0,x:100,y:300,width:200,height:200},{sourceMs:1000,x:600,y:300,width:200,height:200}]};
  const keys=trackedCensorKeys(clip,{width:320,height:180},{width:320,height:180});
  assert.ok(keys.length>=2&&keys.length<=40);
  assert.ok(keys[0].x<keys.at(-1).x);
  assert.ok(Math.abs(keys[0].x-20)<.01);
  assert.equal(validCensor({...defaultCensor(),keys},1000),true);
});
