import test from 'node:test';
import assert from 'node:assert/strict';
import {smoothMediaForClip} from '../public/smooth-motion.js';
import {usedMediaIds} from '../public/media-usage.js';

test('La interpolación se usa solo para el origen, rango y velocidad procesados',()=>{
  const spec={offsetMs:500,endMs:1500,speedPct:50,fps:30};
  const media=[{id:'original'},{id:'stable',derivedFrom:'original'},
    {id:'smooth',derivedFrom:'stable',smoothMotion:spec}];
  const lookup=id=>media.find(m=>m.id===id);
  const clip={mediaId:'original',stabilizedId:'stable',inMs:500,outMs:1500,speedPct:50,
    smoothMotion:{...spec,mediaId:'smooth',sourceId:'stable'}};
  assert.equal(smoothMediaForClip(clip,lookup),media[2]);
  assert.equal(smoothMediaForClip({...clip,inMs:600,outMs:1200},lookup),media[2]);
  for(const change of [{inMs:499},{outMs:1501},{speedPct:60},{speedCurve:[]},{stabilizedId:null}])
    assert.equal(smoothMediaForClip({...clip,...change},lookup),null);
  media[2].offline=true;assert.equal(smoothMediaForClip(clip,lookup),null);
  assert.deepEqual([...usedMediaIds({media,clips:[clip]})].sort(),['original','smooth','stable']);
});
