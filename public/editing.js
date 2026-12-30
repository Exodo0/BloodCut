import {validNoiseReduction} from './audio-denoise.js';
import {validColorMatch} from './color-match.js';
import {sourceToTime,validCurve} from './retiming.js';
import {volumeAt} from './volume-automation.js';
export {volumeAt} from './volume-automation.js';
import {defaultPolygon,validPolygon} from './masks.js';
import {blendModes} from './blending.js';
import {validColorCurves} from './color-curves.js';
import {validCurveKeys} from './curve-automation.js';
import {validHsl} from './hsl.js';
import {defaultBezier,validBezier,validMaskKeys} from './bezier.js';
import {validBoundsKeys} from './mask-bounds.js';
import {transitionTypes,transitionEasings,transitionFactor} from './transitions.js';
import {defaultLayerEffects,validLayerEffects,validLayerEffectKeys} from './layer-effects.js';
import {defaultAudioMix,validAudioMix} from './audio-mix.js';
import {validAudioMixKeys} from './audio-automation.js';
import {validKeyHex} from './chroma-key.js';
import {defaultCanvasBackground,validCanvasBackground} from './canvas-background.js';
import {validOpacityKeys} from './opacity.js';
import {validClipMotion} from './clip-motion.js';
import {validSourceCrop} from './source-crop.js';
import {validLutSettings} from './color-luts.js';
import {validLutKeys} from './lut-automation.js';
import {validExtraMasks} from './multi-mask.js';
import {validGradeKeys} from './color-automation.js';
import {validHslKeys} from './hsl-automation.js';
import {defaultClipSurface,validClipSurface} from './clip-surface.js';
import {validLoopMotion} from './loop-motion.js';
import {validPitch} from './audio-pitch.js';
import {defaultAudioEcho,validAudioEcho} from './audio-echo.js';
export {canvases} from './canvas-formats.js';
// Shared timeline calculations for the editor and local service.
export const looks = {
  normal: {label:'Original',css:'none',ffmpeg:''},
  mono: {label:'Blanco y negro',css:'grayscale(1)',ffmpeg:'hue=s=0'},
  vivid: {label:'Vívido',css:'saturate(1.5) contrast(1.08)',ffmpeg:'eq=saturation=1.5:contrast=1.08'},
  bright: {label:'Luminoso',css:'brightness(1.15)',ffmpeg:'eq=brightness=0.08'},
  soft: {label:'Suave',css:'contrast(.88) saturate(.85)',ffmpeg:'eq=contrast=0.88:saturation=0.85'}
};
export const speed = c => (c.speedPct ?? 100) / 100;
export const duration = c => Math.round(sourceToTime(c,c.outMs-c.inMs));
export const clipDefaults = c => ({
  lutId:c.lutId??null,lutStrength:c.lutStrength??100,lutStrengthKeys:c.lutStrengthKeys??[],
  sourceCrop:c.sourceCrop??null,
  speedPct:c.speedPct ?? 100, volumePct:c.volumePct ?? 100, muted:c.muted ?? false,pitchSemitones:c.pitchSemitones??0,noiseReduction:c.noiseReduction??0,
  fadeInMs:c.fadeInMs ?? 0, fadeOutMs:c.fadeOutMs ?? 0, audioTailMs:c.audioTailMs ?? 0, look:c.look ?? 'normal',
  audioFadeInCurve:c.audioFadeInCurve??'linear',audioFadeOutCurve:c.audioFadeOutCurve??'linear',
  keyColor:c.keyColor ?? 'none',keySimilarity:c.keySimilarity ?? 20,keyBlend:c.keyBlend ?? 10,keyCustomColor:c.keyCustomColor??'#00ff00',keySpill:c.keySpill??0,fit:c.fit ?? 'contain',
  canvasBackground:c.canvasBackground??defaultCanvasBackground(),
  opacityPct:c.opacityPct??100,opacityKeyframes:c.opacityKeyframes??[],
  clipMotion:c.clipMotion??null,
  maskType:c.maskType ?? 'none',maskX:c.maskX ?? 50,maskY:c.maskY ?? 50,
  maskWidth:c.maskWidth ?? 80,maskHeight:c.maskHeight ?? 80,maskFeather:c.maskFeather ?? 0,maskPoints:c.maskPoints ?? defaultPolygon(),speedCurve:c.speedCurve ?? null,
  maskBezier:c.maskBezier??defaultBezier(),maskKeyframes:c.maskKeyframes??[],maskInverted:c.maskInverted??false,maskBoundsKeys:c.maskBoundsKeys??[],extraMasks:c.extraMasks??[],
  brightness:c.brightness ?? 0,contrast:c.contrast ?? 100,saturation:c.saturation ?? 100,transitionType:c.transitionType ?? 'dissolve',
  transitionEasing:c.transitionEasing??'linear',
  colorKeys:c.colorKeys??[],
  curveKeys:c.curveKeys??[],
  hslKeys:c.hslKeys??[],
  flipX:c.flipX ?? false,flipY:c.flipY ?? false,rotation:c.rotation ?? 0,gainDb:c.gainDb ?? 0,cropX:c.cropX ?? 50,cropY:c.cropY ?? 50,blendMode:c.blendMode??'normal',colorCurves:c.colorCurves??null,colorMatch:c.colorMatch??null,hsl:c.hsl??null,
  layerEffects:c.layerEffects??defaultLayerEffects(),layerEffectKeys:c.layerEffectKeys??[],audioMix:c.audioMix??defaultAudioMix(),audioMixKeys:c.audioMixKeys??[],audioEcho:c.audioEcho??defaultAudioEcho(),
  surface:c.surface??defaultClipSurface(),loopMotion:c.loopMotion??null
});
export function validSettings(s, len) {
  if(!validColorMatch(s.colorMatch))return false;
  if(!validClipSurface(s.surface)||!validLoopMotion(s.loopMotion))return false;
  if(!validGradeKeys(s.colorKeys,len)||!validHslKeys(s.hslKeys,len)||!validCurveKeys(s.curveKeys,len))return false;
  if(!validExtraMasks(s.extraMasks,len)||s.extraMasks?.length&&s.maskType==='none')return false;
  if(!validLutSettings(s.lutId,s.lutStrength)||!validLutKeys(s.lutStrengthKeys,len)||s.lutStrengthKeys?.length&&!s.lutId)return false;
  if(!validSourceCrop(s.sourceCrop))return false;
  return Number.isInteger(s.speedPct)&&s.speedPct>=25&&s.speedPct<=400&&
    Number.isInteger(s.volumePct)&&s.volumePct>=0&&s.volumePct<=200&&typeof s.muted==='boolean'&&validPitch(s.pitchSemitones)&&validNoiseReduction(s.noiseReduction)&&validAudioEcho(s.audioEcho)&&
    Number.isSafeInteger(s.fadeInMs)&&Number.isSafeInteger(s.fadeOutMs)&&s.fadeInMs>=0&&s.fadeOutMs>=0&&
    Number.isSafeInteger(s.audioTailMs)&&s.audioTailMs>=0&&s.fadeInMs+Math.max(s.fadeOutMs,s.audioTailMs)<=len&&Object.hasOwn(looks,s.look)&&
    [s.audioFadeInCurve,s.audioFadeOutCurve].every(v=>['linear','equalPower'].includes(v))&&
    ['none','green','blue','custom'].includes(s.keyColor)&&validKeyHex(s.keyCustomColor)&&Number.isInteger(s.keySpill)&&s.keySpill>=0&&s.keySpill<=100&&Number.isInteger(s.keySimilarity)&&s.keySimilarity>=1&&s.keySimilarity<=100&&
    Number.isInteger(s.keyBlend)&&s.keyBlend>=0&&s.keyBlend<=100&&['contain','cover'].includes(s.fit)&&
    ['none','rectangle','ellipse','polygon','bezier'].includes(s.maskType)&&validPolygon(s.maskPoints)&&validBezier(s.maskBezier)&&validMaskKeys(s.maskKeyframes,s.maskBezier,len)&&[s.maskX,s.maskY,s.maskFeather].every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&
    typeof s.maskInverted==='boolean'&&validBoundsKeys(s.maskBoundsKeys,len)&&[s.maskWidth,s.maskHeight].every(n=>Number.isInteger(n)&&n>=1&&n<=100)&&validCurve(s.speedCurve)&&
    Number.isInteger(s.brightness)&&s.brightness>=-100&&s.brightness<=100&&
    [s.contrast,s.saturation].every(n=>Number.isInteger(n)&&n>=0&&n<=200)&&
    transitionTypes.includes(s.transitionType)&&transitionEasings.includes(s.transitionEasing)&&typeof s.flipX==='boolean'&&typeof s.flipY==='boolean'&&
    Number.isInteger(s.rotation)&&s.rotation>=0&&s.rotation<360&&Number.isFinite(s.gainDb)&&s.gainDb>=-24&&s.gainDb<=24&&
    [s.cropX,s.cropY].every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&Object.hasOwn(blendModes,s.blendMode)&&validColorCurves(s.colorCurves)&&validHsl(s.hsl)&&
    validLayerEffects(s.layerEffects)&&validLayerEffectKeys(s.layerEffectKeys,len)&&validAudioMix(s.audioMix)&&validAudioMixKeys(s.audioMixKeys,len)&&validCanvasBackground(s.canvasBackground)&&
    Number.isFinite(s.opacityPct)&&s.opacityPct>=0&&s.opacityPct<=100&&validOpacityKeys(s.opacityKeyframes,len)&&validClipMotion(s.clipMotion,len);
}
export function colorFilters(c) {
  const s={brightness:c.brightness??0,contrast:c.contrast??100,saturation:c.saturation??100,look:c.look??'normal'},base=looks[s.look]||looks.normal,css=base.css==='none'?'':base.css,ff=base.ffmpeg;
  const adjusted=s.brightness!==0||s.contrast!==100||s.saturation!==100;
  return {
    css:[css,adjusted?'brightness('+(1+s.brightness/200)+') contrast('+s.contrast/100+') saturate('+s.saturation/100+')':''].filter(Boolean).join(' ')||'none',
    ffmpeg:[ff,adjusted?'eq=brightness='+s.brightness/200+':contrast='+s.contrast/100+':saturation='+s.saturation/100:''].filter(Boolean).join(',')
  };
}
export const duckAt = (c,time) => volumeAt({volumeKeyframes:c.duckKeyframes,volumePct:100},time)/100;
export function cropAt(c,time) {
  const keys=c.cropFrames;if(!keys?.length)return {x:c.cropX??50,y:c.cropY??50};
  const a=keys.filter(k=>k.timeMs<=time).at(-1)||keys[0],b=keys.find(k=>k.timeMs>time)||a;
  const f=a.timeMs===b.timeMs?0:Math.max(0,Math.min(1,(time-a.timeMs)/(b.timeMs-a.timeMs)));
  return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
}
export function fadeLevel(c,elapsed,audio=false) {
  const fadeInMs=audio||!c.transitionType||c.transitionType==='dissolve'?(c.fadeInMs||0):0,fadeOutMs=c.fadeOutMs||0,len=duration(c);
  const tail=audio?Math.max(fadeOutMs,c.audioTailMs||0):fadeOutMs;
  const clamp=v=>Math.max(0,Math.min(1,v));
  const shape=(v,curve)=>audio&&curve==='equalPower'?Math.sin(clamp(v)*Math.PI/2):clamp(v);
  const enter=audio?shape(fadeInMs?elapsed/fadeInMs:1,c.audioFadeInCurve):
    (!c.transitionType||c.transitionType==='dissolve'?transitionFactor(c,elapsed):1);
  return Math.min(enter,shape(tail?(len-elapsed)/tail:1,c.audioFadeOutCurve));
}
