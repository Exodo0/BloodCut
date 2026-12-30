export const echoPresets={
  off:{label:'Sin eco',delayMs:250,repeats:2,decay:45,wet:0},
  slap:{label:'Eco corto',delayMs:90,repeats:1,decay:45,wet:30},
  room:{label:'Reflexiones',delayMs:65,repeats:4,decay:65,wet:35},
  rhythmic:{label:'Eco rítmico',delayMs:375,repeats:3,decay:55,wet:40}
};
export const defaultAudioEcho=()=>({delayMs:250,repeats:2,decay:45,wet:0});
export function validAudioEcho(e) {
  const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
  return e==null||!!e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).length===4&&
    int(e.delayMs,40,800)&&int(e.repeats,1,4)&&int(e.decay,0,85)&&int(e.wet,0,100);
}
export function echoTaps(e=defaultAudioEcho()) {
  if(!e?.wet)return {dry:1,taps:[]};
  const weights=Array.from({length:e.repeats},(_,i)=>(e.decay/100)**i),sum=weights.reduce((a,b)=>a+b,0);
  return {dry:1-e.wet/100,taps:weights.map((v,i)=>({delayMs:e.delayMs*(i+1),gain:e.wet/100*v/sum}))};
}
export function appendEchoFilters(filters,input,e,id,lengthMs) {
  const {dry,taps}=echoTaps(e);if(!taps.length)return input;
  const prefix='echo'+id,parts=[prefix+'dry',...taps.map((_,i)=>prefix+'in'+i)];
  filters.push(input+',asplit='+parts.length+parts.map(p=>'['+p+']').join(''));
  filters.push('['+parts[0]+']volume='+dry+'['+prefix+'d]');
  taps.forEach((t,i)=>filters.push('['+parts[i+1]+']adelay='+t.delayMs+':all=1,volume='+t.gain+'['+prefix+'t'+i+']'));
  filters.push('['+prefix+'d]'+taps.map((_,i)=>'['+prefix+'t'+i+']').join('')+
    'amix=inputs='+(taps.length+1)+':duration=longest:normalize=0,atrim=duration='+lengthMs/1000+',asetpts=PTS-STARTPTS['+prefix+'out]');
  return '['+prefix+'out]anull';
}
