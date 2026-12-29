import test from 'node:test';
import assert from 'node:assert/strict';
import {canvases,validCanvasSize,validCanvasProject,resolveCanvas,exportDimensions} from '../public/canvas-formats.js';

test('Formatos de lienzo conservan proporción y dimensiones pares al exportar',()=>{
  for(const [canvas,c] of Object.entries(canvases)) {
    assert.ok(validCanvasProject({canvas}));
    assert.deepEqual(exportDimensions({canvas},'canvas'),{width:c.width,height:c.height});
    const size=exportDimensions({canvas},720);
    assert.equal(Math.min(size.width,size.height),720);
    assert.ok(Math.abs(size.width/size.height-c.width/c.height)<.003);
    assert.equal(size.width%2,0);assert.equal(size.height%2,0);
  }
  const project={canvas:'custom',canvasSize:{width:1000,height:1600}};
  assert.ok(validCanvasProject(project));assert.equal(resolveCanvas(project).width,1000);
  assert.deepEqual(exportDimensions(project,1080),{width:1080,height:1728});
  assert.deepEqual(exportDimensions(project,'canvas'),project.canvasSize);
  for(const size of [{width:101,height:200},{width:161,height:200},{width:160,height:7680},{width:8000,height:200}])
    assert.equal(validCanvasSize(size),false);
  assert.equal(validCanvasProject({canvas:'custom'}),false);
});
