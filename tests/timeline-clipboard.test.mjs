import test from 'node:test';
import assert from 'node:assert/strict';
import {planClipPaste} from '../public/timeline-clipboard.js';

test('Pegar conserva distancias, vínculos y referencias internas',()=>{
  const project={tracks:[{id:'v1',kind:'video'},{id:'a1',kind:'audio'},{id:'v2',kind:'video'}],clips:[]};
  const snapshot={anchorId:'v',clips:[{id:'v',trackId:'v1',startMs:100,linkId:'link'},
    {id:'a',trackId:'a1',startMs:100,linkId:'link'},{id:'g',trackId:'v2',startMs:300,subjectLink:{sourceClipId:'v'}}]};
  let n=0;const copies=planClipPaste(project,snapshot,{startMs:1000,newIds:['V','A','G']},()=>String(++n));
  assert.deepEqual(copies.map(c=>c.startMs),[1000,1000,1200]);
  assert.equal(copies[0].linkId,copies[1].linkId);assert.notEqual(copies[0].linkId,'link');
  assert.equal(copies[2].subjectLink.sourceClipId,'V');assert.equal(snapshot.clips[0].startMs,100);
  const single={anchorId:'v',clips:snapshot.clips.slice(0,2)};
  const moved=planClipPaste(project,single,{startMs:0,trackId:'v2'},()=>String(++n));
  assert.deepEqual(moved.map(c=>c.trackId),['v2','a1']);
  assert.throws(()=>planClipPaste(project,snapshot,{startMs:0,trackId:'a1'},()=>String(++n)));
  assert.throws(()=>planClipPaste(project,snapshot,{startMs:0,newIds:['X','X','Y']},()=>String(++n)));
  project.tracks[0].locked=true;
  assert.throws(()=>planClipPaste(project,single,{startMs:0},()=>String(++n)));
});
