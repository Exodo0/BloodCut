const clamp=v=>Math.max(0,Math.min(1,v));
const builtins=[
  {id:'builtin-amber',name:'Ámbar',curve:(r,g,b)=>[r*1.06+.025,g*1.01+.008,b*.91]},
  {id:'builtin-cool',name:'Acero',curve:(r,g,b)=>[r*.94,g*1.01,b*1.07+.018]},
  {id:'builtin-film',name:'Película suave',curve:(r,g,b)=>[r,g,b].map(v=>.045+.91*(v*v*(3-2*v)))},
  {id:'builtin-muted',name:'Color tenue',curve:(r,g,b)=>{const l=.2126*r+.7152*g+.0722*b;return [r,g,b].map(v=>l+(v-l)*.68);}}
];
const decoded=new Map(),built=new Map();
function encode(values) {
  const bytes=new Uint8Array(values.length*2),view=new DataView(bytes.buffer);
  values.forEach((v,i)=>view.setUint16(i*2,Math.round(clamp(v)*65535),true));
  let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
export function lutValues(lut) {
  if(decoded.has(lut.data))return decoded.get(lut.data);
  const raw=atob(lut.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
  const values=new Float32Array(bytes.length/2);
  for(let i=0;i<values.length;i++)values[i]=view.getUint16(i*2,true)/65535;
  if(decoded.size>=12)decoded.delete(decoded.keys().next().value);
  decoded.set(lut.data,values);return values;
}
export function validLut(lut) {
  return !!lut&&typeof lut.id==='string'&&/^(builtin-[a-z]+|[a-f0-9-]{36})$/.test(lut.id)&&
    typeof lut.name==='string'&&lut.name.trim().length>0&&lut.name.length<=60&&
    Number.isInteger(lut.size)&&lut.size>=2&&lut.size<=33&&typeof lut.data==='string'&&
    lut.data.length===lut.size**3*8&&/^[A-Za-z0-9+/]+$/.test(lut.data);
}
export function validLutLibrary(luts) {
  return luts==null||(Array.isArray(luts)&&luts.length<=8&&luts.every(l=>validLut(l)&&!l.id.startsWith('builtin-'))&&
    new Set(luts.map(l=>l.id)).size===luts.length);
}
export function builtinLuts() {
  return builtins.map(p=>{
    if(!built.has(p.id)) {
      const size=17,values=[];
      for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++)values.push(...p.curve(r/(size-1),g/(size-1),b/(size-1)));
      built.set(p.id,{id:p.id,name:p.name,size,data:encode(values)});
    }
    return built.get(p.id);
  });
}
export function resolveLut(id,custom=[]) {
  if(!id)return null;
  return id.startsWith('builtin-')?builtinLuts().find(l=>l.id===id)||null:custom.find(l=>l.id===id)||null;
}
export function validLutSettings(id,strength) {
  return (id==null||(typeof id==='string'&&/^(builtin-[a-z]+|[a-f0-9-]{36})$/.test(id)))&&
    Number.isInteger(strength)&&strength>=0&&strength<=100;
}
// Only standard RGB 3D cubes with a unit input domain are accepted.
export function parseCube(text,{id,name}={}) {
  if(typeof text!=='string'||text.length>3*1024*1024)throw Error('Archivo .cube demasiado grande');
  let size=0,title='',rows=[],min=[0,0,0],max=[1,1,1];
  for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)) {
    const s=line.trim();if(!s||s.startsWith('#'))continue;
    const parts=s.split(/\s+/),tag=parts[0].toUpperCase();
    if(tag==='TITLE'){title=s.slice(5).trim().replace(/^"|"$/g,'');continue;}
    if(tag==='LUT_3D_SIZE'){if(size||rows.length)throw Error('Tamaño LUT inválido');size=Number(parts[1]);if(!Number.isInteger(size)||size<2||size>33)throw Error('Se admiten LUT 3D de 2 a 33 puntos');continue;}
    if(tag==='DOMAIN_MIN'||tag==='DOMAIN_MAX'){
      const v=parts.slice(1).map(Number);if(v.length!==3||v.some(n=>!Number.isFinite(n)))throw Error('Dominio inválido');
      if(tag==='DOMAIN_MIN')min=v;else max=v;continue;
    }
    const values=parts.map(Number);
    if(!size||values.length!==3||values.some(v=>!Number.isFinite(v)||v<0||v>1)||rows.length>=size**3*3)throw Error('Datos LUT inválidos');
    rows.push(...values);
  }
  if(!size||rows.length!==size**3*3||min.some(v=>v!==0)||max.some(v=>v!==1))throw Error('Se requiere un cubo RGB completo con dominio 0–1');
  const lut={id,name:(name||title||'LUT importada').trim().slice(0,60),size,data:encode(rows)};
  if(!validLut(lut))throw Error('Nombre o identificador LUT inválido');return lut;
}
export function lutCube(lut,strength=100) {
  const values=lutValues(lut),n=lut.size,t=strength/100,lines=['LUT_3D_SIZE '+n,'DOMAIN_MIN 0 0 0','DOMAIN_MAX 1 1 1'];
  let i=0;
  for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){
    const base=[r/(n-1),g/(n-1),b/(n-1)];
    lines.push(base.map(v=>(v+(values[i++]-v)*t).toFixed(7)).join(' '));
  }
  return lines.join('\n')+'\n';
}
export function applyLutPixels(pixels,lut,strength=100) {
  if(!lut||!strength)return;
  const a=lutValues(lut),n=lut.size,nn=n*n,k=(n-1)/255,t=strength/100;
  for(let p=0;p<pixels.length;p+=4) {
    if(!pixels[p+3])continue;
    const r=pixels[p]*k,g=pixels[p+1]*k,b=pixels[p+2]*k;
    const ri=Math.min(n-2,Math.floor(r)),gi=Math.min(n-2,Math.floor(g)),bi=Math.min(n-2,Math.floor(b));
    const x=r-ri,y=g-gi,z=b-bi,base=(ri+gi*n+bi*nn)*3,dy=n*3,dz=nn*3;
    for(let c=0;c<3;c++){
      const i=base+c,mix=(u,v,f)=>u+(v-u)*f;
      const lo=mix(mix(a[i],a[i+3],x),mix(a[i+dy],a[i+dy+3],x),y);
      const hi=mix(mix(a[i+dz],a[i+dz+3],x),mix(a[i+dz+dy],a[i+dz+dy+3],x),y);
      pixels[p+c]=Math.round(pixels[p+c]+(mix(lo,hi,z)*255-pixels[p+c])*t);
    }
  }
}
