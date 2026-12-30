import {audioMixAt,panExpression} from './audio-automation.js';
import {echoTaps} from './audio-echo.js';
export const eqBands=[80,250,1000,4000,12000];
export const eqPresets={
  flat:{label:'Plano',eq:[0,0,0,0,0]},
  voice:{label:'Voz clara',eq:[-4,-2,2,4,1]},
  warm:{label:'Cálido',eq:[3,2,0,-2,-3]},
  music:{label:'Música',eq:[3,1,-1,2,3]},
  bass:{label:'Graves',eq:[6,4,0,-1,-2]}
};
export const defaultAudioMix=()=>({eq:[0,0,0,0,0],pan:0,compressor:{thresholdDb:-18,ratio:1,attackMs:20,releaseMs:250}});
export function validAudioMix(m) {
  if(m==null)return true;
  const integer=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b,c=m.compressor;
  return typeof m==='object'&&Object.keys(m).every(k=>['eq','pan','compressor'].includes(k))&&
    Array.isArray(m.eq)&&m.eq.length===eqBands.length&&m.eq.every(v=>integer(v,-18,18))&&integer(m.pan,-100,100)&&
    !!c&&Object.keys(c).every(k=>['thresholdDb','ratio','attackMs','releaseMs'].includes(k))&&integer(c.thresholdDb,-36,0)&&
    integer(c.ratio,1,12)&&integer(c.attackMs,1,100)&&integer(c.releaseMs,20,1000);
}
export function audioMixFilters(m,keys=[],commandFile='',prefix='eq') {
  if(!m)return '';
  m=audioMixAt(m,keys,0);
  const automated=keys.length>1,filters=[];
  if(automated&&commandFile)filters.push('asendcmd=f='+commandFile);
  for(const [i,g] of m.eq.entries())if(automated||g)
    filters.push('equalizer'+(automated?'@'+prefix+i:'')+'=f='+eqBands[i]+':t=q:w=1:g='+g);
  const c=m.compressor;
  if(c.ratio>1)filters.push('acompressor=threshold='+Math.pow(10,c.thresholdDb/20)+':ratio='+c.ratio+':attack='+c.attackMs+':release='+c.releaseMs+':knee=1:makeup=1:link=maximum:mode=downward');
  if(automated) {
    const p=panExpression(keys),positive='max(('+p+'),0)*PI/2',negative='max(-('+p+'),0)*PI/2';
    const l='val(0)*cos('+positive+')+val(1)*sin('+negative+')',r='val(1)*cos('+negative+')+val(0)*sin('+positive+')';
    filters.push('aformat=channel_layouts=stereo',"aeval=exprs='"+l+'|'+r+"':c=stereo");
  } else if(m.pan) {
    const p=m.pan/100,round=n=>Number(n.toFixed(8)),l=p>0?round(Math.cos(p*Math.PI/2)):1,
      r=p<0?round(Math.sin((p+1)*Math.PI/2)):1,lr=p<0?round(Math.cos((p+1)*Math.PI/2)):0,rl=p>0?round(Math.sin(p*Math.PI/2)):0;
    filters.push('aformat=channel_layouts=stereo','pan=stereo|c0='+l+'*c0+'+lr+'*c1|c1='+rl+'*c0+'+r+'*c1');
  }
  return filters.length?','+filters.join(','):'';
}
export function createAudioMixChain(context,element) {
  const source=context.createMediaElementSource(element),eq=eqBands.map(f=>{
    const node=context.createBiquadFilter();node.type='peaking';node.frequency.value=f;node.Q.value=1;return node;
  });
  const compressor=context.createDynamicsCompressor(),pan=context.createStereoPanner(),gain=context.createGain(),trackPan=context.createStereoPanner();
  const dry=context.createGain(),echoes=[];
  function ensureEchoes(count) {
    while(echoes.length<count) {
      const delay=context.createDelay(4),level=context.createGain();level.gain.value=0;
      pan.connect(delay);delay.connect(level);level.connect(gain);echoes.push({delay,level});
    }
  }
  compressor.knee.value=0;
  let last=source;for(const node of [...eq,compressor,pan,dry,gain]){last.connect(node);last=node;}
  gain.connect(trackPan);trackPan.connect(context.destination);
  let signature='',trackSignature=null;
  return {gain,update(m,keys=[],time=0,echo=null) {
    m=audioMixAt(m||defaultAudioMix(),keys,time);const sig=JSON.stringify([m,echo]);if(sig===signature)return;signature=sig;
    const t=context.currentTime,set=(param,value)=>param.setTargetAtTime(value,t,.01);
    eq.forEach((node,i)=>set(node.gain,m.eq[i]));
    const c=m.compressor;set(compressor.threshold,c.thresholdDb);set(compressor.ratio,c.ratio);
    set(compressor.attack,c.attackMs/1000);set(compressor.release,c.releaseMs/1000);set(pan.pan,m.pan/100);
    const taps=echoTaps(echo);set(dry.gain,taps.dry);ensureEchoes(taps.taps.length);
    echoes.forEach(({delay,level},i)=>{if(taps.taps[i])set(delay.delayTime,taps.taps[i].delayMs/1000);set(level.gain,taps.taps[i]?.gain||0);});
  },updateTrack(panValue){if(trackSignature!==panValue){trackSignature=panValue;trackPan.pan.setTargetAtTime(panValue/100,context.currentTime,.01);}},
  disconnect(){for(const node of [source,...eq,compressor,pan,dry,...echoes.flatMap(e=>[e.delay,e.level]),gain,trackPan])node.disconnect();}};
}
