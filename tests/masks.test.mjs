import test from 'node:test';
import assert from 'node:assert/strict';
import {validPolygon,defaultPolygon,rasterizePolygon,maskStyle,maskFilter} from '../public/masks.js';

test('Polígonos simples, cóncavos y suavizado interior',()=>{
  const square=defaultPolygon(),concave=[{x:100,y:100},{x:900,y:100},{x:500,y:500},{x:900,y:900},{x:100,y:900}];
  assert.equal(validPolygon(square),true);assert.equal(validPolygon(concave),true);
  assert.equal(validPolygon([square[0],square[2],square[1],square[3]]),false);
  assert.equal(validPolygon([square[0],square[0],square[2]]),false);
  const hard=rasterizePolygon(concave,0,100,100),soft=rasterizePolygon(square,40,100,100);
  assert.equal(hard[50*100+20],255);assert.equal(hard[50*100+85],0);
  assert.equal(soft[0],0);assert.ok(soft[50*100+16]>0&&soft[50*100+16]<100);
  assert.equal(soft[50*100+50],255);
});

test('Invertir máscaras conserva las formas y el suavizado',()=>{
  for(const maskType of ['rectangle','ellipse']) {
    const s={maskType,maskX:50,maskY:50,maskWidth:40,maskHeight:60,maskFeather:25};
    const normal=maskFilter(s),inverse=maskFilter({...s,maskInverted:true});
    assert.ok(inverse.includes("alpha(X,Y)*(1-("));assert.ok(!normal.includes("alpha(X,Y)*(1-("));
    const style=maskStyle({...s,maskInverted:true});
    assert.ok(style.image.startsWith('linear-gradient(black, black),'));
    assert.equal(style.composite,maskType==='rectangle'?'subtract, intersect, add':'subtract, add');
  }
  assert.equal(maskStyle({maskType:'none',maskInverted:true}).image,'none');
});
