import test from 'node:test';
import assert from 'node:assert/strict';
import {slideBounds,slideCandidates,planSlide} from '../public/slide-edit.js';
import {duration} from '../public/editing.js';

function fixture(){
  const clips=[];
  for(const [id,startMs] of [['l',0],['m',2000],['r',4000]])for(const trackId of ['v','a'])
    clips.push({id:id+trackId,linkId:id,trackId,mediaId:'source',startMs,inMs:id==='m'?0:1000,outMs:id==='m'?2000:3000});
  return {clips,tracks:[{id:'v'},{id:'a'}],media:[{id:'source',durationMs:4000}]};
}
test('Deslizar conserva el contenido central y los cortes vinculados',()=>{
  const p=fixture(),bounds=slideBounds(p,'lv','mv','rv');
  assert.equal(bounds.min,-1000);assert.equal(bounds.max,1000);
  assert.equal(slideCandidates(p,'mv').length,1);
  for(const offset of [-700,500]){
    const plan=planSlide(p,'lv','mv','rv',offset);
    for(const edit of plan.edits){
      const old=p.clips.find(c=>c.id===edit.clipId);
      if(old.linkId==='l'){assert.equal(edit.outMs,3000+offset);assert.equal(edit.startMs+duration({...old,...edit}),2000+offset);}
      else{assert.equal(edit.inMs,1000+offset);assert.equal(edit.startMs,4000+offset);assert.equal(edit.startMs+duration({...old,...edit}),6000);}
    }
    assert.deepEqual([...plan.moves],[['mv',offset],['ma',offset]]);
    assert.equal(p.clips.find(c=>c.id==='mv').inMs,0);
  }
});
test('Deslizar rechaza bloqueos, cortes separados y solapamientos nuevos',()=>{
  const p=fixture();
  assert.throws(()=>planSlide(p,'lv','mv','rv',1001));
  assert.throws(()=>planSlide(p,'lv','mv','rv',.5));
  p.tracks[1].locked=true;assert.throws(()=>planSlide(p,'lv','mv','rv',100));
  p.tracks[1].locked=false;p.clips.find(c=>c.id==='rv').startMs++;
  assert.throws(()=>planSlide(p,'lv','mv','rv',100));
  const q=fixture();q.clips.push({id:'other',trackId:'v',mediaId:'source',startMs:2100,inMs:0,outMs:300});
  assert.throws(()=>planSlide(q,'lv','mv','rv',500),/solapamiento/);
});
test('Deslizar conserva el reloj de vecinos con velocidad fija',()=>{
  const p=fixture();for(const c of p.clips)c.speedPct=200;
  for(const c of p.clips)c.startMs/=2;
  const plan=planSlide(p,'lv','mv','rv',250);
  assert.equal(plan.edits.find(e=>e.clipId==='lv').outMs,3500);
  assert.equal(plan.edits.find(e=>e.clipId==='rv').inMs,1500);
});
