import test from 'node:test';
import assert from 'node:assert/strict';
import {rollBounds,planRoll,rollCandidates} from '../public/roll-edit.js';
import {duration} from '../public/editing.js';

function project(){
  const clip=(id,trackId,startMs,linkId)=>({id,trackId,mediaId:'m',startMs,inMs:1000,outMs:3000,speedPct:100,...(linkId?{linkId}:{})});
  return {media:[{id:'m',durationMs:5000}],tracks:[{id:'v'},{id:'a'}],
    clips:[clip('l','v',0,'L'),clip('la','a',0,'L'),clip('r','v',2000,'R'),clip('ra','a',2000,'R')]};
}
test('Edición de corte conserva duración y vínculos en ambas direcciones',()=>{
  const p=project(),bounds=rollBounds(p,'l','r');
  assert.deepEqual([bounds.min,bounds.max],[-1000,1999]);
  assert.equal(rollCandidates(p,'l').length,1);
  for(const offset of [-700,500]){
    const {edits}=planRoll(p,'l','r',offset);
    assert.equal(edits.length,4);
    for(const e of edits){
      const c=p.clips.find(x=>x.id===e.clipId),left=c.id.startsWith('l');
      assert.equal(e.startMs+duration({...c,...e}),left?2000+offset:4000);
    }
  }
  assert.throws(()=>planRoll(p,'l','r',2001));
  p.tracks[1].locked=true;assert.throws(()=>planRoll(p,'l','r',100));
});
test('El corte respeta rampas y evita solapamientos nuevos',()=>{
  const p=project();
  for(const c of p.clips.filter(c=>c.linkId==='L'))c.speedCurve=[{at:0,rate:100,easing:'smooth'},{at:1000,rate:100}];
  const plan=planRoll(p,'l','r',350);assert.equal(plan.edits[0].outMs,3350);
  p.clips.push({id:'other',trackId:'a',mediaId:'m',startMs:2100,inMs:0,outMs:100,speedPct:100});
  assert.throws(()=>planRoll(p,'l','r',350),/solapa/);
  p.clips[2].startMs++;assert.throws(()=>rollBounds(p,'l','r'),/contiguos/);
});
test('Una rampa variable conserva el extremo al desplazar el corte',()=>{
  const p=project();
  for(const c of p.clips.filter(c=>c.linkId==='L'))c.speedCurve=[{at:0,rate:100,easing:'smooth'},{at:1000,rate:160}];
  const at=duration(p.clips[0]);for(const c of p.clips.filter(c=>c.linkId==='R'))c.startMs=at;
  const plan=planRoll(p,'l','r',200),edit=plan.edits.find(e=>e.clipId==='l');
  const c=p.clips[0];assert.ok(edit.outMs>c.outMs);
  assert.equal(plan.edits.find(e=>e.clipId==='r').startMs,at+200);
});
