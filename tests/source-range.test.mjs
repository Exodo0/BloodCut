import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceFrameMs,snapSourceTime,stepSourceTime,validSourceRange,validSourceRanges,sourceTimecode} from '../public/source-range.js';

test('El visor usa la frecuencia del origen y respeta los límites',()=>{
  const media={id:'v',fps:30000/1001,durationMs:2000};
  assert.ok(Math.abs(sourceFrameMs(media)-1001/30)<1e-8);
  assert.equal(snapSourceTime(70,media),67);
  assert.equal(stepSourceTime(67,1,media),100);
  assert.equal(stepSourceTime(0,-1,media),0);
  assert.equal(stepSourceTime(2000,10,media),2000);
  assert.equal(sourceTimecode(3723004),'01:02:03.004');
  assert.ok(validSourceRange({inMs:0,outMs:2000},media));
  assert.equal(validSourceRange({inMs:10,outMs:10},media),false);
  assert.ok(validSourceRanges({v:{inMs:100,outMs:500}},[media]));
  assert.equal(validSourceRanges({missing:{inMs:0,outMs:10}},[media]),false);
});
