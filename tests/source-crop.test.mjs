import test from 'node:test';
import assert from 'node:assert/strict';
import {fullSourceCrop,validSourceCrop,sourceCropPixels,cropAspect,dragSourceCrop,compactSourceCrop,sourceCropFilter} from '../public/source-crop.js';
import {clipDefaults,validSettings,duration} from '../public/editing.js';
import {copyAttributes,pasteAttributes} from '../public/clip-attributes.js';
import {drawProcessed} from '../public/chroma.js';

test('Recorte normalizado valida límites, píxeles y proporciones',()=>{
  const full=fullSourceCrop();
  assert.equal(validSourceCrop(full),true);assert.equal(compactSourceCrop(full),null);
  assert.equal(validSourceCrop({x:900,y:0,width:200,height:1000}),false);
  assert.equal(validSourceCrop({...full,extra:1}),false);
  assert.deepEqual(sourceCropPixels({x:500,y:0,width:500,height:1000},1920,1080),{x:960,y:0,width:960,height:1080});
  const square=cropAspect(full,1,1920,1080);
  assert.equal(validSourceCrop(square),true);assert.ok(Math.abs(square.width*1920-square.height*1080)<1920);
  for(const handle of ['tl','tr','bl','br','move'])for(const d of [-2000,0,2000]){
    assert.equal(validSourceCrop(dragSourceCrop(square,handle,d,-d,1,1920,1080)),true);
  }
  assert.equal(sourceCropFilter(null),'');assert.match(sourceCropFilter(square),/^crop=/);
});

test('El visor muestrea solo el rectángulo de origen antes de ajustar al lienzo',()=>{
  const calls=[],ctx={clearRect(){},drawImage(...args){calls.push(args);}};
  const canvas={parentElement:{clientWidth:320,clientHeight:180},getContext:()=>ctx};
  const source={videoWidth:320,videoHeight:180};
  drawProcessed(canvas,source,null,20,10,'cover',{x:50,y:50},null,null,{sourceCrop:{x:500,y:0,width:500,height:1000}});
  assert.deepEqual(calls[0].slice(0,5),[source,160,0,160,180]);
  assert.equal(calls[0][7],320);assert.equal(calls[0][8],360);
});

test('El recorte se valida y se copia con la transformación',()=>{
  const clip={inMs:0,outMs:1000,sourceCrop:{x:250,y:0,width:500,height:1000}};
  assert.equal(validSettings(clipDefaults(clip),duration(clip)),true);
  assert.equal(validSettings({...clipDefaults(clip),sourceCrop:{x:1000,y:0,width:20,height:1000}},1000),false);
  const copied=copyAttributes(clip,['video']);
  const pasted=pasteAttributes({...clip,sourceCrop:null},['video'],copied,['transform']);
  assert.deepEqual(pasted.sourceCrop,clip.sourceCrop);assert.notEqual(pasted.sourceCrop,clip.sourceCrop);
});
