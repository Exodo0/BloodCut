import test from 'node:test';
import assert from 'node:assert/strict';
import {trackSubject,validTrackingAnchors} from '../public/subject-tracking.js';
test('Seguimiento bidireccional con referencias corrige un sujeto móvil',()=>{
  const w=200,h=100,frames=Array.from({length:15},(_,i)=>{
    const f=Uint8Array.from({length:w*h},(_,k)=>(k*37+(k%w)*13)%70+20),left=10+i*9,top=30;
    for(let y=0;y<28;y++)for(let x=0;x<32;x++)f[(top+y)*w+left+x]=80+((x*71+y*43+x*y*11)%170);
    return f;
  });
  const anchor=i=>({index:i,x:(10+i*9)*1000/w,y:300,width:160,height:280});
  const anchors=[anchor(4),anchor(10)];
  assert.equal(validTrackingAnchors(anchors.map((a,i)=>({...a,sourceMs:i*1000})),0,2000),true);
  assert.equal(validTrackingAnchors([{sourceMs:0,x:900,y:0,width:200,height:100}],0,1000),false);
  const result=trackSubject(frames,w,h,anchors);
  for(let i=0;i<frames.length;i++) {
    const x=result[i].x*w/1000;
    assert.ok(Math.abs(x-(10+i*9))<5,`Fotograma ${i}: ${x}`);
    assert.ok(result[i].confidence>.7,`Confianza ${i}: ${result[i].confidence}`);
  }
});
test('Una referencia sin textura informa baja confianza',()=>{
  const frames=Array.from({length:3},()=>new Uint8Array(100*100).fill(80));
  const result=trackSubject(frames,100,100,[{index:0,x:300,y:300,width:300,height:300}]);
  assert.equal(result[1].confidence,0);assert.equal(result[2].x,result[0].x);
});
