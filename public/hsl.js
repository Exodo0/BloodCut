export const hslBands=[
  {id:'red',label:'Rojo',h:0},{id:'orange',label:'Naranja',h:30},{id:'yellow',label:'Amarillo',h:60},
  {id:'green',label:'Verde',h:120},{id:'cyan',label:'Cian',h:180},{id:'blue',label:'Azul',h:240},
  {id:'purple',label:'Violeta',h:270},{id:'magenta',label:'Magenta',h:300}
];
export const defaultHsl=()=>Object.fromEntries(hslBands.map(b=>[b.id,{hue:0,saturation:0,luminance:0}]));
export function validHsl(s) {
  return s==null||(typeof s==='object'&&Object.keys(s).length===hslBands.length&&hslBands.every(({id})=>{
    const v=s[id];return v&&Object.keys(v).length===3&&Number.isInteger(v.hue)&&Math.abs(v.hue)<=180&&
      Number.isInteger(v.saturation)&&Math.abs(v.saturation)<=100&&Number.isInteger(v.luminance)&&Math.abs(v.luminance)<=100;
  }));
}
export function mergeHsl(previous,patch) {
  if(patch===null)return null;
  if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!hslBands.some(b=>b.id===k)))throw Error('Gama HSL inválida');
  const result=structuredClone(previous||defaultHsl());
  for(const [id,values] of Object.entries(patch)) {
    if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(k=>!['hue','saturation','luminance'].includes(k)))throw Error('Ajuste HSL inválido');
    result[id]={...result[id],...values};
  }
  if(!validHsl(result))throw Error('Ajuste HSL inválido');
  return result;
}
export const hasHsl=s=>!!s&&hslBands.some(({id})=>Object.values(s[id]).some(Boolean));
const clamp=x=>Math.max(0,Math.min(1,x));
export function adjustHsl(r,g,b,settings) {
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
  if(d<1e-8||!settings)return [r,g,b];
  let h=max===r?60*((g-b)/d%6):max===g?60*((b-r)/d+2):60*((r-g)/d+4);
  h=(h+360)%360;
  const s=d/(1-Math.abs(2*l-1));
  let i=hslBands.findIndex(x=>x.h>h);if(i<0)i=0;
  const right=hslBands[i],left=hslBands[(i+hslBands.length-1)%hslBands.length];
  const span=(right.h-left.h+360)%360,offset=(h-left.h+360)%360;
  let t=offset/span;t=t*t*(3-2*t);
  const a=settings[left.id],z=settings[right.id],weight=Math.min(1,s*8);
  const mix=k=>(a[k]*(1-t)+z[k]*t)*weight;
  h=(h+mix('hue')+360)%360;
  const sat=clamp(s*(1+mix('saturation')/100)),lum=mix('luminance')/100;
  const light=clamp(l+(lum>0?1-l:l)*lum),c=(1-Math.abs(2*light-1))*sat;
  const x=c*(1-Math.abs((h/60)%2-1)),m=light-c/2;
  const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return rgb.map(v=>clamp(v+m));
}
export const HSL_LUT_SIZE=33;
const cache=new Map();
export function hslLut(settings) {
  const key=JSON.stringify(settings);
  if(cache.has(key))return cache.get(key);
  const n=HSL_LUT_SIZE,data=new Float32Array(n*n*n*3);let i=0;
  for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++) {
    const rgb=adjustHsl(r/(n-1),g/(n-1),b/(n-1),settings);
    data.set(rgb,i);i+=3;
  }
  if(cache.size>=16)cache.delete(cache.keys().next().value);
  cache.set(key,data);return data;
}
export function hslCube(settings) {
  const data=hslLut(settings),lines=['TITLE "BloodCut HSL"','LUT_3D_SIZE '+HSL_LUT_SIZE,'DOMAIN_MIN 0 0 0','DOMAIN_MAX 1 1 1'];
  for(let i=0;i<data.length;i+=3)lines.push(data[i].toFixed(7)+' '+data[i+1].toFixed(7)+' '+data[i+2].toFixed(7));
  return lines.join('\n')+'\n';
}
// Trilinear interpolation uses the same cube and ordering as FFmpeg lut3d.
export function applyHslPixels(pixels,settings) {
  const data=hslLut(settings),n=HSL_LUT_SIZE,k=(n-1)/255,nn=n*n;
  for(let p=0;p<pixels.length;p+=4) {
    if(!pixels[p+3])continue;
    const r=pixels[p]*k,g=pixels[p+1]*k,b=pixels[p+2]*k;
    const ri=Math.min(n-2,Math.floor(r)),gi=Math.min(n-2,Math.floor(g)),bi=Math.min(n-2,Math.floor(b));
    const x=r-ri,y=g-gi,z=b-bi,base=(ri+gi*n+bi*nn)*3,dy=n*3,dz=nn*3;
    for(let c=0;c<3;c++) {
      const i=base+c;
      const a=data[i]*(1-x)+data[i+3]*x,bb=data[i+dy]*(1-x)+data[i+dy+3]*x;
      const cc=data[i+dz]*(1-x)+data[i+dz+3]*x,d=data[i+dz+dy]*(1-x)+data[i+dz+dy+3]*x;
      pixels[p+c]=Math.round(255*((a*(1-y)+bb*y)*(1-z)+(cc*(1-y)+d*y)*z));
    }
  }
}
