import test from 'node:test';
import assert from 'node:assert/strict';
import {planCompound,unpackCompound,validCompoundLibrary,editCompoundDefinition} from '../public/compound-clips.js';
import {usedMediaIds,mediaRemovalSet} from '../public/media-usage.js';

function fixture() {
  return {tracks:[{id:'v1',kind:'video'},{id:'v2',kind:'video'},{id:'a',kind:'audio'}],
    media:[{id:'m',hasVideo:true,hasAudio:true,durationMs:5000}],
    clips:[{id:'v',mediaId:'m',trackId:'v2',startMs:1000,inMs:0,outMs:1000,linkId:'pair'},
      {id:'a',mediaId:'m',trackId:'a',startMs:1000,inMs:0,outMs:1000,linkId:'pair'}]};
}
test('Compuestos preservan vínculos, referencias y posición al desagrupar',()=>{
  const p=fixture(),plan=planCompound(p,['v']);
  assert.deepEqual(plan.ids,['v','a']);assert.equal(plan.startMs,1000);assert.equal(plan.clips[0].startMs,0);
  const m={id:'compound',hasVideo:true,hasAudio:true,durationMs:1000,compound:{version:1,durationMs:1000,
    trackId:plan.trackId,clips:plan.clips,tracks:plan.tracks}};
  const wrapper={id:'wrapper',mediaId:m.id,trackId:'v2',startMs:2000,inMs:0,outMs:1000};
  p.media.push(m);p.clips=[wrapper];
  assert.ok(validCompoundLibrary(p));assert.ok(usedMediaIds(p).has('m'));
  assert.throws(()=>mediaRemovalSet(p,['m']));
  let n=0;const restored=unpackCompound(p,wrapper,()=>String(++n));
  assert.equal(restored[0].startMs,2000);assert.equal(restored[0].linkId,restored[1].linkId);
  assert.throws(()=>unpackCompound(p,{...wrapper,opacityPct:50},()=>String(++n)));
  assert.throws(()=>editCompoundDefinition(p,m.id,[{id:'v',settings:{startMs:100}}]));
  const edited=editCompoundDefinition(p,m.id,[{id:'v',settings:{opacityPct:50}}]);
  assert.equal(edited.clips[0].opacityPct,50);
  assert.throws(()=>editCompoundDefinition(p,m.id,[{id:'v',settings:{opacityPct:null}}]));
  m.compound.clips[0].mediaId=m.id;
  assert.equal(validCompoundLibrary(p),false);
});
test('Compuestos protegen capas intermedias y pistas bloqueadas',()=>{
  const p=fixture();p.clips.push({id:'other',mediaId:'m',trackId:'v1',startMs:1000,inMs:0,outMs:1000});
  p.tracks.push({id:'v3',kind:'video'});
  p.clips.push({id:'top',mediaId:'m',trackId:'v3',startMs:1000,inMs:0,outMs:1000});
  assert.throws(()=>planCompound(p,['other','top']),/capas/);
  p.tracks[1].locked=true;
  assert.throws(()=>planCompound(p,['v']),/Desbloquea/);
});

test('La edición interna valida color, orientación y audio y conserva el giro animado',()=>{
  const p=fixture(),plan=planCompound(p,['v']);
  p.media.push({id:'compound',hasVideo:true,hasAudio:true,durationMs:1000,compound:{version:1,durationMs:1000,
    trackId:plan.trackId,tracks:plan.tracks,clips:plan.clips}});
  p.media.at(-1).compound.clips[0].keyframes=[{timeMs:0,scale:1,x:0,y:0,rotation:0},{timeMs:900,scale:1,x:0,y:0,rotation:90}];
  const edit=changes=>editCompoundDefinition(p,'compound',changes);
  const c=edit([{id:'v',settings:{brightness:-20,saturation:50,rotation:30,flipX:true,fit:'cover',scale:1.5,x:.2,y:-.1}},
    {id:'a',settings:{gainDb:-3.5,muted:true}}]);
  assert.equal(c.clips[0].keyframes[1].rotation,120);assert.equal(c.clips[0].brightness,-20);
  assert.equal(c.clips[0].keyframes[1].scale,1.5);assert.equal(c.clips[0].keyframes[1].x,.2);
  assert.equal(c.clips[1].gainDb,-3.5);assert.equal(c.clips[1].muted,true);
  for(const settings of [{brightness:101},{flipX:1},{fit:'stretch'},{gainDb:-25},{scale:5},{x:3},{unknown:1}])
    assert.throws(()=>edit([{id:'v',settings}]));
  assert.throws(()=>edit([{id:'a',settings:{brightness:10}}]));
  p.media.at(-1).compound.clips[0].colorKeys=[{timeMs:0,brightness:0,contrast:100,saturation:100}];
  assert.throws(()=>edit([{id:'v',settings:{brightness:10}}]),/animado/);
  assert.throws(()=>edit([{id:'v',settings:{outMs:900}}]),/animadas/);
});
