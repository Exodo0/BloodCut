import test from 'node:test';
import assert from 'node:assert/strict';
import {usedMediaIds,mediaRemovalSet} from '../public/media-usage.js';

test('Uso de medios conserva originales y fuentes para restaurar efectos',()=>{
  const p={media:[{id:'original'},{id:'reverse',derivedFrom:'original'},{id:'stable',derivedFrom:'original'},
    {id:'unused'},{id:'unused-derived',derivedFrom:'unused'},{id:'unused-child',derivedFrom:'unused-derived'}],
    clips:[{mediaId:'reverse',reverseSource:{mediaId:'original',stabilizedId:'stable'}}]};
  assert.deepEqual([...usedMediaIds(p)].sort(),['original','reverse','stable']);
  assert.throws(()=>mediaRemovalSet(p,['original']));assert.throws(()=>mediaRemovalSet(p,['reverse']));
  assert.deepEqual([...mediaRemovalSet(p,['unused'])].sort(),['unused','unused-child','unused-derived']);
  p.clips=[{mediaId:'unused-child',backgroundSource:{mediaId:'original'}}];
  assert.throws(()=>mediaRemovalSet(p,['unused']));assert.ok(usedMediaIds(p).has('original'));
});
