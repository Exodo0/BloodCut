import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCanvasGuides,validCanvasGuides,canvasGuideLines,snapVisualMove} from '../public/canvas-guides.js';

test('Guías de lienzo validan cuadrículas y áreas seguras',()=>{
  const g={...defaultCanvasGuides(),visible:true,safe:'both',snap:true};
  assert.ok(validCanvasGuides(g));assert.equal(validCanvasGuides({...g,layout:'unknown'}),false);
  assert.equal(canvasGuideLines(g).x.length,6);
  assert.ok(canvasGuideLines(g).y.some(l=>l.kind==='safe'&&l.at===.05));
  assert.equal(canvasGuideLines({...g,layout:'grid',safe:'none'}).x.length,3);
});
test('Ajuste visual alinea centros y bordes rotados dentro del umbral',()=>{
  const g={...defaultCanvasGuides(),snap:true},frame={width:900,height:600};
  const bounds={cx:450,cy:300,width:100,height:80,angle:0};
  const m=snapVisualMove(bounds,{x:-147,y:0},frame,g);
  assert.equal(m.x,-150);assert.ok(m.lines.some(l=>l.axis==='x'&&l.at===1/3));
  assert.equal(snapVisualMove(bounds,{x:-140,y:0},frame,g).x,-140);
  assert.deepEqual(snapVisualMove(bounds,{x:-147,y:0},frame,{...g,snap:false}),{x:-147,y:0,lines:[]});
  const rotated={cx:400,cy:290,width:100,height:100,angle:45};
  const edge=450-rotated.cx-50*Math.SQRT2;
  const r=snapVisualMove(rotated,{x:edge+2,y:0},frame,g);
  assert.ok(Math.abs(r.x-edge)<1e-6);
});
