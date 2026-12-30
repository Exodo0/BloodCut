import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCurves} from '../public/color-curves.js';
import {validCurveKeys,curveSamplesAt,curveOutputLuts,editableCurvesAt,sliceCurveKeys,curveHald} from '../public/curve-automation.js';

function fixture(){
  const a=defaultCurves(),b=defaultCurves();
  b.r=[{x:0,y:0},{x:128,y:40},{x:255,y:180}];
  return {curveKeys:[{timeMs:0,curves:a,easing:'easeIn'},{timeMs:1000,curves:b}]};
}
test('Curvas RGB animadas interpolan canales y validan tiempos y puntos',()=>{
  const c=fixture();assert.ok(validCurveKeys(c.curveKeys,1000));
  assert.equal(curveSamplesAt(c,500).r[255],255+(180-255)*.25);
  assert.equal(curveOutputLuts(c,500).r[255],236.25);
  assert.equal(curveOutputLuts(c,500).g[128],128);
  assert.deepEqual(editableCurvesAt(c,1000),c.curveKeys[1].curves);
  assert.ok(validCurveKeys([{timeMs:0,curves:editableCurvesAt(c,500)}],1000));
  assert.equal(validCurveKeys([...c.curveKeys].reverse(),1000),false);
  assert.equal(validCurveKeys([{timeMs:0,curves:{}}],1000),false);
  assert.equal(validCurveKeys(c.curveKeys,999),false);
  assert.equal(curveHald(c,500).length,216*216*3);
});
test('Recortar curvas conserva la aceleración y la trayectoria de color',()=>{
  const c=fixture(),part={curveKeys:sliceCurveKeys(c,250,750)};
  assert.ok(validCurveKeys(part.curveKeys,500));
  for(const t of [0,125,250,375,500])for(const ch of ['r','g','b']){
    const a=curveOutputLuts(c,t+250)[ch],b=curveOutputLuts(part,t)[ch];
    assert.ok(Math.max(...a.map((v,i)=>Math.abs(v-b[i])))<=2);
  }
  assert.equal(sliceCurveKeys(c,1200,1500).length,1);
  const late={curveKeys:c.curveKeys.map(k=>({...k,timeMs:k.timeMs+100}))};
  assert.ok(validCurveKeys(sliceCurveKeys(late,0,1200),1200));
});
