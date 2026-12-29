import test from 'node:test';
import assert from 'node:assert/strict';
import {splitLayouts,layoutSettings} from '../public/split-layouts.js';
test('Los diseños cubren el lienzo y conservan el centro de cada celda',()=>{
  for(const [name,{cells}] of Object.entries(splitLayouts)) {
    let area=0;
    for(let i=0;i<cells.length;i++) {
      const [x,y,w,h]=cells[i],s=layoutSettings(name,i);
      area+=w*h;
      assert.equal((s.keyframes[0].x+.5)*100,x+w/2);
      assert.equal((s.keyframes[0].y+.5)*100,y+h/2);
      assert.equal(s.maskWidth,w);assert.equal(s.maskHeight,h);
      for(const [a,b,c,d] of cells.slice(i+1))assert.ok(x+w<=a||a+c<=x||y+h<=b||b+d<=y);
      const spaced=layoutSettings(name,i,5);assert.equal(spaced.maskWidth,w-5);assert.equal(spaced.maskHeight,h-5);
    }
    assert.equal(area,10000);
  }
});
