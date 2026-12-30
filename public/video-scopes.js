export const scopeKinds=['histogram','waveform','parade','vectorscope'];
export const scopeWidth=64,scopeHeight=48;
const bin=(n,max)=>Math.max(0,Math.min(max-1,Math.floor(n*max)));
export function analyzeScopes(rgb,width,height,kinds=scopeKinds) {
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||rgb.length!==width*height*3||
    !Array.isArray(kinds)||!kinds.length||kinds.some(k=>!scopeKinds.includes(k)))throw Error('Muestra de imagen inválida');
  const size=scopeWidth*scopeHeight,grid=()=>Array(size).fill(0),hist=()=>Array(scopeWidth).fill(0);
  const bins={};
  for(const k of new Set(kinds))bins[k]=k==='histogram'?{r:hist(),g:hist(),b:hist(),luma:hist()}:
    k==='parade'?{r:grid(),g:grid(),b:grid()}:grid();
  let sum=0,black=0,white=0,min=1,max=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const i=(y*width+x)*3,r=rgb[i]/255,g=rgb[i+1]/255,b=rgb[i+2]/255,l=.2126*r+.7152*g+.0722*b;
    sum+=l;min=Math.min(min,l);max=Math.max(max,l);if(l<=1/255)black++;if(l>=254/255)white++;
    const col=bin(x/width,scopeWidth),at=v=>(scopeHeight-1-bin(v,scopeHeight))*scopeWidth+col;
    if(bins.histogram)for(const [k,v] of Object.entries({r,g,b,luma:l}))bins.histogram[k][bin(v,scopeWidth)]++;
    if(bins.waveform)bins.waveform[at(l)]++;
    if(bins.parade)for(const [k,v] of Object.entries({r,g,b}))bins.parade[k][at(v)]++;
    if(bins.vectorscope) {
      const cb=(b-l)/1.8556,cr=(r-l)/1.5748;
      bins.vectorscope[(scopeHeight-1-bin(cr+.5,scopeHeight))*scopeWidth+bin(cb+.5,scopeWidth)]++;
    }
  }
  const count=width*height;
  return {width:scopeWidth,height:scopeHeight,samples:count,levels:{min,max,mean:sum/count,black:black/count,white:white/count},bins};
}
