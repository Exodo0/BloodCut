import {defaultCurves,validColorCurves} from './color-curves.js';

export function validColorMatch(match) {
  return match==null||(typeof match==='object'&&!Array.isArray(match)&&
    Object.keys(match).every(k=>['curves','strength'].includes(k))&&match.curves!=null&&
    validColorCurves(match.curves)&&Number.isInteger(match.strength)&&match.strength>=0&&match.strength<=100);
}
const cache=new WeakMap();
export function colorMatchCurves(match) {
  if(!validColorMatch(match))throw Error('Coincidencia de color inválida');
  if(!match||!match.strength)return null;
  const signature=JSON.stringify(match),old=cache.get(match);
  if(old?.signature===signature)return old.curves;
  const curves=structuredClone(match.curves),amount=match.strength/100;
  for(const channel of ['master','r','g','b'])
    curves[channel]=curves[channel].map(p=>({x:p.x,y:Math.round(p.x+(p.y-p.x)*amount)}));
  cache.set(match,{signature,curves});return curves;
}
function quantiles(rgb) {
  if(!(rgb instanceof Uint8Array)||rgb.length<3||rgb.length%3)throw Error('Muestra RGB inválida');
  const hist=Array.from({length:3},()=>new Uint32Array(256)),count=rgb.length/3;
  for(let i=0;i<rgb.length;i++)hist[i%3][rgb[i]]++;
  return hist.map(h=>[.1,.25,.5,.75,.9].map(q=>{
    const limit=Math.max(1,Math.ceil(count*q));let n=0;
    for(let x=0;x<256;x++){n+=h[x];if(n>=limit)return x;}
    return 255;
  }));
}
export function matchColorSamples(source,reference) {
  const a=quantiles(source),b=quantiles(reference),curves=defaultCurves();
  for(const [i,ch] of ['r','g','b'].entries()) {
    const pairs=new Map();
    for(let j=0;j<a[i].length;j++) {
      const x=a[i][j],y=b[i][j];
      if(x>0&&x<255){if(!pairs.has(x))pairs.set(x,[]);pairs.get(x).push(y);}
    }
    const points=[...pairs].sort((x,y)=>x[0]-y[0]).map(([x,ys])=>{
      const y=Math.round(ys.reduce((s,v)=>s+v,0)/ys.length);
      return {x,y:Math.max(0,Math.min(255,Math.max(x-64,Math.min(x+64,y))))};
    });
    let last=0;
    for(const p of points){p.y=Math.max(last,p.y);last=p.y;}
    curves[ch]=[{x:0,y:0},...points,{x:255,y:255}];
  }
  return curves;
}
