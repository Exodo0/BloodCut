const decode=s=>s.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,n)=>({amp:'&',lt:'<',gt:'>',nbsp:'\u00a0',lrm:'\u200e',rlm:'\u200f'})[n]);
const encode=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function timestamp(s) {
  const m=/^(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(s);
  if(!m||+m[2]>59||+m[3]>59)throw Error('Tiempo WebVTT inválido: '+s);
  const ms=((+(m[1]||0)*60 + +m[2])*60 + +m[3])*1000 + +m[4];
  if(!Number.isSafeInteger(ms))throw Error('Tiempo WebVTT fuera de rango');
  return ms;
}
export function parseWebVttDocument(input) {
  if(typeof input!=='string'||input.length>500000)throw Error('WebVTT inválido o demasiado grande');
  const lines=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
  if(!/^WEBVTT(?:[ \t].*)?$/.test(lines.shift()||''))throw Error('Falta la cabecera WEBVTT');
  while(lines.length&&lines[0].trim())lines.shift();
  const blocks=lines.join('\n').trim().split(/\n[ \t]*\n+/).filter(Boolean),cues=[],preamble=[];
  for(const block of blocks) {
    const rows=block.split('\n');
    if(/^(NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(rows[0])){preamble.push(block);continue;}
    let identifier='';
    if(!rows[0].includes('-->'))identifier=rows.shift();
    const timing=rows.shift()||'',m=/^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+(.*))?$/.exec(timing);
    if(!m)throw Error('Bloque WebVTT inválido');
    const startMs=timestamp(m[1]),endMs=timestamp(m[2]),raw=rows.join('\n');
    const text=decode(raw.replace(/<[^>\n]*>/g,''));
    if(endMs<=startMs||!text.trim()||text.length>2000||identifier.length>256||(m[3]||'').length>512||raw.length>8000)
      throw Error('Subtítulo WebVTT inválido');
    const webvtt={identifier,settings:m[3]||'',raw,text,startMs,endMs};
    if(!validWebVttMetadata(webvtt))throw Error('Metadatos WebVTT inválidos');
    cues.push({startMs,endMs,text,webvtt});
    if(cues.length>10000)throw Error('Demasiados subtítulos WebVTT');
  }
  if(!cues.length)throw Error('WebVTT sin subtítulos');
  if(!validWebVttBlocks(preamble))throw Error('Bloques WebVTT inválidos o demasiado grandes');
  return {cues,blocks:preamble};
}
export const parseWebVtt=input=>parseWebVttDocument(input).cues;
export function validWebVttBlocks(blocks) {
  return blocks==null||Array.isArray(blocks)&&blocks.length<=256&&blocks.every(b=>typeof b==='string'&&
    /^(?:NOTE(?:[ \t\n]|$)|STYLE(?:\n|$)|REGION(?:\n|$))/.test(b)&&!/\r|\n[ \t]*\n|-->/.test(b))&&
    blocks.reduce((n,b)=>n+b.length,0)<=65536;
}
export function validWebVttMetadata(v) {
  return v==null||typeof v==='object'&&['identifier','settings','raw','text'].every(k=>typeof v[k]==='string')&&
    v.identifier.length<=256&&!/[\r\n]|-->/.test(v.identifier)&&v.settings.length<=512&&!/[\r\n]|-->/.test(v.settings)&&
    v.raw.length<=8000&&!/\r|\n[ \t]*\n|-->/.test(v.raw)&&v.text.length<=2000&&
    Number.isSafeInteger(v.startMs)&&Number.isSafeInteger(v.endMs)&&v.startMs>=0&&v.endMs>v.startMs;
}
export function formatWebVtt(captions,preamble=[]) {
  const pad=(n,k=2)=>String(n).padStart(k,'0');
  const time=ms=>pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+'.'+pad(ms%1000,3);
  const blocks=[...captions].sort((a,b)=>a.startMs-b.startMs||a.endMs-b.endMs).map(c=>{
    const v=validWebVttMetadata(c.webvtt)?c.webvtt:null;
    let raw=v&&v.text===c.text?v.raw:encode(c.text.replace(/\r\n?/g,'\n').replace(/\n[ \t]*\n+/g,'\n'));
    if(v&&v.text===c.text&&(v.startMs!==c.startMs||v.endMs!==c.endMs)) {
      raw=raw.replace(/<((?:\d{2,}:)?\d{2}:\d{2}\.\d{3})>/g,(_,stamp)=>{
        let old;try{old=timestamp(stamp);}catch{return '';}
        const t=Math.round(c.startMs+(old-v.startMs)*(c.endMs-c.startMs)/(v.endMs-v.startMs));
        return t>c.startMs&&t<c.endMs?'<'+time(t)+'>':'';
      });
    }
    return (v?.identifier?v.identifier+'\n':'')+time(c.startMs)+' --> '+time(c.endMs)+(v?.settings?' '+v.settings:'')+'\n'+raw;
  });
  const all=[...(Array.isArray(preamble)&&validWebVttBlocks(preamble)?preamble:[]),...blocks];
  return 'WEBVTT\n\n'+all.join('\n\n')+(all.length?'\n':'');
}
