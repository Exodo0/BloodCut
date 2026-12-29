const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const validKeyHex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
export const keyHex=(mode,custom='#00ff00')=>mode==='green'?'#00ff00':mode==='blue'?'#0000ff':custom;
export function keyColorValues(hex) {
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),[r,g,b]=rgb;
  const y=.299*r+.587*g+.114*b,k=rgb.map(v=>v-y),norm=k.reduce((s,v)=>s+v*v,0);
  return {rgb,u:-.168736*r-.331264*g+.5*b,v:.5*r-.418688*g-.081312*b,k,norm};
}
export function keyPixels(p,hex,similarity,blend,spill=0) {
  const key=keyColorValues(hex),s=similarity/100,f=blend/100,strength=spill/100;
  for(let i=0;i<p.length;i+=4) {
    if(!p[i+3])continue;
    const r=p[i],g=p[i+1],b=p[i+2],u=-.168736*r-.331264*g+.5*b,v=.5*r-.418688*g-.081312*b;
    const distance=Math.hypot(u-key.u,v-key.v)/(255*Math.SQRT2);
    const alpha=f?clamp((distance-s)/f):Number(distance>s);
    if(strength&&key.norm>1) {
      const y=.299*r+.587*g+.114*b,projection=Math.max(0,((r-y)*key.k[0]+(g-y)*key.k[1]+(b-y)*key.k[2])/key.norm);
      const amount=projection*strength*clamp(1-distance/(s+f+.25));
      for(let c=0;c<3;c++)p[i+c]=Math.round(clamp(p[i+c]-key.k[c]*amount,0,255));
    }
    p[i+3]=Math.round(p[i+3]*alpha);
  }
}
// Apply the same chroma projection after FFmpeg's chromakey filter.
export function spillFilter(hex,similarity,blend,spill) {
  if(!spill)return '';
  const key=keyColorValues(hex);if(key.norm<=1)return '';
  const [r,g,b]=['r(X,Y)','g(X,Y)','b(X,Y)'],u='(-0.168736*'+r+'-0.331264*'+g+'+0.5*'+b+')',
    v='(0.5*'+r+'-0.418688*'+g+'-0.081312*'+b+')';
  const distance='sqrt(('+u+'-('+key.u+'))^2+('+v+'-('+key.v+'))^2)/(255*sqrt(2))';
  const y='(0.299*'+r+'+0.587*'+g+'+0.114*'+b+')';
  const terms=[r,g,b].map((c,i)=>'('+c+'-'+y+')*('+key.k[i]+')').join('+');
  const projection='max(0,('+terms+')/'+key.norm+')';
  const amount='st(0,'+distance+');st(1,'+projection+'*'+spill/100+'*clip(1-ld(0)/'+((similarity+blend)/100+.25)+',0,1));';
  const channel=(c,i)=>"'"+amount+'clip('+c+'-('+key.k[i]+')*ld(1),0,255)'+"'";
  return 'format=gbrap,geq=r='+channel(r,0)+':g='+channel(g,1)+':b='+channel(b,2)+":a='alpha(X,Y)'";
}
