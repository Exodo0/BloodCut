import test from 'node:test';
import assert from 'node:assert/strict';
import {moveTrackSlot,validateTrackOrder} from '../public/track-order.js';

test('Orden de pistas conserva tipos y protege bloqueos y seguimiento',()=>{
  const p={tracks:[{id:'v1',kind:'video'},{id:'a1',kind:'audio'},{id:'v2',kind:'video'},{id:'v3',kind:'video'}],clips:[]};
  const next=moveTrackSlot(p.tracks,'v3','v1');assert.deepEqual(next.map(t=>t.id),['v3','a1','v1','v2']);
  assert.deepEqual(validateTrackOrder(p,next.map(t=>t.id)),next);
  assert.throws(()=>moveTrackSlot(p.tracks,'v1','a1'));
  assert.throws(()=>validateTrackOrder(p,['a1','v1','v2','v3'].map(x=>x)));
  assert.throws(()=>validateTrackOrder(p,['v1','a1','v1','v3']));
  p.tracks[2].locked=true;assert.throws(()=>validateTrackOrder(p,next.map(t=>t.id)));p.tracks[2].locked=false;
  p.clips=[{id:'source',trackId:'v1'},{id:'overlay',trackId:'v2',subjectLink:{sourceClipId:'source'}}];
  assert.throws(()=>validateTrackOrder(p,['v2','a1','v1','v3']));
  assert.doesNotThrow(()=>validateTrackOrder(p,['v1','a1','v3','v2']));
});
