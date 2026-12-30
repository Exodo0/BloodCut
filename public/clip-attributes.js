import {clipDefaults,duration} from './editing.js';
import {resetClipMotionWindow} from './clip-motion.js';
import {retimeExtraMasks} from './multi-mask.js';

export const attributeGroups={
  transform:{label:'Transformación y recorte',kind:'video',fields:['fit','sourceCrop','cropX','cropY','cropFrames','flipX','flipY','rotation','keyframes']},
  color:{label:'Color',kind:'video',fields:['look','brightness','contrast','saturation','colorCurves','curveKeys','hsl','lutId','lutStrength','lutStrengthKeys','colorKeys','hslKeys']},
  opacity:{label:'Opacidad',kind:'video',fields:['opacityPct','opacityKeyframes']},
  motion:{label:'Animación',kind:'video',fields:['clipMotion','loopMotion']},
  effects:{label:'Efectos y mezcla',kind:'video',fields:['blendMode','keyColor','keyCustomColor','keySimilarity','keyBlend','keySpill','layerEffects','layerEffectKeys','surface']},
  mask:{label:'Máscara',kind:'video',fields:['maskType','maskX','maskY','maskWidth','maskHeight','maskFeather','maskInverted','maskPoints','maskBezier','maskKeyframes','maskBoundsKeys','extraMasks']},
  canvas:{label:'Fondo del lienzo',kind:'video',fields:['canvasBackground']},
  audio:{label:'Audio y mezcla',kind:'audio',fields:['volumePct','gainDb','muted','pitchSemitones','audioMix','audioMixKeys','volumeKeyframes']},
  fades:{label:'Fundidos y transición',kind:'any',fields:['fadeInMs','fadeOutMs','audioTailMs','transitionType','transitionEasing','audioFadeInCurve','audioFadeOutCurve']}
};
const timed=new Set(['keyframes','cropFrames','opacityKeyframes','layerEffectKeys','colorKeys','curveKeys','lutStrengthKeys','hslKeys','maskKeyframes','maskBoundsKeys','audioMixKeys','volumeKeyframes']);
export function clipKinds(clip,track,medium) {
  return [...(track?.kind==='video'&&medium?.hasVideo?['video']:[]),...(medium?.hasAudio?['audio']:[])];
}
export function availableGroups(kinds) {
  return Object.keys(attributeGroups).filter(k=>attributeGroups[k].kind==='any'||kinds.includes(attributeGroups[k].kind));
}
export function copyAttributes(clip,kinds) {
  const defaults=clipDefaults(clip),groups={};
  for(const name of availableGroups(kinds)){
    const values={};
    for(const field of attributeGroups[name].fields)values[field]=structuredClone(defaults[field]??clip[field]??(timed.has(field)?[]:null));
    groups[name]=values;
  }
  return {durationMs:duration(clip),kinds:[...kinds],groups};
}
export function validClipboard(c) {
  if(!c||!Number.isSafeInteger(c.durationMs)||c.durationMs<=0||!Array.isArray(c.kinds)||!c.kinds.length||
    c.kinds.some(k=>!['video','audio'].includes(k))||new Set(c.kinds).size!==c.kinds.length||!c.groups||typeof c.groups!=='object'||Array.isArray(c.groups))return false;
  const allowed=availableGroups(c.kinds);
  return Object.keys(c.groups).every(name=>allowed.includes(name)&&c.groups[name]&&typeof c.groups[name]==='object'&&!Array.isArray(c.groups[name])&&
    Object.keys(c.groups[name]).length===attributeGroups[name].fields.length-(name==='audio'&&!Object.hasOwn(c.groups[name],'pitchSemitones')?1:0)-(name==='motion'&&!Object.hasOwn(c.groups[name],'loopMotion')?1:0)-(name==='effects'&&!Object.hasOwn(c.groups[name],'surface')?1:0)-(name==='mask'&&!Object.hasOwn(c.groups[name],'extraMasks')?1:0)-(name==='fades'&&!Object.hasOwn(c.groups[name],'transitionEasing')?1:0)-(name==='color'?['colorKeys','curveKeys','lutStrengthKeys','hslKeys'].filter(k=>!Object.hasOwn(c.groups[name],k)).length:0)&&
    attributeGroups[name].fields.every(k=>Object.hasOwn(c.groups[name],k)||(name==='audio'&&k==='pitchSemitones')||(name==='motion'&&k==='loopMotion')||(name==='effects'&&k==='surface')||(name==='mask'&&k==='extraMasks')||(name==='fades'&&k==='transitionEasing')||(name==='color'&&['colorKeys','curveKeys','lutStrengthKeys','hslKeys'].includes(k))));
}
export function pasteAttributes(clip,kinds,clipboard,selectedGroups) {
  if(!validClipboard(clipboard)||!Array.isArray(selectedGroups)||!selectedGroups.length||new Set(selectedGroups).size!==selectedGroups.length||
    selectedGroups.some(k=>!Object.hasOwn(clipboard.groups,k)))throw Error('Atributos inválidos');
  const result={...clip},len=duration(clip),ratio=len/clipboard.durationMs;
  let count=0;
  for(const name of selectedGroups) {
    const group=attributeGroups[name];if(group.kind!=='any'&&!kinds.includes(group.kind))continue;
    count++;
    for(const field of group.fields) {
      let value=structuredClone(clipboard.groups[name][field]??(['extraMasks','colorKeys','curveKeys','lutStrengthKeys','hslKeys'].includes(field)?[]:null));
      if(field==='transitionEasing'&&value==null)value='linear';
      if(field==='pitchSemitones'&&value==null)value=0;
      if(timed.has(field)) {
        if(!Array.isArray(value)||value.length>100||value.some(k=>!k||!Number.isSafeInteger(k.timeMs)||k.timeMs<0||k.timeMs>clipboard.durationMs))throw Error('Claves de atributos inválidas');
        value=[...new Map(value.map(k=>{const timeMs=Math.max(0,Math.min(len,Math.round(k.timeMs*ratio)));return [timeMs,{...k,timeMs}];})).values()].sort((a,b)=>a.timeMs-b.timeMs);
      }
      if(field==='extraMasks')value=retimeExtraMasks(value,t=>Math.max(0,Math.min(len,Math.round(t*ratio))));
      if(['fadeInMs','fadeOutMs','audioTailMs'].includes(field))value=Math.max(0,Math.round(value*ratio));
      if(field==='clipMotion')value=resetClipMotionWindow(value);
      if(field==='loopMotion'&&value)value={...value,phaseMs:0};
      result[field]=value;
    }
    if(name==='transform')delete result.subjectLink;
  }
  if(selectedGroups.includes('fades')) {
    result.fadeInMs=Math.min(len,result.fadeInMs);
    result.fadeOutMs=Math.min(len-result.fadeInMs,result.fadeOutMs);
    result.audioTailMs=Math.min(len-result.fadeInMs,result.audioTailMs);
  }
  return count?result:null;
}
