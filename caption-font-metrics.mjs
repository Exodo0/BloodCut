// Read the horizontal metrics used by the bundled TrueType fonts.
export function captionFontMetrics(b) {
  const tables={};
  for(let i=0;i<b.readUInt16BE(4);i++){
    const p=12+16*i;tables[b.toString('ascii',p,p+4)]=b.readUInt32BE(p+8);
  }
  const {head,hhea,hmtx,cmap}=tables,os=tables['OS/2'];
  if([head,hhea,hmtx,cmap,os].some(x=>x==null))throw Error('Fuente TrueType sin métricas');
  const units=b.readUInt16BE(head+18),metrics=b.readUInt16BE(hhea+34);
  const ascent=b.readUInt16BE(os+74),descent=b.readUInt16BE(os+76),line=ascent+descent;
  if(!units||!metrics||!line)throw Error('Métricas de fuente inválidas');
  let sub=0,rank=0;
  for(let i=0;i<b.readUInt16BE(cmap+2);i++){
    const p=cmap+4+8*i,platform=b.readUInt16BE(p),encoding=b.readUInt16BE(p+2),off=cmap+b.readUInt32BE(p+4),format=b.readUInt16BE(off);
    const score=(platform===0||platform===3&&[1,10].includes(encoding))?(format===12?2:format===4?1:0):0;
    if(score>rank){rank=score;sub=off;}
  }
  if(!rank)throw Error('Fuente sin mapa Unicode');
  function glyph(cp) {
    if(rank===2) {
      const n=b.readUInt32BE(sub+12);let lo=0,hi=n-1;
      while(lo<=hi){const mid=(lo+hi)>>1,p=sub+16+mid*12,a=b.readUInt32BE(p),z=b.readUInt32BE(p+4);
        if(cp<a)hi=mid-1;else if(cp>z)lo=mid+1;else return b.readUInt32BE(p+8)+cp-a;}
      return 0;
    }
    if(cp>65535)return 0;
    const n=b.readUInt16BE(sub+6)/2,ends=sub+14,starts=ends+2*n+2,deltas=starts+2*n,ranges=deltas+2*n;
    for(let i=0;i<n;i++){
      const end=b.readUInt16BE(ends+2*i);if(cp>end)continue;
      const start=b.readUInt16BE(starts+2*i);if(cp<start)return 0;
      const delta=b.readInt16BE(deltas+2*i),r=b.readUInt16BE(ranges+2*i);
      if(!r)return (cp+delta)&65535;
      const g=b.readUInt16BE(ranges+2*i+r+2*(cp-start));return g?(g+delta)&65535:0;
    }
    return 0;
  }
  function measure(text,size,spacing=0) {
    const chars=[...text];let advance=0;
    for(const ch of chars){const g=glyph(ch.codePointAt(0));advance+=b.readUInt16BE(hmtx+4*Math.min(g,metrics-1));}
    return advance*size/units+Math.max(0,chars.length-1)*spacing;
  }
  return {units,line,descent,measure};
}
