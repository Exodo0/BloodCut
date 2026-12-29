import test from 'node:test';
import assert from 'node:assert/strict';
import {gradeAt,validGradeKeys,sliceGradeKeys,animatedGradeFilter} from '../public/color-automation.js';
import {clipDefaults,validSettings} from '../public/editing.js';
import {copyAttributes,pasteAttributes} from '../public/clip-attributes.js';

test('El color animado valida, interpola y conserva la curva al cortar y copiar',()=>{
  const keys=[{timeMs:0,brightness:-50,contrast:80,saturation:20,easing:'easeIn'},
    {timeMs:1000,brightness:50,contrast:120,saturation:180,easing:'linear'}];
  assert.equal(validGradeKeys(keys,1000),true);assert.equal(validGradeKeys(keys,999),false);
  assert.equal(validGradeKeys([{...keys[0],saturation:201}],1000),false);
  const c=clipDefaults({colorKeys:keys});assert.equal(validSettings(c,1000),true);
  assert.deepEqual(gradeAt(c,500),{brightness:-25,contrast:90,saturation:60});
  const sliced=sliceGradeKeys(c,500,1000);assert.deepEqual(gradeAt({colorKeys:sliced},0),gradeAt(c,500));
  assert.deepEqual(gradeAt({colorKeys:sliced},250),gradeAt(c,750));
  assert.match(animatedGradeFilter(c),/eval=frame/);
  const copied=copyAttributes({...c,inMs:0,outMs:1000},['video']);
  const pasted=pasteAttributes({inMs:0,outMs:500},['video'],copied,['color']);
  assert.equal(pasted.colorKeys[1].timeMs,500);assert.notEqual(pasted.colorKeys[0],keys[0]);
});
