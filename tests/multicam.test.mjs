import test from 'node:test';
import assert from 'node:assert/strict';
import {planMulticam} from '../public/multicam.js';

function fixture() {
  return {tracks:[{id:'v1',kind:'video'},{id:'v2',kind:'video'}],
    media:[{id:'m',hasVideo:true,hasAudio:true,durationMs:6000}],
    clips:[{id:'a',mediaId:'m',trackId:'v1',startMs:0,inMs:1000,outMs:4000},
      {id:'b',mediaId:'m',trackId:'v2',startMs:500,inMs:0,outMs:4000}]};
}
test('Multicámara conserva los extremos y calcula los tiempos de origen',()=>{
  const p=fixture(),cuts=[{timeMs:500,clipId:'a'},{timeMs:1500,clipId:'b'}];
  const plan=planMulticam(p,['a','b'],cuts,'b');
  assert.deepEqual(plan,{start:500,end:3000,target:'v1',outside:[
    {clipId:'a',startMs:0,inMs:1000,outMs:1500},
    {clipId:'b',startMs:3000,inMs:2500,outMs:4000}],video:[
    {clipId:'a',startMs:500,inMs:1500,outMs:2500},
    {clipId:'b',startMs:1500,inMs:1000,outMs:2500}],audio:{clipId:'b',startMs:500,inMs:0,outMs:2500}});
  p.clips[1].speedPct=200;
  assert.equal(planMulticam(p,['a','b']).end,2500);
  assert.equal(planMulticam(p,['a','b'],[{timeMs:500,clipId:'b'}]).video[0].outMs,4000);
});
test('Multicámara rechaza conflictos, vínculos, fundidos y cortes inválidos',()=>{
  const p=fixture();
  for(const cuts of [[],[{timeMs:501,clipId:'a'}],[{timeMs:500,clipId:'z'}],
    [{timeMs:500,clipId:'a'},{timeMs:500,clipId:'b'}],[{timeMs:500,clipId:'a'},{timeMs:700,clipId:'a'}]])
    assert.throws(()=>planMulticam(p,['a','b'],cuts));
  assert.throws(()=>planMulticam(p,['a','a']));assert.throws(()=>planMulticam(p,['a','b'],null,'z'));
  for(const edit of [q=>q.clips[0].linkId='l',q=>q.clips[1].fadeInMs=20,q=>q.tracks[1].locked=true,
    q=>q.clips.push({...q.clips[0],id:'other'}),q=>q.clips[1].startMs=4000,
    q=>q.clips.push({...q.clips[0],id:'overlay',subjectLink:{sourceClipId:'a'}})]) {
    const q=fixture();edit(q);assert.throws(()=>planMulticam(q,['a','b']));
  }
});
