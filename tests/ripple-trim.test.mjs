import test from 'node:test';
import assert from 'node:assert/strict';
import {rippleTrimBounds,planRippleTrim,rippleTime} from '../public/ripple-trim.js';
import {duration} from '../public/editing.js';
function project(){
  const clip=(id,trackId,startMs,linkId)=>({id,trackId,startMs,mediaId:'m',inMs:1000,outMs:3000,speedPct:100,...(linkId?{linkId}:{})});
  return {tracks:[{id:'v'},{id:'a'},{id:'b'}],media:[{id:'m',durationMs:5000}],
    clips:[clip('v1','v',0,'first'),clip('a1','a',0,'first'),clip('v2','v',2000,'second'),
      clip('a2','a',2000,'second'),clip('b2','b',2000)]};
}
test('Recorte con desplazamiento conserva vínculos y huecos',()=>{
  const p=project();
  assert.deepEqual([rippleTrimBounds(p,'v1','tail').min,rippleTrimBounds(p,'v1','tail').max],[-1999,2000]);
  const plan=planRippleTrim(p,'v1','tail',-300);
  assert.equal(plan.delta,-300);assert.equal(plan.edits[0].outMs,2700);
  assert.equal(plan.moved.get('v2'),-300);assert.equal(plan.moved.get('a2'),-300);assert.equal(plan.moved.has('b2'),false);
  const head=planRippleTrim(p,'v1','head',300,'all');
  assert.equal(head.delta,-300);assert.equal(head.edits[0].inMs,1300);assert.equal(head.edits[0].startMs,0);
  assert.equal(head.moved.get('b2'),-300);
  assert.equal(rippleTime(1900,2000,-300),1700);assert.equal(rippleTime(2200,2000,-300),1900);
});
test('Respeta bloqueos, límites y clips que cruzan el corte',()=>{
  const p=project();p.tracks[2].locked=true;
  assert.throws(()=>planRippleTrim(p,'v1','tail',100,'all'),/Desbloquea/);
  assert.doesNotThrow(()=>planRippleTrim(p,'v1','tail',100,'track'));
  p.tracks[2].locked=false;p.clips.at(-1).startMs=1500;
  assert.throws(()=>planRippleTrim(p,'v1','tail',-100,'all'),/cruzan/);
  assert.throws(()=>planRippleTrim(p,'v1','head',-1001),/márgenes/);
  p.clips[1].outMs=2900;assert.throws(()=>rippleTrimBounds(p,'v1','tail'),/alineados/);
});
test('El recorte retimado conserva la duración solicitada',()=>{
  const p=project();for(const c of p.clips.filter(c=>c.linkId==='first'))c.speedCurve=[{at:0,rate:100,easing:'smooth'},{at:1000,rate:150}];
  const boundary=duration(p.clips[0]);for(const c of p.clips.filter(c=>c.startMs===2000))c.startMs=boundary;
  for(const side of ['head','tail']){
    const plan=planRippleTrim(p,'v1',side,100);
    const e=plan.edits[0],c=p.clips[0];assert.equal(duration({...c,...e}),boundary+plan.delta);
  }
});
