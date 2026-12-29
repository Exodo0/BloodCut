import test from 'node:test';
import assert from 'node:assert/strict';
import {validMediaBins,validMediaTags,validMediaInfo,validMediaLibrary,indexBins} from '../public/media-library-data.js';

test('Carpetas de medios validan jerarquía, nombres y etiquetas',()=>{
  const bins=[{id:'a',name:'Rodaje',parentId:null},{id:'b',name:'Cámara',parentId:'a'}];
  assert.ok(validMediaBins(bins));assert.equal(validMediaBins([{...bins[0],parentId:'b'},bins[1]]),false);
  assert.equal(validMediaBins([...bins,{id:'c',name:'rodaje',parentId:null}]),false);
  assert.equal(validMediaBins([{id:'root',name:'Reservada'}]),false);
  assert.ok(validMediaTags(['Exterior','Toma 1']));assert.equal(validMediaTags(['Voz','voz']),false);
  assert.equal(validMediaInfo({binId:'missing'},bins),false);assert.ok(validMediaInfo({binId:null,favorite:true},bins));
  assert.equal(validMediaLibrary({mediaBins:bins,media:[{binId:'missing'}]}),false);
  const index=indexBins(bins);assert.equal(index.path('b'),'Rodaje / Cámara');
  assert.ok(index.contains('b','a'));assert.equal(index.contains('b','root'),false);assert.ok(index.contains(null,'all'));
});
