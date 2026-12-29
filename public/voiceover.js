export function wavFromAudio(buffer) {
  const frames=buffer.length,channels=buffer.numberOfChannels,rate=buffer.sampleRate;
  const bytes=new ArrayBuffer(44+frames*2),view=new DataView(bytes);
  const text=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i));};
  text(0,'RIFF');view.setUint32(4,36+frames*2,true);text(8,'WAVE');text(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  text(36,'data');view.setUint32(40,frames*2,true);
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  for(let i=0;i<frames;i++) {
    const sample=Math.max(-1,Math.min(1,data.reduce((sum,c)=>sum+c[i],0)/channels));
    view.setInt16(44+i*2,sample<0?sample*32768:sample*32767,true);
  }
  return new Blob([bytes],{type:'audio/wav'});
}
