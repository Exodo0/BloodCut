import test from 'node:test';
import assert from 'node:assert/strict';
import {planBeatMontage} from '../public/beat-montage.js';

const project={clips:[{id:'audio',mediaId:'music',startMs:1000,inMs:0,outMs:4000,speedPct:200}],
  media:[{id:'music',hasAudio:true},{id:'a',hasVideo:true,durationMs:400},{id:'b',hasVideo:true,hasImage:true,durationMs:3600000}]};
const config={audioClipId:'audio',mediaIds:['a','b'],every:1,minShotMs:250,beatTimes:[1000,1250,1500,1750,2000,2250]};
test('El plan cubre el audio y respeta pulsos, orden y duración de origen',()=>{
  const p=planBeatMontage(project,config);
  assert.deepEqual(p.cuts,[1000,1250,1500,1750,2000,2250,3000]);
  assert.equal(p.shots[0].mediaId,'a');assert.equal(p.shots[1].mediaId,'b');
  assert.equal(p.shots.at(-1).startMs+p.shots.at(-1).outMs-p.shots.at(-1).inMs,3000);
  for(const s of p.shots)assert.ok(s.inMs>=0&&s.outMs<=project.media.find(m=>m.id===s.mediaId).durationMs);
  const split=planBeatMontage(project,{...config,mediaIds:['a'],every:4});
  assert.ok(split.shots.some(s=>!s.beatCut));
  assert.deepEqual(planBeatMontage(project,config),p);
});
test('El plan rechaza entradas inválidas y medios desconectados',()=>{
  for(const change of [{mediaIds:[]},{mediaIds:['a','a']},{mediaIds:['missing']},{every:3},{minShotMs:1},
    {beatTimes:[999,1250]},{beatTimes:[1500,1250]},{beatTimes:[3000]},{audioClipId:'missing'}])
    assert.throws(()=>planBeatMontage(project,{...config,...change}));
  assert.throws(()=>planBeatMontage({...project,media:project.media.map(m=>m.id==='a'?{...m,offline:true}:m)},config));
});
