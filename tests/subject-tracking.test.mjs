import test from 'node:test';
import assert from 'node:assert/strict';
import {trackSubject,validTrackingAnchors,trackingReviewRanges,validTrackingFrames} from '../public/subject-tracking.js';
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
test('Recupera un sujeto tras una oclusión y un salto fuera de la zona local',()=>{
  const w=180,h=90,bw=24,bh=22,top=30;
  const background=Uint8Array.from({length:w*h},(_,i)=>((i*1664525+1013904223)>>>16)&127);
  const texture=Uint8Array.from({length:bw*bh},(_,i)=>((i*1103515245+12345)>>>17)%170+80);
  const left=i=>i<4?12+i*3:115+(i-7)*4;
  const frames=Array.from({length:12},(_,i)=>{
    const f=Uint8Array.from(background);
    if(i<4||i>=7)for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)f[(top+y)*w+left(i)+x]=texture[y*bw+x];
    return f;
  });
  const result=trackSubject(frames,w,h,[{index:0,x:12*1000/w,y:top*1000/h,width:bw*1000/w,height:bh*1000/h}]);
  for(const i of [4,5,6])assert.equal(result[i].status,'occluded',JSON.stringify(result[i]));
  assert.equal(result[7].status,'reacquired');assert.equal(result[8].status,'reacquired');
  for(let i=7;i<frames.length;i++)assert.ok(Math.abs(result[i].x*w/1000-left(i))<4,'Fotograma '+i+': '+JSON.stringify(result[i]));
});
test('Las coincidencias ambiguas no se aceptan como recuperación',()=>{
  const w=150,h=80,bw=20,bh=20,top=25;
  const texture=Uint8Array.from({length:bw*bh},(_,i)=>80+((i*773+29)^(i*i*37))%170);
  const frames=Array.from({length:5},(_,i)=>{
    const f=new Uint8Array(w*h).fill(30);
    const positions=i===0?[10]:i===1?[]:[45,105];
    for(const left of positions)for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)f[(top+y)*w+left+x]=texture[y*bw+x];
    return f;
  });
  const result=trackSubject(frames,w,h,[{index:0,x:10*1000/w,y:top*1000/h,width:bw*1000/w,height:bh*1000/h}]);
  assert.ok(result.slice(1).every(r=>r.status==='occluded'));
});
test('La apariencia adaptativa sigue cambios graduales de textura',()=>{
  const w=160,h=80,bw=24,bh=24,top=25;
  const a=Uint8Array.from({length:bw*bh},(_,i)=>70+(((i*773+29)^(i*i*37))%170));
  const b=Uint8Array.from({length:bw*bh},(_,i)=>70+(((i*919+61)^(i*i*71))%170));
  const frames=Array.from({length:14},(_,i)=>{
    const f=new Uint8Array(w*h).fill(30),left=12+i*5,t=i/13*.8;
    for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)f[(top+y)*w+left+x]=Math.round(a[y*bw+x]*(1-t)+b[y*bw+x]*t);
    return f;
  });
  const result=trackSubject(frames,w,h,[{index:0,x:12*1000/w,y:top*1000/h,width:bw*1000/w,height:bh*1000/h}]);
  for(let i=0;i<frames.length;i++)assert.ok(Math.abs(result[i].x*w/1000-(12+i*5))<4,'Fotograma '+i+': '+JSON.stringify(result[i]));
});
test('La revisión agrupa tramos de baja confianza dentro del recorte',()=>{
  const frames=[.9,.2,.1,.8,.4].map((confidence,i)=>({sourceMs:i*100,confidence,x:10,y:10,width:100,height:100}));
  const ranges=trackingReviewRanges(frames,100,450);
  assert.deepEqual(ranges.map(r=>[r.startMs,r.endMs,r.count,r.frame.sourceMs]),[[100,200,2,200],[400,400,1,400]]);
  assert.ok(validTrackingFrames(frames,500));
  assert.equal(validTrackingFrames([{...frames[0],status:'unknown'}],500),false);
});
