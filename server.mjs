import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Worker} from 'node:worker_threads';
import {canvases,speed,duration,clipDefaults,validSettings,colorFilters,volumeAt,cropAt} from './public/editing.js';
import {maskFilter,wipeFilter,rasterizePolygon} from './public/masks.js';
import {rasterizeMultiMask,hasAnimatedMultiMask,sliceExtraMasks,retimeExtraMasks} from './public/multi-mask.js';
import {sourceToTime,timeToSource,sliceCurve,validCurve,ptsExpression} from './public/retiming.js';
import {validSourceRange,validSourceRanges} from './public/source-range.js';
import {importProjectTimeline} from './project-timeline-import.mjs';
import {titleMotionExpr,captionMotionExpr,validTitleMotion,textSizeFilter} from './public/title-motion.js';
import {titleTemplates,validTitleTemplates,validTemplateSettings,resolveTitleTemplate,buildTitleTemplate} from './public/title-templates.js';
import {planTransitionBatch} from './public/transition-batch.js';
import {sampleTransform} from './public/visual-transform.js';
import {validTypography,validTitleColor,titleFfmpegColor,typographyFontFile,typographyFilters,defaultTypography} from './public/typography.js';
import {duckEnvelope} from './public/ducking.js';
import {interpolationExpression,validTransformInterpolation,curveFor,sliceInterpolation} from './public/interpolation.js';
import {validVolumeKeys,sliceVolumeKeys} from './public/volume-automation.js';
import {stickers} from './public/stickers.js';
import {blendFilter} from './public/blending.js';
import {colorCurveFilter} from './public/color-curves.js';
import {colorMatchCurves,matchColorSamples} from './public/color-match.js';
import {analyzeScopes,scopeKinds} from './public/video-scopes.js';
import {validTimebase,frameAtMs,frameToMs,frameSeconds} from './public/project-timebase.js';
import {sliceCurveKeys,validCurveKeys} from './public/curve-automation.js';
import {hasHsl,hslCube,mergeHsl} from './public/hsl.js';
import {hslAt,sliceHslKeys,validHslKeys,HSL_HALD_SIDE} from './public/hsl-automation.js';
import {sliceMaskKeys,bezierAt,rasterizeBezier,validMaskKeys} from './public/bezier.js';
import {sliceBounds,validBoundsKeys} from './public/mask-bounds.js';
import {transitionTypes,transitionEasings,transitionExpression,transitionAlphaFilter,transitionScale,slideOffset,hasScaleMotion,isSlide,isDip,shapeFilter,spinFilter} from './public/transitions.js';
import {sliceClipMotion,resetClipMotionWindow,clipMotionExpressions} from './public/clip-motion.js';
import {sliceLayerEffectKeys,validLayerEffectKeys,effectPasses,effectExpression} from './public/layer-effects.js';
import {sliceGradeKeys,validGradeKeys,animatedGradeFilter} from './public/color-automation.js';
import {validTrackingAnchors,validTrackingFrames} from './public/subject-tracking.js';
import {subjectOverlayFrames} from './public/subject-projection.js';
import {trackedCensorKeys,validCensor} from './public/censor.js';
import {createProxyCache} from './proxy-cache.mjs';
import {streamProjectBundle,receiveProjectBundle,importProjectBundle} from './project-bundle.mjs';
import {createProjectLibrary,validProjectName} from './project-library.mjs';
import {renderBackground} from './background-removal.mjs';
import {audioMixFilters} from './public/audio-mix.js';
import {appendEchoFilters} from './public/audio-echo.js';
import {trackAudio,validTrackAudio,hasTrackSolo,trackAudible,trackGain,trackPanFilters} from './public/track-audio.js';
import {validateTrackOrder} from './public/track-order.js';
import {validMediaBins,validMediaLibrary,validMediaInfo} from './public/media-library-data.js';
import {mediaRemovalSet} from './public/media-usage.js';
import {smoothMediaForClip} from './public/smooth-motion.js';
import {mediaExtensions,sameMediaShape,hashFile,receiveMedia,resolveProjectMedia} from './media-relink.mjs';
import {detectScenes} from './scene-detection.mjs';
import {splitLayouts,layoutSettings} from './public/split-layouts.js';
import {builtinTextStyles,validTextStyles,textStyleFromItem,applyTextStyle} from './public/text-styles.js';
import {keyHex,spillFilter} from './public/chroma-key.js';
import {planClipPaste} from './public/timeline-clipboard.js';
import {sliceAudioMixKeys,validAudioMixKeys,audioMixCommands} from './public/audio-automation.js';
import {rippleAfterRemoval,removedIntervals} from './public/ripple.js';
import {planRoll} from './public/roll-edit.js';
import {planRippleTrim,rippleTime} from './public/ripple-trim.js';
import {planSlide} from './public/slide-edit.js';
import {magneticPlace,magneticTrim,packTracks,trackBlocks,shiftLinked,planMagneticCuts,canMagneticSplit} from './public/magnetic.js';
import {adjustmentDefaults,validAdjustment,adjustmentFilters,visualCompare} from './public/adjustments.js';
import {sliceCensor,censorMaskExpression,censorSigma} from './public/censor.js';
import {sliceVideoEffect,videoEffectFilter,videoEffectExpression} from './public/video-effects.js';
import {canvasBlurSigma,canvasBlurScale} from './public/canvas-background.js';
import {resolveCanvas,validCanvasSize,validCanvasProject,exportDimensions} from './public/canvas-formats.js';
import {defaultCanvasGuides,validCanvasGuides} from './public/canvas-guides.js';
import {opacityAt,sliceOpacity,validOpacityKeys} from './public/opacity.js';
import {clipKinds,copyAttributes,pasteAttributes,validClipboard} from './public/clip-attributes.js';
import {titleTimingRange,validMotionRange,captionOffsets} from './public/text-timeline.js';
import {validTextReveal,revealTimingRange} from './public/text-reveal.js';
import {timelineExtent,validWorkRange,fitWorkRange} from './public/timeline-range.js';
import {validWordHighlight,makeWordHighlight,scaleWordHighlight} from './public/caption-words.js';
import {captionWordsAss} from './caption-words-ass.mjs';
import {textRevealAss} from './text-reveal-ass.mjs';
import {parseWebVttDocument,validWebVttMetadata,validWebVttBlocks} from './public/webvtt.js';
import {validCompoundLibrary,planCompound,unpackCompound,editCompoundDefinition} from './public/compound-clips.js';
import {planMulticam} from './public/multicam.js';
import {syncClipsByAudio} from './audio-sync.mjs';
import {createFilmFrameCache} from './film-frame.mjs';
import {createProjectRecovery,validProjectId,readableProject} from './project-recovery.mjs';
import {createExportQueue} from './export-queue.mjs';
import {sourceCropFilter} from './public/source-crop.js';
import {validLutLibrary,resolveLut,builtinLuts,parseCube,lutCube} from './public/color-luts.js';
import {validLutKeys,sliceLutKeys,lutStrengthExpression} from './public/lut-automation.js';
import {videoRates,gifRates,frameRateExpression,validEncoding,availableVideoEncoders,availableAlphaEncoders,videoEncoderArgs} from './public/export-settings.js';
import {createHardwareProbe} from './hardware-encoders.mjs';
import {hasClipSurface,surfaceGraph} from './public/clip-surface.js';
import {validLoopMotion,shiftLoopMotion,loopExpression} from './public/loop-motion.js';
import {validPitch,pitchFilters} from './public/audio-pitch.js';
import {validNoiseReduction,noiseReductionFilters} from './public/audio-denoise.js';
import {createSpeechService} from './speech.mjs';
import {validateMontageSources,planBeatMontage} from './public/beat-montage.js';
const exec = promisify(execFile);
let encoderCache,listingCache;
function encoderListing() {
  return listingCache??=(async()=>{
    const {stdout}=await exec(process.env.FFMPEG||'ffmpeg',['-hide_banner','-encoders'],{windowsHide:true,maxBuffer:4*1024*1024});
    return stdout;
  })().catch(e=>{listingCache=null;throw Error('No se pudieron consultar los codificadores de FFmpeg: '+e.message);});
}
const hardwareProbe=createHardwareProbe({list:encoderListing,run:args=>exec(process.env.FFMPEG||'ffmpeg',args,
  {windowsHide:true,timeout:12000,maxBuffer:1024*1024})});
function exportEncoders() {
  return encoderCache??=(async()=>{
    const stdout=await encoderListing();
    return availableVideoEncoders(stdout);
  })().catch(e=>{encoderCache=null;throw Error('No se pudieron consultar los codificadores de FFmpeg: '+e.message);});
}
let graphFileOption;
function filterGraphFileOption() {
  return graphFileOption??=(async()=>{
    try {
      const {stdout}=await exec(process.env.FFMPEG||'ffmpeg',['-version'],{windowsHide:true});
      return Number(stdout.match(/ffmpeg version n?(\d+)/)?.[1]||0)>=9?'-/filter_complex':'-filter_complex_script';
    } catch {return '-filter_complex_script';}
  })();
}
const root = path.dirname(fileURLToPath(import.meta.url));
const data = path.resolve(process.env.BLOODCUT_DATA || path.join(root,'.bloodcut'));
const filmFrame=createFilmFrameCache(path.join(data,'film-frames'));
const mediaDir = path.join(data,'media');
const speech=createSpeechService(path.join(data,'speech-previews'));
async function importSpeech(id) {
  const file=speech.file(id);
  if(!file)throw Error('La vista previa de voz ya no está disponible');
  return importMedia(fs.createReadStream(file),'Voz sintetizada-'+id.slice(0,8)+'.wav');
}
const pitchDir=path.join(data,'pitch-cache'),pitchJobs=new Map();
async function preparePitch(m,semitones,noiseReduction=0) {
  if(!m?.hasAudio||m.offline||!fs.existsSync(m.path)||!validPitch(semitones)||!validNoiseReduction(noiseReduction)||(!semitones&&!noiseReduction))throw Error('Medio o ajustes de audio inválidos');
  const key=createHash('sha256').update((noiseReduction?'audio-v1:':'pitch-v1:')+(m.sha256||m.id+':'+m.path)+':'+semitones+(noiseReduction?':'+noiseReduction:'')).digest('hex');
  const file=path.join(pitchDir,key+'.flac');
  if(fs.existsSync(file))return '/api/pitch-media/'+key;
  if(!pitchJobs.has(key)) {
    const job=(async()=>{
      await fsp.mkdir(pitchDir,{recursive:true});
      const temp=path.join(pitchDir,key+'-'+randomUUID()+'.flac');
      try {
        await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-i',m.path,'-vn','-af',
          'aresample=48000'+noiseReductionFilters(noiseReduction)+pitchFilters(semitones)+',apad,atrim=duration='+m.durationMs/1000,
          '-c:a','flac',temp],{windowsHide:true,maxBuffer:1024*1024});
        await fsp.rename(temp,file);
      } finally {await fsp.rm(temp,{force:true}).catch(()=>{});}
    })().finally(()=>pitchJobs.delete(key));
    pitchJobs.set(key,job);
  }
  await pitchJobs.get(key);
  return '/api/pitch-media/'+key;
}
async function analyzeColorMatch({clipId,referenceMediaId,referenceMs=0,sourceMs}) {
  const snapshot=project,clip=snapshot.clips.find(c=>c.id===clipId);
  const source=snapshot.media.find(m=>m.id===clip?.mediaId),reference=snapshot.media.find(m=>m.id===referenceMediaId);
  const track=snapshot.tracks.find(t=>t.id===clip?.trackId);
  sourceMs??=clip?.inMs;
  if(!clip||track?.kind!=='video'||track.locked||!source?.hasVideo||!reference?.hasVideo||source.hasAlpha||reference.hasAlpha||
    source.offline||reference.offline||![sourceMs,referenceMs].every(Number.isSafeInteger)||
    sourceMs<clip.inMs||sourceMs>=clip.outMs||referenceMs<0||referenceMs>=reference.durationMs)
    throw Error('Selecciona un clip y una referencia de video o imagen sin transparencia, con tiempos válidos');
  const sample=async(m,ms)=>{
    const {stdout}=await exec(process.env.FFMPEG||'ffmpeg',['-v','error',...(m.hasImage?[]:['-ss',String(ms/1000)]),
      '-threads','1','-i',m.path,'-filter_threads','1','-vf','scale=96:54:flags=area,format=rgb24',
      '-frames:v','1','-threads','1','-f','rawvideo','pipe:1'],{encoding:'buffer',windowsHide:true,timeout:30000,maxBuffer:1024*1024});
    if(stdout.length!==96*54*3)throw Error('No se pudo leer el fotograma elegido');
    return stdout;
  };
  const [a,b]=await Promise.all([sample(source,sourceMs),sample(reference,referenceMs)]);
  if(project.revision!==snapshot.revision)throw Error('El proyecto cambió durante el análisis. Analiza de nuevo.');
  return {clipId,revision:snapshot.revision,sourceMs,colorMatch:{curves:matchColorSamples(a,b),strength:100}};
}
let scopeAnalysisRunning=false;
async function analyzeVideoScopes({frameMs,kind='all',includeBins=false}={}) {
  const snapshot=project;
  if(!Number.isSafeInteger(frameMs)||frameMs<0||frameMs>=timelineExtent(snapshot)||
    !['all',...scopeKinds].includes(kind)||typeof includeBins!=='boolean')throw Error('Fotograma o tipo de monitor inválido');
  if(scopeAnalysisRunning)throw Error('Ya hay un análisis de imagen en curso');
  scopeAnalysisRunning=true;let id,job;
  try {
    const fps=snapshot.frameRate??30;
    const render=await exportVideo({format:'png',resolution:480,fps,frameMs},snapshot);
    id=render.id;job=jobs.get(id);
    while(job.status==='running')await new Promise(resolve=>setTimeout(resolve,100));
    if(job.status!=='complete')throw Error(job.error||'No se pudo componer el fotograma');
    const {stdout}=await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-threads','1','-i',job.output,
      '-filter_threads','1','-vf','scale=192:108:flags=area,format=rgb24','-frames:v','1','-threads','1','-f','rawvideo','pipe:1'],
      {encoding:'buffer',windowsHide:true,timeout:30000,maxBuffer:1024*1024});
    const {bins,...summary}=analyzeScopes(stdout,192,108,kind==='all'?scopeKinds:[kind]);
    return {...summary,frameMs:frameToMs(frameAtMs(frameMs,fps),fps),revision:snapshot.revision,...(includeBins?{bins}:{})};
  } finally {
    if(job?.output)await fsp.rm(job.output,{force:true}).catch(()=>{});
    if(id)jobs.delete(id);
    scopeAnalysisRunning=false;
  }
}
const projectFile = path.join(data,'project.json');
const recovery=createProjectRecovery(path.join(data,'recovery'));
const projectLibrary=createProjectLibrary(path.join(data,'projects'));
const port = Number(process.env.BLOODCUT_PORT || 4317);
const token = randomBytes(32).toString('hex');
const initial = () => ({version:1,projectId:randomUUID(),projectName:'Proyecto sin título',frameRate:30,timecodeMode:'nonDrop',revision:0,media:[],tracks:[{id:'video-1',kind:'video',name:'Video 1'},{id:'audio-1',kind:'audio',name:'Audio 1'}],clips:[],captions:[],titles:[],markers:[],adjustments:[]});
function validTitle(t) {
  return t&&typeof t.text==='string'&&t.text.trim().length>0&&t.text.length<=500&&
    Number.isSafeInteger(t.startMs)&&Number.isSafeInteger(t.endMs)&&t.startMs>=0&&t.endMs>t.startMs&&
    Number.isInteger(t.size)&&t.size>=24&&t.size<=160&&Number.isFinite(t.x)&&t.x>=0&&t.x<=1&&
    Number.isFinite(t.y)&&t.y>=0&&t.y<=1&&validTitleColor(t.color)&&typeof t.box==='boolean'&&validTypography(t.typography)&&
    (t.animation==null||['none','fade','rise','slide'].includes(t.animation))&&
    (t.animationMs==null||(Number.isInteger(t.animationMs)&&t.animationMs>=100&&t.animationMs<=5000))&&validTitleMotion(t.motion)&&validMotionRange(t.motionRange,t)&&
    validTextReveal(t.reveal,t.text)&&validMotionRange(t.revealRange,t);
}
function retimeText(item,kind,startMs,endMs) {
  if(![startMs,endMs].every(Number.isSafeInteger)||startMs<0||endMs<=startMs)throw Error('Tiempo de texto inválido');
  const highlight=kind==='caption'&&item.wordHighlight?scaleWordHighlight(item.wordHighlight,item.text,item.endMs-item.startMs,endMs-startMs):null;
  if(kind==='caption'&&item.wordHighlight&&!highlight)throw Error('El subtítulo es demasiado corto para sus palabras');
  return {...item,startMs,endMs,...(highlight?{wordHighlight:highlight}:{}),...(item.reveal?{revealRange:revealTimingRange(item,startMs,endMs)}:{}),
    ...((item.motion||kind==='title'&&item.animation&&item.animation!=='none')?{motionRange:titleTimingRange(item,startMs,endMs)}:{})};
}
await fsp.mkdir(mediaDir,{recursive:true});
let project,startupRecovered=null;
try {
  project=JSON.parse(await fsp.readFile(projectFile,'utf8'));
  if(!readableProject(project))throw Error('Proyecto local inválido');
} catch(e) {
  const backup=await recovery.latest();
  if(backup) {
    if(e.code!=='ENOENT')await fsp.copyFile(projectFile,projectFile+'.corrupt-'+randomUUID());
    project=backup.project;startupRecovered=backup.meta;
    await fsp.writeFile(projectFile+'.tmp',JSON.stringify(project,null,2));await fsp.rename(projectFile+'.tmp',projectFile);
  } else if(e.code==='ENOENT')project=initial();
  else throw e;
}
if(!validProjectId(project.projectId)||!fs.existsSync(projectFile)) {
  if(!validProjectId(project.projectId))project.projectId=randomUUID();
  await fsp.writeFile(projectFile+'.tmp',JSON.stringify(project,null,2));await fsp.rename(projectFile+'.tmp',projectFile);
}
project.media=project.media.map(m=>({...m,offline:!!m.offline||!fs.existsSync(m.path)}));
const history=[], future=[];
const clipboards=new Map();
function validFrames(frames,limit=Number.MAX_SAFE_INTEGER) {
  return Array.isArray(frames)&&frames.length<=100&&frames.every(k=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=limit&&
    Number.isFinite(k.scale)&&k.scale>=0.1&&k.scale<=4&&Number.isFinite(k.x)&&Math.abs(k.x)<=2&&Number.isFinite(k.y)&&Math.abs(k.y)<=2&&
    (k.rotation==null||(Number.isFinite(k.rotation)&&Math.abs(k.rotation)<=3600))&&
    validTransformInterpolation(k))&&
    new Set(frames.map(k=>k.timeMs)).size===frames.length;
}
function sampleFrame(frames,time,rotation=0) {
  if(!frames.length)return null;
  const v=sampleTransform(frames,time,rotation);
  if(!frames.some(k=>k.rotation!=null))delete v.rotation;
  return v;
}
function sliceFrames(frames,from,to,rotation=0) {
  if(!frames?.length)return undefined;
  const sorted=[...frames].sort((a,b)=>a.timeMs-b.timeMs);
  const first=sorted[0].timeMs,last=sorted.at(-1).timeMs;
  const times=[...new Set([...sorted.filter(k=>k.timeMs>=from&&k.timeMs<=to).map(k=>k.timeMs),
    ...(from>first&&from<last?[from]:[]),...(to>first&&to<last?[to]:[])])].sort((a,b)=>a-b);
  if(!times.length)times.push(from);
  return times.map((t,i)=>{
    const value=sampleFrame(sorted,t,rotation),next=times[i+1],seg=sorted.filter(k=>k.timeMs<=t).at(-1);
    const following=seg&&sorted.find(k=>k.timeMs>seg.timeMs);
    let easing={easing:'linear'};
    if(next!=null&&seg&&following&&next<=following.timeMs) {
      const span=following.timeMs-seg.timeMs,a=(t-seg.timeMs)/span,b=(next-seg.timeMs)/span;
      easing=sliceInterpolation(seg,a,b);
      if(seg.channelEasings)easing.channelEasings=Object.fromEntries(Object.entries(seg.channelEasings).map(([k,v])=>[k,sliceInterpolation(v,a,b)]));
    }
    return {...value,timeMs:t-from,...easing};
  });
}
function validVolumeFrames(frames,limit) {
  return validVolumeKeys(frames,limit);
}
function validCropFrames(frames,limit) {
  return Array.isArray(frames)&&frames.length<=100&&frames.every(k=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=limit&&
    Number.isFinite(k.x)&&k.x>=0&&k.x<=100&&Number.isFinite(k.y)&&k.y>=0&&k.y<=100)&&frames.every((k,i)=>!i||k.timeMs>frames[i-1].timeMs);
}
function sliceCrop(c,from,to) {
  if(!c.cropFrames?.length)return undefined;
  const times=[from,...c.cropFrames.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs),to];
  return [...new Map(times.map(t=>{const timeMs=Math.max(0,Math.round(t-from));return [timeMs,{timeMs,...cropAt(c,t)}];})).values()].sort((a,b)=>a.timeMs-b.timeMs);
}
function sliceVolume(c,from,to,key='volumeKeyframes') {
  return sliceVolumeKeys(c[key],from,to);
}
let queue=Promise.resolve();
const serial = fn => { const next=queue.then(fn); queue=next.catch(()=>{}); return next; };
function refreshSubjectLinks(next,previous) {
  const clips=next.clips.map(c=>({...c})),trackIndex=id=>next.tracks.findIndex(t=>t.id===id);
  const sourceState=c=>c&&[c.trackId,c.mediaId,c.stabilizedId,c.startMs,c.inMs,c.outMs,c.speedPct,c.speedCurve,c.fit,c.sourceCrop,c.cropX,c.cropY,c.cropFrames,
    c.flipX,c.flipY,c.rotation,c.keyframes,c.fadeInMs,c.transitionType,c.transitionEasing,c.trackingFrames];
  const targetState=c=>c&&[c.trackId,c.startMs,c.inMs,c.outMs,c.speedPct,c.speedCurve];
  for(const overlay of [...clips].sort((a,b)=>trackIndex(a.trackId)-trackIndex(b.trackId))) {
    const link=overlay.subjectLink,track=next.tracks.find(t=>t.id===overlay.trackId);
    if(!link||track?.locked)continue;
    const old=previous.clips.find(c=>c.id===overlay.id);
    if(!old?.subjectLink)continue;
    const source=clips.find(c=>c.id===link.sourceClipId),oldSource=previous.clips.find(c=>c.id===link.sourceClipId);
    const wasLocked=previous.tracks.find(t=>t.id===old.trackId)?.locked;
    const changed=wasLocked||next.canvas!==previous.canvas||JSON.stringify(next.canvasSize)!==JSON.stringify(previous.canvasSize)||JSON.stringify(sourceState(source))!==JSON.stringify(sourceState(oldSource))||
      JSON.stringify(targetState(overlay))!==JSON.stringify(targetState(old));
    if(!changed)continue;
    const medium=next.media.find(m=>m.id===source?.mediaId),canvas=resolveCanvas(next);
    const usable=source?.trackingFrames?.length&&medium&&track?.kind==='video'&&next.tracks[trackIndex(source.trackId)]?.kind==='video'&&
      trackIndex(source.trackId)<trackIndex(overlay.trackId)&&overlay.startMs>=source.startMs&&overlay.startMs+duration(overlay)<=source.startMs+duration(source);
    if(usable) {
      const keys=subjectOverlayFrames(source,overlay,medium,canvas,link.offsetX,link.offsetY);
      if(validFrames(keys,duration(overlay))){overlay.keyframes=keys;continue;}
    }
    overlay.subjectLink=null;
  }
  return {...next,clips};
}
async function save(next, remember=true, replaceProject=false) {
  if(next.projectName!=null&&!validProjectName(next.projectName))throw Error('Nombre de proyecto inválido');
  if(!validTimebase(next.frameRate??30,next.timecodeMode??'nonDrop'))throw Error('Frecuencia o código de tiempo inválidos');
  if(!validCanvasGuides(next.canvasGuides))throw Error('Guías del lienzo inválidas');
  if(!validCompoundLibrary(next))throw Error('Biblioteca de compuestos inválida');
  if(!validTitleTemplates(next.titleTemplates))throw Error('Biblioteca de títulos inválida');
  if(!validLutLibrary(next.colorLuts)||next.clips.some(c=>c.lutId&&!resolveLut(c.lutId,next.colorLuts||[])))throw Error('Biblioteca LUT o referencia inválida');
  if(!validProjectId(next.projectId))next={...next,projectId:replaceProject?randomUUID():project.projectId};
  if(next.workRange)next={...next,workRange:fitWorkRange(next.workRange,timelineExtent(next))};
  validateClipLinks(next);
  validateAdjustments(next);
  if(!replaceProject)next=refreshSubjectLinks(next,project);
  if(!replaceProject) {
    for(const track of project.tracks.filter(t=>t.locked)) {
      if(next.tracks.find(t=>t.id===track.id)?.locked===false)continue;
      const before=project.clips.filter(c=>c.trackId===track.id);
      const after=next.clips.filter(c=>c.trackId===track.id);
      const oldAdjust=(project.adjustments||[]).filter(a=>a.trackId===track.id),newAdjust=(next.adjustments||[]).filter(a=>a.trackId===track.id);
      if(JSON.stringify(before)!==JSON.stringify(after)||JSON.stringify(oldAdjust)!==JSON.stringify(newAdjust))throw Error('La pista está bloqueada: '+track.name);
    }
  }
  if(next.projectId!==project.projectId&&(project.revision>0||project.media.length||project.clips.length||project.captions.length||
    project.titles?.length||project.adjustments?.length||project.projectName&&project.projectName!=='Proyecto sin título'))await projectLibrary.put(project);
  if(project.revision>0||project.media.length||project.clips.length||project.captions.length||project.titles?.length||project.adjustments?.length)
    await recovery.save(project,{label:replaceProject?'Antes de cambiar el proyecto':'Edición automática'});
  const temp=projectFile+'.tmp';
  await fsp.writeFile(temp,JSON.stringify(next,null,2)); await fsp.rename(temp,projectFile);
  if(remember) {history.push(project); if(history.length>100) history.shift(); future.length=0;}
  project=next; return project;
}
function validateAdjustments(p) {
  if(p.adjustments==null)return;
  if(!Array.isArray(p.adjustments)||p.adjustments.length>500)throw Error('Capas de ajuste inválidas');
  const ids=new Set();
  for(const a of p.adjustments) {
    if(!validAdjustment(a)||ids.has(a.id)||p.clips.some(c=>c.id===a.id)||!p.tracks.some(t=>t.id===a.trackId&&t.kind==='video'&&!t.magnetic))
      throw Error('Capa de ajuste inválida');
    ids.add(a.id);
    if(p.adjustments.some(b=>b!==a&&b.trackId===a.trackId&&b.startMs<a.endMs&&b.endMs>a.startMs)||
      p.clips.some(c=>c.trackId===a.trackId&&c.startMs<a.endMs&&c.startMs+duration(c)>a.startMs))
      throw Error('La capa de ajuste se superpone en su pista');
  }
}
function linkedClips(input,ids) {
  const selected=new Set(ids),links=new Set(input.clips.filter(c=>selected.has(c.id)&&c.linkId).map(c=>c.linkId));
  return input.clips.filter(c=>selected.has(c.id)||links.has(c.linkId));
}
function captureClips({clipIds,anchorId,expectedRevision}) {
  if(expectedRevision!=null&&expectedRevision!==project.revision)throw Error('Conflicto de revisión. Recarga el proyecto.');
  if(!Array.isArray(clipIds)||!clipIds.length||clipIds.length>100||new Set(clipIds).size!==clipIds.length||
    !clipIds.includes(anchorId)||clipIds.some(id=>!project.clips.some(c=>c.id===id)))throw Error('Selección inválida');
  const clips=linkedClips(project,clipIds);
  if(clips.length>100)throw Error('La selección supera 100 clips');
  const id=randomUUID();clipboards.set(id,structuredClone({clips,anchorId}));
  if(clipboards.size>20)clipboards.delete(clipboards.keys().next().value);
  const anchor=clips.find(c=>c.id===anchorId);
  return {id,clipIds:clips.map(c=>c.id),anchorId,anchorTrackId:anchor.trackId,
    anchorKind:project.tracks.find(t=>t.id===anchor.trackId).kind};
}
function validateClipLinks(input) {
  const groups=new Map();
  for(const c of input.clips)if(c.linkId!=null) {
    if(typeof c.linkId!=='string'||!c.linkId)throw Error('Vínculo inválido');
    if(!groups.has(c.linkId))groups.set(c.linkId,[]);
    groups.get(c.linkId).push(c);
  }
  for(const group of groups.values()) {
    const first=group[0],end=first.startMs+duration(first);
    if(group.length<2||new Set(group.map(c=>c.trackId)).size!==group.length||
      group.some(c=>c.startMs!==first.startMs||Math.abs(c.startMs+duration(c)-end)>2))
      throw Error('La edición desalinearía clips vinculados. Desvincúlalos primero.');
  }
}
const enginePath = process.env.BLOODCUT_ENGINE || path.join(root,'blood','bloodcut-engine.exe');
function runEngine(command,inputProject=project) {
  return new Promise((resolve,reject)=>{
    const p=spawn(enginePath,[],{windowsHide:true}); let out='',err='';
    p.stdout.on('data',d=>out+=d); p.stderr.on('data',d=>err+=d);
    p.on('error',()=>reject(Error('Motor Blood no disponible. Compílalo según blood/README.md.')));
    p.on('close',code=>{try {const result=JSON.parse(out); if(code||result.error) throw Error(result.error||err||'Error del motor'); resolve(result.project);} catch(e){reject(e);}});
    p.stdin.on('error',()=>{}); p.stdin.end(JSON.stringify({project:inputProject,command}));
  });
}
async function splitProject(input,clip,atMs,newId) {
  if(!clip||!Number.isSafeInteger(atMs)||atMs<=clip.startMs||atMs>=clip.startMs+duration(clip)||
    typeof newId!=='string'||!newId||input.clips.some(x=>x.id===newId))throw Error('División inválida');
  const cut=atMs-clip.startMs,len=duration(clip),sourceCut=Math.round(timeToSource(clip,cut));
  if(sourceCut<=0||sourceCut>=clip.outMs-clip.inMs)throw Error('División fuera del origen');
  const next=await runEngine({type:'split',clipId:clip.id,atMs:clip.startMs+sourceCut,newId},input);
  const left=next.clips.find(x=>x.id===clip.id),right=next.clips.find(x=>x.id===newId);
  delete left.linkId;delete right.linkId;
  right.startMs=atMs;
  if(clip.speedCurve){left.speedCurve=sliceCurve(clip,0,sourceCut);right.speedCurve=sliceCurve(clip,sourceCut,clip.outMs-clip.inMs);}
  left.fadeInMs=Math.min(clip.fadeInMs||0,duration(left));left.fadeOutMs=0;left.audioTailMs=0;
  right.fadeInMs=0;right.fadeOutMs=Math.min(clip.fadeOutMs||0,duration(right));right.audioTailMs=Math.min(clip.audioTailMs||0,duration(right));
  if(clip.clipMotion){left.clipMotion=sliceClipMotion(clip.clipMotion,len,0,duration(left));right.clipMotion=sliceClipMotion(clip.clipMotion,len,cut,duration(right));}
  if(clip.loopMotion)right.loopMotion=shiftLoopMotion(clip.loopMotion,cut);
  if(clip.keyframes?.length){left.keyframes=sliceFrames(clip.keyframes,0,cut,clip.rotation);right.keyframes=sliceFrames(clip.keyframes,cut,len,clip.rotation);}
  for(const key of ['volumeKeyframes','duckKeyframes'])if(clip[key]?.length){left[key]=sliceVolume(clip,0,cut,key);right[key]=sliceVolume(clip,cut,len,key);}
  if(clip.opacityKeyframes?.length){left.opacityKeyframes=sliceOpacity(clip,0,cut);right.opacityKeyframes=sliceOpacity(clip,cut,len);}
  if(clip.cropFrames?.length){left.cropFrames=sliceCrop(clip,0,cut);right.cropFrames=sliceCrop(clip,cut,len);}
  if(clip.maskKeyframes?.length){left.maskKeyframes=sliceMaskKeys(clip,0,cut);right.maskKeyframes=sliceMaskKeys(clip,cut,len);}
  if(clip.maskBoundsKeys?.length){left.maskBoundsKeys=sliceBounds(clip,0,cut);right.maskBoundsKeys=sliceBounds(clip,cut,len);}
  if(clip.extraMasks?.length){left.extraMasks=sliceExtraMasks(clip.extraMasks,0,cut);right.extraMasks=sliceExtraMasks(clip.extraMasks,cut,len);}
  if(clip.audioMixKeys?.length){left.audioMixKeys=sliceAudioMixKeys(clip,0,cut);right.audioMixKeys=sliceAudioMixKeys(clip,cut,len);}
  if(clip.layerEffectKeys?.length){left.layerEffectKeys=sliceLayerEffectKeys(clip,0,cut);right.layerEffectKeys=sliceLayerEffectKeys(clip,cut,len);}
  if(clip.colorKeys?.length){left.colorKeys=sliceGradeKeys(clip,0,cut);right.colorKeys=sliceGradeKeys(clip,cut,len);}
  if(clip.curveKeys?.length){left.curveKeys=sliceCurveKeys(clip,0,cut);right.curveKeys=sliceCurveKeys(clip,cut,len);}
  if(clip.lutStrengthKeys?.length){left.lutStrengthKeys=sliceLutKeys(clip,0,cut);right.lutStrengthKeys=sliceLutKeys(clip,cut,len);}
  if(clip.hslKeys?.length){left.hslKeys=sliceHslKeys(clip,0,cut);right.hslKeys=sliceHslKeys(clip,cut,len);}
  return next;
}
async function splitLinkedAt(input,clip,atMs) {
  const group=clip.linkId?input.clips.filter(c=>c.linkId===clip.linkId):[clip];
  for(const member of group) {
    if(!canMagneticSplit(member,atMs))
      throw Error('El corte automático atravesaría un fundido. Ajusta el punto de inserción.');
  }
  const rightLink=group.length>1?randomUUID():null,pairs=[];
  let next=input;
  for(const member of group) {
    const rightId=randomUUID();
    next=await splitProject(next,member,atMs,rightId);pairs.push([member.id,rightId]);
  }
  if(rightLink) {
    const left=new Set(pairs.map(p=>p[0])),right=new Set(pairs.map(p=>p[1]));
    next.clips=next.clips.map(c=>left.has(c.id)?{...c,linkId:clip.linkId}:right.has(c.id)?{...c,linkId:rightLink}:c);
  }
  return next;
}
async function removeTimelineRange(range,mode) {
  if(!validWorkRange(range,timelineExtent(project))||!['lift','extract'].includes(mode))throw Error('Rango de edición inválido');
  const {startMs:a,endMs:b}=range,delta=b-a,extract=mode==='extract';
  const affected=(start,end)=>extract?end>a:start<b&&end>a;
  const locked=new Set(project.tracks.filter(t=>t.locked).map(t=>t.id));
  if(project.clips.some(c=>locked.has(c.trackId)&&affected(c.startMs,c.startMs+duration(c)))||
    (project.adjustments||[]).some(c=>locked.has(c.trackId)&&affected(c.startMs,c.endMs)))
    throw Error('Desbloquea las pistas afectadas antes de editar el rango');
  const linkedSubjects=project.clips.filter(c=>c.subjectLink);
  if(linkedSubjects.some(c=>{
    const source=project.clips.find(x=>x.id===c.subjectLink.sourceClipId);
    return [c,source].some(x=>x&&affected(x.startMs,x.startMs+duration(x)));
  }))throw Error('Desvincula primero los gráficos con seguimiento afectados');
  let next=project;
  for(const at of [a,b]) {
    const crossing=next.clips.filter(c=>c.startMs<at&&c.startMs+duration(c)>at),done=new Set();
    for(const clip of crossing) {
      const group=clip.linkId||clip.id;if(done.has(group))continue;done.add(group);
      next=await splitLinkedAt(next,clip,at);
    }
  }
  const shift=t=>extract&&t>=b?t-delta:t;
  const clips=next.clips.filter(c=>!(c.startMs>=a&&c.startMs<b)).map(c=>({...c,startMs:shift(c.startMs)}));
  function sliceItems(items,kind) {
    return items.flatMap(item=>{
      const parts=[];
      if(item.startMs<a)parts.push([item.startMs,Math.min(a,item.endMs)]);
      if(item.endMs>b)parts.push([Math.max(b,item.startMs),item.endMs]);
      return parts.filter(([s,e])=>e>s).map(([s,e],i)=>{
        let part=kind==='adjustment'?{...item,startMs:s,endMs:e,...(item.censor?{censor:sliceCensor(item.censor,s-item.startMs,e-item.startMs)}:{}),
          ...(item.videoEffect?{videoEffect:sliceVideoEffect(item.videoEffect,s-item.startMs,e-item.startMs)}:{})}:retimeText(item,kind,s,e);
        if(i>0)part.id=randomUUID();
        if(extract&&s>=b)part=kind==='adjustment'?{...part,startMs:s-delta,endMs:e-delta}:retimeText(part,kind,s-delta,e-delta);
        return part;
      });
    });
  }
  const markers=extract?(project.markers||[]).filter(m=>m.timeMs<a||m.timeMs>=b).map(m=>({...m,timeMs:shift(m.timeMs)})):project.markers;
  return {...next,clips,titles:sliceItems(project.titles||[],'title'),captions:sliceItems(project.captions||[],'caption'),
    adjustments:sliceItems(project.adjustments||[],'adjustment'),markers,workRange:null};
}
async function placeMagneticGroup(before,after,ids,anchorId) {
  const selected=new Set(ids),moving=after.clips.filter(c=>selected.has(c.id));
  const magnetic=new Set(before.tracks.filter(t=>t.magnetic).map(t=>t.id));
  const affected=new Set([...before.clips.filter(c=>selected.has(c.id)),...moving].map(c=>c.trackId).filter(id=>magnetic.has(id)));
  if(!affected.size)return after;
  const destinations=[...new Set(moving.map(c=>c.trackId).filter(id=>magnetic.has(id)))];
  const hasHoles=destinations.some(id=>{
    const blocks=trackBlocks(moving,id);
    return blocks.some((b,i)=>i>0&&b.start>blocks[i-1].end);
  });
  if(!hasHoles) {
    try{
      const placed=magneticPlace(before,after,ids,anchorId);
      validateClipLinks(placed);
      return placed;
    } catch(e){if(!e.message.includes('borde magnético común')&&!e.message.includes('clips vinculados'))throw e;}
  }
  const retained={...after,clips:after.clips.filter(c=>!selected.has(c.id))};
  const packed=packTracks(retained,[...affected]),original=new Map(retained.clips.map(c=>[c.id,c]));
  const shifts=new Map(packed.clips.filter(c=>affected.has(c.trackId)).map(c=>[c.id,c.startMs-original.get(c.id).startMs]));
  let base=shiftLinked(retained,shifts);
  validateClipLinks(base);
  const oldAnchor=before.clips.find(c=>c.id===anchorId),anchor=moving.find(c=>c.id===anchorId);
  let desired=0;
  if(oldAnchor&&anchor&&oldAnchor.trackId===anchor.trackId&&magnetic.has(anchor.trackId)) {
    const oldRetained={...before,clips:before.clips.filter(c=>!selected.has(c.id))};
    desired=-removedIntervals(before,oldRetained,ids,anchor.trackId)
      .reduce((n,[a,b])=>n+Math.max(0,Math.min(anchor.startMs,b)-a),0);
  }
  const plan=planMagneticCuts(base,moving,destinations,desired);
  if(!plan)return {...after,clips:[...base.clips,...moving]};
  for(const event of [...plan.events].sort((a,b)=>a.at-b.at)) {
    const crossing=base.clips.filter(c=>c.trackId===event.trackId&&c.startMs<event.at&&c.startMs+duration(c)>event.at);
    const done=new Set();
    for(const clip of crossing) {
      if(done.has(clip.id))continue;
      const group=clip.linkId?base.clips.filter(c=>c.linkId===clip.linkId):[clip];
      base=await splitLinkedAt(base,clip,event.at);
      for(const c of group)done.add(c.id);
    }
  }
  const insertShifts=new Map();
  for(const c of base.clips)if(affected.has(c.trackId)) {
    const delta=plan.events.filter(e=>e.trackId===c.trackId&&e.at<=c.startMs).reduce((n,e)=>n+e.length,0);
    insertShifts.set(c.id,delta);
  }
  base=shiftLinked(base,insertShifts);
  return {...after,clips:[...base.clips,...moving.map(c=>({...c,startMs:c.startMs+plan.delta}))]};
}
async function trimProject(input,c) {
  const original=input.clips.find(x=>x.id===c.clipId),medium=input.media.find(m=>m.id===original?.mediaId);
  if(!original||!medium||![c.inMs,c.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||
    c.outMs<=c.inMs||c.outMs>medium.durationMs||(c.startMs!=null&&(!Number.isSafeInteger(c.startMs)||c.startMs<0)))
    throw Error('Recorte inválido');
  const next=await runEngine({type:'trim',clipId:c.clipId,inMs:c.inMs,outMs:c.outMs},input);
  const trimmed=next.clips.find(x=>x.id===c.clipId);
  if(original.speedCurve)trimmed.speedCurve=sliceCurve(original,c.inMs-original.inMs,c.outMs-original.inMs);
  const len=duration(trimmed),a=sourceToTime(original,c.inMs-original.inMs),b=sourceToTime(original,c.outMs-original.inMs);
  if(original.clipMotion)trimmed.clipMotion=sliceClipMotion(original.clipMotion,duration(original),a,len);
  if(original.loopMotion)trimmed.loopMotion=shiftLoopMotion(original.loopMotion,a);
  if(c.startMs!=null)trimmed.startMs=c.startMs;
  if(original.keyframes?.length)trimmed.keyframes=[...new Map(sliceFrames(original.keyframes,a,b,original.rotation).map(k=>{
    const timeMs=Math.max(0,Math.min(len,Math.round(k.timeMs)));return [timeMs,{...k,timeMs}];
  })).values()];
  for(const key of ['volumeKeyframes','duckKeyframes'])if(original[key]?.length)trimmed[key]=sliceVolume(original,a,b,key);
  if(original.opacityKeyframes?.length)trimmed.opacityKeyframes=[...new Map(sliceOpacity(original,a,b).map(k=>{const timeMs=Math.min(len,k.timeMs);return [timeMs,{...k,timeMs}];})).values()];
  if(original.cropFrames?.length)trimmed.cropFrames=sliceCrop(original,a,b);
  if(original.maskKeyframes?.length)trimmed.maskKeyframes=sliceMaskKeys(original,Math.round(a),Math.round(b));
  if(original.maskBoundsKeys?.length)trimmed.maskBoundsKeys=sliceBounds(original,Math.round(a),Math.round(b));
  if(original.extraMasks?.length)trimmed.extraMasks=sliceExtraMasks(original.extraMasks,Math.round(a),Math.round(b));
  if(original.audioMixKeys?.length)trimmed.audioMixKeys=sliceAudioMixKeys(original,Math.round(a),Math.round(b));
  if(original.layerEffectKeys?.length)trimmed.layerEffectKeys=sliceLayerEffectKeys(original,Math.round(a),Math.round(b));
  if(original.colorKeys?.length)trimmed.colorKeys=sliceGradeKeys(original,Math.round(a),Math.round(b));
  if(original.curveKeys?.length)trimmed.curveKeys=sliceCurveKeys(original,Math.round(a),Math.round(b));
  if(original.lutStrengthKeys?.length)trimmed.lutStrengthKeys=sliceLutKeys(original,Math.round(a),Math.round(b));
  if(original.hslKeys?.length)trimmed.hslKeys=sliceHslKeys(original,Math.round(a),Math.round(b));
  trimmed.fadeInMs=Math.min(original.fadeInMs||0,len);
  trimmed.fadeOutMs=Math.min(original.fadeOutMs||0,len-trimmed.fadeInMs);
  trimmed.audioTailMs=Math.min(original.audioTailMs||0,len-trimmed.fadeInMs);
  return next;
}
async function command(c) {
  if(c?.type==='restoreRecovery') {
    if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
    const restored=await recovery.read(c.id);
    return command({type:'openProject',project:restored,expectedRevision:c.expectedRevision});
  }
  return serial(async()=>{
    if(!c || typeof c.type!=='string') throw Error('Comando inválido');
    if(c.expectedRevision!=null && c.expectedRevision!==project.revision) throw Error('Conflicto de revisión. Recarga el proyecto.');
    if(c.type==='openLibraryProject') {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const stored=c.id===project.projectId?project:await projectLibrary.read(c.id);
      c={type:'openProject',project:stored,expectedRevision:c.expectedRevision};
    }
    if(c.type==='importLibraryTimeline') {
      if(!Number.isSafeInteger(c.expectedRevision)||!validProjectId(c.id)||c.id===project.projectId)
        throw Error('Proyecto o revisión inválidos');
      const stored=await projectLibrary.read(c.id),mediaRoot=await fsp.realpath(mediaDir),media=[];
      for(const m of stored.media)media.push(await resolveProjectMedia(mediaRoot,m,probe));
      const source={...stored,media};
      const next=importProjectTimeline(project,source,{startMs:c.startMs,allowCanvasMismatch:c.allowCanvasMismatch??false});
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='applyBeatMontage') {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const {sources}=validateMontageSources(project,c.config);
      if(sources.some(m=>!fs.existsSync(m.path)))throw Error('Hay medios visuales sin conexión');
      const plan=planBeatMontage(project,c.config);
      const track={id:randomUUID(),kind:'video',name:'Montaje al ritmo'};
      const clips=plan.shots.map(s=>({id:randomUUID(),mediaId:s.mediaId,trackId:track.id,startMs:s.startMs,
        inMs:s.inMs,outMs:s.outMs,muted:true}));
      return save({...project,revision:project.revision+1,tracks:[...project.tracks,track],clips:[...project.clips,...clips]});
    }
    if(c.type==='recoveryCheckpoint') {
      if(!Number.isSafeInteger(c.expectedRevision)||typeof c.label!=='string'||!c.label.trim()||c.label.trim().length>80)throw Error('Nombre o revisión inválidos');
      await recovery.save(project,{label:c.label.trim(),pinned:true});return project;
    }
    if(['renameLibraryProject','duplicateLibraryProject','deleteLibraryProject'].includes(c.type)) {
      if(!Number.isSafeInteger(c.expectedRevision)||!validProjectId(c.id))throw Error('Proyecto o revisión inválidos');
      if(c.type==='deleteLibraryProject') {
        if(c.id===project.projectId)throw Error('No se puede eliminar el proyecto activo');
        await projectLibrary.remove(c.id);
        for(const stack of [history,future])for(let i=stack.length-1;i>=0;i--)if(stack[i].projectId===c.id)stack.splice(i,1);
        return project;
      }
      if(!validProjectName(c.name))throw Error('Nombre de proyecto inválido');
      const source=c.id===project.projectId?project:await projectLibrary.read(c.id);
      if(c.type==='duplicateLibraryProject') {
        await projectLibrary.put({...source,projectId:randomUUID(),projectName:c.name.trim(),revision:0});return project;
      }
      if(c.id!==project.projectId){await projectLibrary.put({...source,projectName:c.name.trim()});return project;}
      return save({...project,projectName:c.name.trim(),revision:project.revision+1});
    }
    if(c.type==='deleteRecovery') {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      if(!(await recovery.list()).some(m=>m.id===c.id))throw Error('Punto de recuperación no encontrado');
      await recovery.remove(c.id);return project;
    }
    if(c.type==='undo') {if(!history.length) throw Error('No hay cambios para deshacer'); const prev=history.at(-1),current=project;
      const saved=await save({...prev,revision:project.revision+1},false,true);history.pop();future.push(current);return saved;}
    if(c.type==='redo') {if(!future.length) throw Error('No hay cambios para rehacer'); const next=future.at(-1),current=project;
      const saved=await save({...next,revision:project.revision+1},false,true);future.pop();history.push(current);return saved;}
    if(c.type==='setWorkRange') {
      if(c.range!=null&&!validWorkRange(c.range,timelineExtent(project)))throw Error('Rango de trabajo inválido');
      return save({...project,revision:project.revision+1,workRange:c.range?{startMs:c.range.startMs,endMs:c.range.endMs}:null});
    }
    if(c.type==='syncAudio') {
      const next=await syncClipsByAudio(project,c.clipIds);
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='multicamCut') {
      const plan=planMulticam(project,c.clipIds,c.cuts,c.audioClipId??null);
      let next=project;
      async function makePart(part) {
        const original=project.clips.find(x=>x.id===part.clipId),id=randomUUID();
        next={...next,clips:[...next.clips,{...structuredClone(original),id}]};
        if(part.inMs!==original.inMs||part.outMs!==original.outMs)
          next=await trimProject(next,{clipId:id,inMs:part.inMs,outMs:part.outMs,startMs:part.startMs});
        else next={...next,clips:next.clips.map(x=>x.id===id?{...x,startMs:part.startMs}:x)};
        return id;
      }
      for(const part of plan.outside)await makePart(part);
      for(const part of plan.video) {
        const id=await makePart(part);
        next={...next,clips:next.clips.map(x=>x.id===id?{...x,trackId:plan.target,muted:true}:x)};
      }
      if(plan.audio) {
        const id=await makePart(plan.audio),source=next.clips.find(x=>x.id===id);
        const originalTrack=project.tracks.find(t=>t.id===source.trackId);
        const track={id:randomUUID(),kind:'audio',name:'Audio multicámara',...(originalTrack.audio?{audio:structuredClone(originalTrack.audio)}:{})};
        const s=clipDefaults(source),medium=project.media.find(m=>m.id===source.mediaId);
        const audio={id,mediaId:source.mediaId,trackId:track.id,startMs:source.startMs,inMs:source.inMs,outMs:source.outMs,
          label:'Audio · '+medium.name,speedPct:s.speedPct,speedCurve:s.speedCurve,volumePct:s.volumePct,gainDb:s.gainDb,
          audioMix:s.audioMix,audioMixKeys:s.audioMixKeys,audioEcho:s.audioEcho,pitchSemitones:s.pitchSemitones,noiseReduction:s.noiseReduction,fadeInMs:0,fadeOutMs:0,audioTailMs:0,
          audioFadeInCurve:s.audioFadeInCurve,audioFadeOutCurve:s.audioFadeOutCurve,muted:false,
          volumeKeyframes:source.volumeKeyframes||[],duckKeyframes:source.duckKeyframes||[]};
        next={...next,tracks:[...next.tracks,track],clips:next.clips.map(x=>x.id===id?audio:x)};
      }
      return save({...next,revision:project.revision+1,clips:next.clips.filter(x=>!c.clipIds.includes(x.id))});
    }
    if(c.type==='unpackCompound') {
      const wrapper=project.clips.find(x=>x.id===c.clipId);
      if(!wrapper)throw Error('Clip compuesto no encontrado');
      const restored=unpackCompound(project,wrapper,randomUUID);
      return save({...project,revision:project.revision+1,clips:[...project.clips.filter(x=>x.id!==wrapper.id),...restored]});
    }
    if(c.type==='removeTimelineRange') {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const next=await removeTimelineRange(c.range||project.workRange,c.mode);
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='pasteClips') {
      const snapshot=clipboards.get(c.clipboardId);if(!snapshot)throw Error('El portapapeles ya no está disponible');
      const copies=planClipPaste(project,snapshot,c,randomUUID);
      for(const clip of copies) {
        const medium=project.media.find(m=>m.id===clip.mediaId),track=project.tracks.find(t=>t.id===clip.trackId);
        if(!medium||!track||(track.kind==='video'?!medium.hasVideo:!medium.hasAudio)||clip.outMs>medium.durationMs||
          !validSettings(clipDefaults(clip),duration(clip)))throw Error('El medio o los ajustes del clip ya no son válidos');
        if(!track.magnetic&&project.clips.some(x=>x.trackId===track.id&&x.startMs<clip.startMs+duration(clip)&&x.startMs+duration(x)>clip.startMs))
          throw Error('El destino está ocupado. Elige un espacio libre o una pista magnética.');
      }
      let next=project;
      for(const clip of copies)next=await runEngine({type:'addClip',clip},next);
      next=await placeMagneticGroup(project,next,copies.map(x=>x.id),copies[snapshot.clips.findIndex(x=>x.id===snapshot.anchorId)].id);
      return save({...next,revision:project.revision+1});
    }
    if(['textTiming','splitText','duplicateText'].includes(c.type)) {
      if(!['title','caption'].includes(c.kind))throw Error('Tipo de texto inválido');
      const key=c.kind==='title'?'titles':'captions',items=project[key]||[],item=items.find(t=>t.id===c.id);
      if(!item)throw Error('Texto no encontrado');
      let next;
      if(c.type==='textTiming')next=items.map(t=>t.id===item.id?retimeText(t,c.kind,c.startMs,c.endMs):t);
      else {
        const id=c.newId??randomUUID();if(typeof id!=='string'||!id||items.some(t=>t.id===id))throw Error('Identificador de texto inválido');
        if(c.type==='splitText') {
          if(!Number.isSafeInteger(c.atMs)||c.atMs<=item.startMs||c.atMs>=item.endMs)throw Error('El cursor debe estar dentro del texto');
          const left=retimeText(item,c.kind,item.startMs,c.atMs),right={...retimeText(item,c.kind,c.atMs,item.endMs),id};
          next=items.flatMap(t=>t.id===item.id?[left,right]:[t]);
        } else {
          const start=c.startMs??item.endMs;
          if(!Number.isSafeInteger(start)||start<0)throw Error('Posición de texto inválida');
          next=[...items,{...retimeText(item,c.kind,start,start+item.endMs-item.startMs),id}];
        }
      }
      if(c.kind==='title'&&next.some(t=>!validTitle(t)))throw Error('Título inválido');
      return save({...project,revision:project.revision+1,[key]:next});
    }
    if(c.type==='pasteAttributes') {
      const kindsFor=clip=>clipKinds(clip,project.tracks.find(t=>t.id===clip.trackId),project.media.find(m=>m.id===clip.mediaId));
      if(!Array.isArray(c.clipIds)||!c.clipIds.length||c.clipIds.length>500||new Set(c.clipIds).size!==c.clipIds.length||
        c.clipIds.some(id=>typeof id!=='string'||!project.clips.some(x=>x.id===id))||((c.sourceClipId!=null)===(c.clipboard!=null)))throw Error('Selección de atributos inválida');
      let clipboard=c.clipboard;
      if(c.sourceClipId!=null){
        const source=project.clips.find(x=>x.id===c.sourceClipId);
        if(!source||c.clipIds.includes(source.id))throw Error('Clip de origen inválido');
        clipboard=copyAttributes(source,kindsFor(source));
      }
      if(!validClipboard(clipboard))throw Error('Portapapeles de atributos inválido');
      const changes=new Map();
      for(const id of c.clipIds){
        const clip=project.clips.find(x=>x.id===id),next=pasteAttributes(clip,kindsFor(clip),clipboard,c.groups);
        if(!next)continue;
        if(!validSettings(clipDefaults(next),duration(next))||(next.keyframes!=null&&!validFrames(next.keyframes,duration(next)))||
          (next.cropFrames!=null&&!validCropFrames(next.cropFrames,duration(next)))||
          (next.volumeKeyframes!=null&&!validVolumeFrames(next.volumeKeyframes,duration(next))))throw Error('Los atributos no son válidos para el clip '+id);
        changes.set(id,next);
      }
      if(!changes.size)throw Error('Ningún atributo es compatible con la selección');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>changes.get(x.id)||x)});
    }
    if(['addAdjustment','updateAdjustment','deleteAdjustment'].includes(c.type)) {
      const adjustments=project.adjustments||[];
      if(c.type==='deleteAdjustment') {
        if(!adjustments.some(a=>a.id===c.id))throw Error('Capa no encontrada');
        return save({...project,revision:project.revision+1,adjustments:adjustments.filter(a=>a.id!==c.id)});
      }
      const fields=['name','enabled','look','brightness','contrast','saturation','blur','colorCurves','censor','videoEffect','startMs','endMs','trackId'];
      if(!c.settings||typeof c.settings!=='object'||Array.isArray(c.settings)||Object.keys(c.settings).some(k=>!fields.includes(k)))
        throw Error('Ajustes de capa inválidos');
      let next=project,layer;
      if(c.type==='addAdjustment') {
        const id=c.id??randomUUID();
        if(typeof id!=='string'||!id||adjustments.some(a=>a.id===id))throw Error('Identificador de capa inválido');
        layer={...adjustmentDefaults(),...c.settings,id};
        if(!layer.trackId) {
          const track={id:randomUUID(),kind:'video',name:'Capas de ajuste',role:'adjustments'};
          next={...next,tracks:[...next.tracks,track]};layer.trackId=track.id;
        }
      } else {
        const old=adjustments.find(a=>a.id===c.id);if(!old)throw Error('Capa no encontrada');
        layer={...old,...c.settings};
      }
      return save({...next,revision:project.revision+1,adjustments:c.type==='addAdjustment'?[...adjustments,layer]:
        adjustments.map(a=>a.id===layer.id?layer:a)});
    }
    if(c.type==='linkClips'||c.type==='unlinkClips') {
      if(!Array.isArray(c.clipIds)||!c.clipIds.length||c.clipIds.length>200||
        new Set(c.clipIds).size!==c.clipIds.length||c.clipIds.some(id=>!project.clips.some(x=>x.id===id)))
        throw Error('Selección inválida');
      const ids=new Set((c.type==='unlinkClips'?linkedClips(project,c.clipIds):project.clips.filter(x=>c.clipIds.includes(x.id))).map(x=>x.id));
      if(c.type==='linkClips') {
        const group=project.clips.filter(x=>ids.has(x.id));
        if(group.length<2||group.some(x=>x.linkId)||new Set(group.map(x=>x.trackId)).size!==group.length||
          group.some(x=>x.startMs!==group[0].startMs||Math.abs(duration(x)-duration(group[0]))>2))
          throw Error('Selecciona clips alineados de pistas distintas y sin vínculos');
      }
      const linkId=c.type==='linkClips'?randomUUID():null;
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>{
        if(!ids.has(x.id))return x;
        const copy={...x};if(linkId)copy.linkId=linkId;else delete copy.linkId;return copy;
      })});
    }
    if(['move','delete','rippleDelete'].includes(c.type)) {
      const group=linkedClips(project,[c.clipId]);
      if(group.length>1) {
        const clipIds=group.map(x=>x.id);
        c=c.type==='move'?{...c,type:'moveGroup',clipIds,anchorId:c.clipId}:
          {...c,type:'deleteGroup',clipIds,ripple:c.type==='rippleDelete'};
      }
    }
    if(c.type==='split') {
      const group=linkedClips(project,[c.clipId]);
      if(group.length>1) {
        if(group.some(x=>project.tracks.find(t=>t.id===x.trackId)?.locked))throw Error('La pista está bloqueada');
        const rightLink=randomUUID();let next=project;
        for(const clip of group) {
          const id=clip.id===c.clipId?c.newId:randomUUID();
          next=await splitProject(next,clip,c.atMs,id);
          next.clips=next.clips.map(x=>x.id===clip.id?{...x,linkId:clip.linkId}:x.id===id?{...x,linkId:rightLink}:x);
        }
        return save({...next,revision:project.revision+1});
      }
    }
    if(c.type==='splitScenes') {
      const clip=project.clips.find(x=>x.id===c.clipId),times=c.times;
      const source=project.media.find(m=>m.id===clip?.mediaId),track=project.tracks.find(t=>t.id===clip?.trackId);
      if(!Number.isSafeInteger(c.expectedRevision)||!clip||track?.kind!=='video'||!source?.hasVideo||source.hasImage||!Array.isArray(times)||!times.length||times.length>200||
        times.some((t,i)=>!Number.isSafeInteger(t)||t<=clip.startMs||t>=clip.startMs+duration(clip)||(i>0&&t<=times[i-1])))
        throw Error('Cortes de escena inválidos');
      const group=linkedClips(project,[clip.id]);
      if(group.some(x=>project.tracks.find(t=>t.id===x.trackId)?.locked))throw Error('La pista está bloqueada');
      let next=project,current=clip;
      for(const at of times) {
        const ids=new Set(next.clips.map(x=>x.id)),trackId=current.trackId;
        next=await splitLinkedAt(next,current,at);
        current=next.clips.find(x=>!ids.has(x.id)&&x.trackId===trackId&&x.startMs===at);
        if(!current)throw Error('No se pudo dividir la escena');
      }
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='applySplitLayout') {
      const layout=splitLayouts[c.layout],ids=c.clipIds,gap=c.gap??0;
      if(!Number.isSafeInteger(c.expectedRevision)||!layout||!Array.isArray(ids)||ids.length!==layout.cells.length||
        new Set(ids).size!==ids.length||c.replace!==true||!Number.isInteger(gap)||gap<0||gap>5)
        throw Error('Diseño de pantalla inválido');
      const clips=ids.map(id=>project.clips.find(x=>x.id===id));
      const tracks=clips.map(x=>project.tracks.find(t=>t.id===x?.trackId));
      if(clips.some((x,i)=>!x||tracks[i]?.kind!=='video'||tracks[i].locked||tracks[i].hidden||
        !project.media.find(m=>m.id===x.mediaId)?.hasVideo||x.subjectLink)||
        new Set(tracks.map(t=>t.id)).size!==tracks.length||
        Math.max(...clips.map(x=>x.startMs))>=Math.min(...clips.map(x=>x.startMs+duration(x))))
        throw Error('Selecciona clips de video superpuestos en pistas distintas y desbloqueadas');
      const settings=new Map(ids.map((id,i)=>[id,layoutSettings(c.layout,i,gap)]));
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>settings.has(x.id)?{...x,...settings.get(x.id)}:x)});
    }
    if(c.type==='slide') {
      const plan=planSlide(project,c.leftClipId,c.clipId,c.rightClipId,c.offsetMs);
      if(!c.offsetMs)return project;
      let next=project;
      for(const edit of plan.edits)next=await trimProject(next,edit);
      next={...next,clips:next.clips.map(x=>plan.moves.has(x.id)?{...x,startMs:x.startMs+plan.moves.get(x.id)}:x)};
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='rippleTrim') {
      const plan=planRippleTrim(project,c.clipId,c.side,c.offsetMs,c.scope);
      if(!plan.delta)return project;
      let next=project;
      for(const edit of plan.edits)next=await trimProject(next,edit);
      next={...next,clips:next.clips.map(x=>plan.moved.has(x.id)?{...x,startMs:x.startMs+plan.moved.get(x.id)}:x)};
      if(c.scope==='all'){
        const {boundary,delta}=plan,moveText=(item,kind)=>{
          const start=item.startMs>=boundary?item.startMs+delta:item.startMs;
          const end=item.endMs>boundary||item.startMs>=boundary?item.endMs+delta:item.endMs;
          return start===item.startMs&&end===item.endMs?item:retimeText(item,kind,start,end);
        };
        next={...next,titles:(next.titles||[]).map(x=>moveText(x,'title')),captions:(next.captions||[]).map(x=>moveText(x,'caption')),
          adjustments:(next.adjustments||[]).map(x=>x.startMs>=boundary?{...x,startMs:x.startMs+delta,endMs:x.endMs+delta}:x),
          markers:(next.markers||[]).map(x=>({...x,timeMs:rippleTime(x.timeMs,boundary,delta)})),
          workRange:next.workRange?{startMs:rippleTime(next.workRange.startMs,boundary,delta),endMs:rippleTime(next.workRange.endMs,boundary,delta)}:null};
      }
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='roll') {
      const plan=planRoll(project,c.leftClipId,c.rightClipId,c.offsetMs);
      if(!c.offsetMs)return project;
      let next=project;
      for(const edit of plan.edits)next=await trimProject(next,edit);
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='trim') {
      const group=linkedClips(project,[c.clipId]),anchor=project.clips.find(x=>x.id===c.clipId);
      if(group.length>1&&group.some(x=>project.tracks.find(t=>t.id===x.trackId)?.locked))throw Error('La pista está bloqueada');
      let next=await trimProject(project,c);
      if(group.length>1) {
        const trimmed=next.clips.find(x=>x.id===anchor.id),start=trimmed.startMs,end=start+duration(trimmed);
        for(const clip of group.filter(x=>x.id!==anchor.id)) {
          const inMs=clip.inMs+Math.round(timeToSource(clip,start-clip.startMs));
          const outMs=clip.inMs+Math.round(timeToSource(clip,end-clip.startMs));
          next=await trimProject(next,{clipId:clip.id,inMs,outMs,startMs:start});
        }
      }
      for(const clip of group)next=magneticTrim(project,next,clip.id);
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='setCanvasGuides') {
      if(!c.guides||typeof c.guides!=='object'||Array.isArray(c.guides))throw Error('Guías del lienzo inválidas');
      const guides={...defaultCanvasGuides(),...project.canvasGuides,...c.guides};
      if(!validCanvasGuides(guides))throw Error('Guías del lienzo inválidas');
      return save({...project,canvasGuides:guides,revision:project.revision+1});
    }
    if(c.type==='setTimebase') {
      if(!validTimebase(c.frameRate,c.timecodeMode))throw Error('Frecuencia o código de tiempo inválidos');
      return save({...project,frameRate:c.frameRate,timecodeMode:c.timecodeMode??'nonDrop',revision:project.revision+1});
    }
    if(c.type==='setCanvas') {
      const size=c.canvasSize??project.canvasSize;
      if((!Object.hasOwn(canvases,c.canvas)&&c.canvas!=='custom')||(c.canvas==='custom'&&!validCanvasSize(size))||
        (c.canvasSize!=null&&!validCanvasSize(c.canvasSize)))throw Error('Formato inválido. Usa dimensiones pares entre 160 y 7680 y una proporción entre 1:4 y 4:1.');
      return save({...project,canvas:c.canvas,...(size?{canvasSize:size}:{}),revision:project.revision+1});
    }
    if(c.type==='marker'||c.type==='updateMarker') {
      const end=timelineExtent(project);
      if(!Number.isSafeInteger(c.timeMs)||c.timeMs<0||c.timeMs>end||typeof c.label!=='string'||c.label.length>80)throw Error('Marcador inválido');
      const markers=project.markers||[];
      if(c.type==='updateMarker'&&!markers.some(m=>m.id===c.id))throw Error('Marcador no encontrado');
      const m={id:c.type==='marker'?randomUUID():c.id,timeMs:c.timeMs,label:c.label};
      return save({...project,revision:project.revision+1,markers:(c.type==='marker'?[...markers,m]:markers.map(x=>x.id===m.id?m:x)).sort((a,b)=>a.timeMs-b.timeMs)});
    }
    if(c.type==='addBeatMarkers') {
      const times=c.times,end=timelineExtent(project),markers=project.markers||[];
      if(!Number.isSafeInteger(c.expectedRevision)||!Array.isArray(times)||!times.length||times.length>1000||
        times.some((t,i)=>!Number.isSafeInteger(t)||t<0||t>end||(i&&t<=times[i-1]))||markers.length+times.length>5000)
        throw Error('Tiempos de ritmo inválidos');
      const added=[];
      for(const timeMs of times)if(!markers.some(m=>Math.abs(m.timeMs-timeMs)<=40)&&
        (!added.length||timeMs-added.at(-1).timeMs>40))
        added.push({id:randomUUID(),timeMs,label:'Ritmo '+(added.length+1)});
      if(!added.length)return project;
      return save({...project,revision:project.revision+1,markers:[...markers,...added].sort((a,b)=>a.timeMs-b.timeMs)});
    }
    if(['saveTextStyle','renameTextStyle','deleteTextStyle','applyTextStyle'].includes(c.type)) {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const styles=project.textStyles||[];
      if(c.type==='saveTextStyle') {
        const items=c.kind==='title'?project.titles:c.kind==='caption'?project.captions:null;
        const item=items?.find(x=>x.id===c.sourceId),name=typeof c.name==='string'?c.name.trim():'';
        if(!item||!name||name.length>80||styles.length>=100)throw Error('Estilo o texto de origen inválido');
        const style={id:randomUUID(),name,...textStyleFromItem(c.kind,item)};
        if(!validTextStyles([...styles,style]))throw Error('Estilo inválido');
        return save({...project,revision:project.revision+1,textStyles:[...styles,style]});
      }
      if(c.type==='renameTextStyle'||c.type==='deleteTextStyle') {
        if(!styles.some(s=>s.id===c.id))throw Error('Estilo personalizado no encontrado');
        const name=typeof c.name==='string'?c.name.trim():'';
        const next=c.type==='deleteTextStyle'?styles.filter(s=>s.id!==c.id):styles.map(s=>s.id===c.id?{...s,name}:s);
        if(!validTextStyles(next))throw Error('Nombre de estilo inválido');
        return save({...project,revision:project.revision+1,textStyles:next});
      }
      const key=c.kind==='title'?'titles':c.kind==='caption'?'captions':null,ids=c.ids;
      const style=[...builtinTextStyles,...styles].find(s=>s.id===c.styleId);
      if(!key||!style||(style.kind!=='both'&&style.kind!==c.kind)||!Array.isArray(ids)||!ids.length||ids.length>5000||
        new Set(ids).size!==ids.length||ids.some(id=>!(project[key]||[]).some(x=>x.id===id)))
        throw Error('Selección o estilo inválidos');
      const selected=new Set(ids);
      return save({...project,revision:project.revision+1,[key]:(project[key]||[]).map(x=>selected.has(x.id)?applyTextStyle(c.kind,x,style):x)});
    }
    if(c.type==='deleteMarker')return save({...project,revision:project.revision+1,markers:(project.markers||[]).filter(m=>m.id!==c.id)});
    if(c.type==='importColorLut') {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const luts=project.colorLuts||[];if(luts.length>=8)throw Error('Se admiten hasta 8 LUT importadas por proyecto');
      const lut=parseCube(c.cube,{id:randomUUID(),name:c.name});
      return save({...project,revision:project.revision+1,colorLuts:[...luts,lut]});
    }
    if(c.type==='deleteColorLut') {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const luts=project.colorLuts||[];
      if(!luts.some(l=>l.id===c.id)||project.clips.some(x=>x.lutId===c.id))throw Error('LUT inexistente o en uso');
      return save({...project,revision:project.revision+1,colorLuts:luts.filter(l=>l.id!==c.id)});
    }
    if(['saveTitleTemplate','deleteTitleTemplate','applyTitleTemplate'].includes(c.type)) {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const custom=project.titleTemplates||[];
      if(c.type==='saveTitleTemplate') {
        if(custom.length>=30||!resolveTitleTemplate(c.templateId,custom)||typeof c.name!=='string'||
          !c.name.trim()||c.name.trim().length>80||!validTemplateSettings(c.settings))throw Error('Plantilla inválida o biblioteca llena');
        const baseId=resolveTitleTemplate(c.templateId,custom).baseId;
        return save({...project,revision:project.revision+1,titleTemplates:[...custom,
          {id:randomUUID(),name:c.name.trim(),baseId,settings:c.settings}]});
      }
      if(c.type==='deleteTitleTemplate') {
        if(!custom.some(t=>t.id===c.id))throw Error('Plantilla personal inexistente');
        return save({...project,revision:project.revision+1,titleTemplates:custom.filter(t=>t.id!==c.id)});
      }
      const template=resolveTitleTemplate(c.templateId,custom);
      const layers=buildTitleTemplate(c.templateId,custom,c.settings??template?.settings,c.startMs);
      if(!layers?.length||layers.some(t=>!validTitle(t)))throw Error('No se pudo crear el título de plantilla');
      return save({...project,revision:project.revision+1,titles:[...(project.titles||[]),...layers.map(t=>({...t,id:randomUUID()}))]});
    }
    if(c.type==='newProject') {
      if(c.name!=null&&!validProjectName(c.name))throw Error('Nombre de proyecto inválido');
      return save({...initial(),...(c.name!=null?{projectName:c.name.trim()}:{}),revision:project.revision+1},true,true);
    }
    if(c.type==='addSticker') {
      const sticker=stickers.find(s=>s.id===c.stickerId),startMs=c.startMs??0,len=c.durationMs??3000;
      const scale=c.scale??.3,x=c.x??0,y=c.y??0;
      if(!sticker||!Number.isSafeInteger(startMs)||startMs<0||!Number.isSafeInteger(len)||len<100||len>60000||
        !Number.isFinite(scale)||scale<.1||scale>4||!Number.isFinite(x)||Math.abs(x)>2||!Number.isFinite(y)||Math.abs(y)>2||!validLoopMotion(c.loopMotion))throw Error('Gráfico inválido');
      let medium=project.media.find(m=>m.builtinSticker===sticker.id),next=project;
      if(!medium) {
        const id=randomUUID(),file=path.join(mediaDir,id+'.png');
        await fsp.copyFile(path.join(root,'assets','stickers',sticker.id+'.png'),file);
        medium={id,name:sticker.name,path:file,...await probe(file),sha256:await hashFile(file),builtinSticker:sticker.id,derivedFrom:'builtin'};
        next={...next,media:[...next.media,medium]};
      }
      let track=next.tracks.find(t=>t.role==='stickers');
      if(!track) {
        track={id:randomUUID(),kind:'video',name:'Gráficos',role:'stickers'};
        next={...next,tracks:[...next.tracks,track]};
      }
      const clip={id:randomUUID(),mediaId:medium.id,trackId:track.id,startMs,inMs:0,outMs:len,keyframes:[{timeMs:0,scale,x,y}],...(c.loopMotion?{loopMotion:c.loopMotion}:{})};
      next=await runEngine({type:'addClip',clip},next);
      return save({...magneticPlace(project,next,[clip.id],clip.id),revision:project.revision+1});
    }
    if(c.type==='openProject') {
      const p=c.project;
      if(!p||p.version!==1||!validWebVttBlocks(p.webvttBlocks)||!Array.isArray(p.media)||!Array.isArray(p.tracks)||!Array.isArray(p.clips)||!Array.isArray(p.captions)||
        (p.textStyles!=null&&!validTextStyles(p.textStyles))) throw Error('Proyecto inválido');
      const mediaRoot=await fsp.realpath(mediaDir);
      const media=[];
      for(const m of p.media) {
        if(!m||typeof m.id!=='string'||typeof m.path!=='string')throw Error('Medio inválido');
        media.push(await resolveProjectMedia(mediaRoot,m,probe));
      }
      if(p.tracks.some(t=>!t||typeof t.id!=='string'||!['video','audio'].includes(t.kind)||(t.audio!=null&&!validTrackAudio(t.audio)))||
        p.clips.some(x=>!x||typeof x.id!=='string'||!p.tracks.some(t=>t.id===x.trackId)||!media.some(m=>m.id===x.mediaId&&x.outMs<=m.durationMs)||![x.startMs,x.inMs,x.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||x.outMs<=x.inMs)||
        p.clips.some(x=>!validSettings(clipDefaults(x),duration(x))||(x.keyframes!=null&&!validFrames(x.keyframes,duration(x)))||(x.cropFrames!=null&&!validCropFrames(x.cropFrames,duration(x)))||(x.trackingAnchors!=null&&!validTrackingAnchors(x.trackingAnchors,0,media.find(m=>m.id===x.mediaId)?.durationMs??0))||(x.trackingFrames!=null&&!validTrackingFrames(x.trackingFrames,media.find(m=>m.id===x.mediaId)?.durationMs??0))||['volumeKeyframes','duckKeyframes'].some(k=>x[k]!=null&&!validVolumeFrames(x[k],duration(x))))||
        !validCanvasProject(p)||!validMediaLibrary({...p,media})||(p.sourceRanges!=null&&!validSourceRanges(p.sourceRanges,media))||
        (p.workRange!=null&&!validWorkRange(p.workRange,timelineExtent(p)))||
        (p.titles!=null&&(!Array.isArray(p.titles)||p.titles.some(t=>typeof t.id!=='string'||!validTitle(t))))||
        (p.markers!=null&&(!Array.isArray(p.markers)||p.markers.some(m=>!m||typeof m.id!=='string'||!Number.isSafeInteger(m.timeMs)||m.timeMs<0||typeof m.label!=='string'||m.label.length>80)))||
        p.captions.some(x=>!x||typeof x.text!=='string'||!validTypography(x.typography)||!validTitleMotion(x.motion)||!validMotionRange(x.motionRange,x)||!validTextReveal(x.reveal,x.text)||!validMotionRange(x.revealRange,x)||!Number.isSafeInteger(x.startMs)||!Number.isSafeInteger(x.endMs)||x.startMs<0||x.endMs<=x.startMs||!validWordHighlight(x.wordHighlight,x.text,x.endMs-x.startMs)||!validWebVttMetadata(x.webvtt)))throw Error('Estructura de proyecto inválida');
      const opened=await save({...p,projectId:validProjectId(p.projectId)?p.projectId:randomUUID(),media,revision:project.revision+1},true,true);clipboards.clear();return opened;
    }
    if(c.type==='addTrack') {
      if(!['video','audio'].includes(c.kind)) throw Error('Tipo de pista inválido');
      const count=project.tracks.filter(t=>t.kind===c.kind).length+1;
      return save({...project,revision:project.revision+1,tracks:[...project.tracks,{id:randomUUID(),kind:c.kind,name:String(c.name||((c.kind==='video'?'Video':'Audio')+' '+count)).slice(0,80)}]});
    }
    if(['mediaBinAdd','mediaBinUpdate','mediaBinDelete'].includes(c.type)) {
      const bins=project.mediaBins||[];let next;
      if(c.type==='mediaBinAdd') {
        const id=c.id??randomUUID();if(typeof id!=='string'||!id||bins.some(b=>b.id===id))throw Error('Carpeta inválida');
        next=[...bins,{id,name:c.name,parentId:c.parentId??null}];
      } else {
        if(!bins.some(b=>b.id===c.id))throw Error('Carpeta no encontrada');
        if(c.type==='mediaBinDelete') {
          if(bins.some(b=>b.parentId===c.id)||project.media.some(m=>m.binId===c.id))throw Error('La carpeta debe estar vacía');
          next=bins.filter(b=>b.id!==c.id);
        } else {
          if(!c.settings||Object.keys(c.settings).some(k=>!['name','parentId'].includes(k)))throw Error('Carpeta inválida');
          next=bins.map(b=>b.id===c.id?{...b,...c.settings}:b);
        }
      }
      if(!validMediaBins(next))throw Error('Nombre, ubicación o profundidad de carpeta inválidos');
      return save({...project,mediaBins:next,revision:project.revision+1});
    }
    if(c.type==='setMediaInfo') {
      if(!Array.isArray(c.mediaIds)||!c.mediaIds.length||c.mediaIds.length>500||new Set(c.mediaIds).size!==c.mediaIds.length||
        c.mediaIds.some(id=>!project.media.some(m=>m.id===id&&!m.derivedFrom))||!c.settings||Array.isArray(c.settings)||
        !validMediaInfo(c.settings,project.mediaBins||[])||('name' in c.settings&&(c.mediaIds.length!==1||c.settings.name==null)))throw Error('Información de medios inválida');
      const ids=new Set(c.mediaIds);
      return save({...project,media:project.media.map(m=>ids.has(m.id)?{...m,...c.settings}:m),revision:project.revision+1});
    }
    if(c.type==='removeMedia') {
      const removed=mediaRemovalSet(project,c.mediaIds),sourceRanges={...project.sourceRanges};
      for(const id of removed)delete sourceRanges[id];
      // Keep the local files for undo and existing project history.
      return save({...project,media:project.media.filter(m=>!removed.has(m.id)),sourceRanges,revision:project.revision+1});
    }
    if(c.type==='checkMedia') {
      const media=[];
      for(const m of project.media) {
        let offline=!fs.existsSync(m.path);
        if(!offline&&m.sha256) {try{offline=await hashFile(m.path)!==m.sha256;}catch{offline=true;}}
        media.push({...m,offline});
      }
      if(media.every((m,i)=>m.offline===project.media[i].offline))return project;
      return save({...project,media,revision:project.revision+1});
    }
    if(c.type==='setTrack') {
      const track=project.tracks.find(t=>t.id===c.trackId);
      if(!track||typeof c.muted!=='boolean'||typeof c.hidden!=='boolean'||(c.locked!=null&&typeof c.locked!=='boolean')||(c.ripple!=null&&typeof c.ripple!=='boolean')||(c.magnetic!=null&&typeof c.magnetic!=='boolean'))throw Error('Pista inválida');
      let next={...project,revision:project.revision+1,tracks:project.tracks.map(t=>t.id===track.id?{...t,muted:c.muted,hidden:c.hidden,...(c.locked!=null?{locked:c.locked}:{}),...(c.ripple!=null?{ripple:c.ripple}:{}),...(c.magnetic!=null?{magnetic:c.magnetic}:{})}:t)};
      if(c.magnetic&&!track.magnetic)next=packTracks(next,[track.id]);
      return await save(next);
    }
    if(c.type==='setTrackAudio') {
      if(!Array.isArray(c.tracks)||!c.tracks.length||c.tracks.length>200||new Set(c.tracks.map(t=>t?.trackId)).size!==c.tracks.length)
        throw Error('Selección de pistas inválida');
      const changes=new Map();
      for(const item of c.tracks) {
        const track=project.tracks.find(t=>t.id===item?.trackId),patch=item?.audio;
        if(!track||track.role==='adjustments'||!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Pista de audio inválida');
        const audio={...trackAudio(track),...patch};if(!validTrackAudio(audio))throw Error('Mezcla de pista inválida');
        changes.set(track.id,audio);
      }
      return save({...project,revision:project.revision+1,tracks:project.tracks.map(t=>changes.has(t.id)?{...t,audio:changes.get(t.id)}:t)});
    }
    if(c.type==='setTrackOrder') {
      const tracks=validateTrackOrder(project,c.trackIds);
      return save({...project,tracks,revision:project.revision+1});
    }
    if(c.type==='moveGroup'||c.type==='deleteGroup') {
      if(!Array.isArray(c.clipIds)||!c.clipIds.length||c.clipIds.length>200||new Set(c.clipIds).size!==c.clipIds.length)throw Error('Selección inválida');
      if(c.clipIds.some(id=>!project.clips.some(x=>x.id===id)))throw Error('Selección inexistente');
      const group=linkedClips(project,c.clipIds);
      if(group.length>200)throw Error('Selección demasiado grande');
      c={...c,clipIds:group.map(x=>x.id)};
      if(group.some(x=>!x||project.tracks.find(t=>t.id===x.trackId)?.locked))throw Error('Selección inexistente o pista bloqueada');
      let targets=[];
      if(c.type==='moveGroup') {
        const anchor=group.find(x=>x.id===c.anchorId),from=project.tracks.findIndex(t=>t.id===anchor?.trackId),to=project.tracks.findIndex(t=>t.id===c.trackId);
        if(!anchor||from<0||to<0||!Number.isSafeInteger(c.startMs))throw Error('Movimiento inválido');
        const delta=c.startMs-anchor.startMs;
        targets=group.map(x=>({clipId:x.id,startMs:x.startMs+delta,
          trackId:anchor.linkId&&x.linkId===anchor.linkId?(x.id===anchor.id?c.trackId:x.trackId):
            project.tracks[project.tracks.findIndex(t=>t.id===x.trackId)+to-from]?.id}));
        if(targets.some((x,i)=>x.startMs<0||!Number.isSafeInteger(x.startMs)||!x.trackId||project.tracks.find(t=>t.id===x.trackId)?.locked||
          project.tracks.find(t=>t.id===x.trackId)?.kind!==project.tracks.find(t=>t.id===group[i].trackId)?.kind))throw Error('Movimiento fuera de pistas compatibles');
      }
      let next=project;
      for(const op of c.type==='moveGroup'?targets:group.map(x=>({clipId:x.id})))next=await runEngine({type:c.type==='moveGroup'?'move':'delete',...op},next);
      if(c.type==='deleteGroup'){
        next=rippleAfterRemoval(project,next,c.clipIds,project.tracks.filter(t=>t.ripple||(c.ripple&&group.some(x=>x.trackId===t.id))).map(t=>t.id));
        next=packTracks(next,project.tracks.filter(t=>t.magnetic&&group.some(x=>x.trackId===t.id)).map(t=>t.id));
      }else next=await placeMagneticGroup(project,next,c.clipIds,c.anchorId);
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='slip') {
      const clip=project.clips.find(x=>x.id===c.clipId),m=project.media.find(x=>x.id===clip?.mediaId),offset=c.offsetMs;
      if(!clip||!m||!Number.isSafeInteger(offset)||clip.inMs+offset<0||clip.outMs+offset>m.durationMs)throw Error('Deslizamiento fuera del origen');
      const next=await runEngine({type:'trim',clipId:clip.id,inMs:clip.inMs+offset,outMs:clip.outMs+offset});
      return save({...next,revision:project.revision+1});
    }
    if(c.type==='setSourceRange') {
      const medium=project.media.find(m=>m.id===c.mediaId);
      if(!medium||(c.range!==null&&!validSourceRange(c.range,medium)))throw Error('Rango de origen inválido');
      const sourceRanges={...project.sourceRanges};
      if(c.range===null)delete sourceRanges[c.mediaId];else sourceRanges[c.mediaId]={inMs:c.range.inMs,outMs:c.range.outMs};
      return save({...project,sourceRanges,revision:project.revision+1});
    }
    if(c.type==='insertMedia') {
      const m=project.media.find(x=>x.id===c.mediaId),track=project.tracks.find(t=>t.id===c.trackId);
      const audioTrack=c.audioTrackId==null?null:project.tracks.find(t=>t.id===c.audioTrackId);
      const {startMs,inMs,outMs,mode}=c;
      if(!m||!track||track.locked||!['insert','overwrite'].includes(mode)||![startMs,inMs,outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||
        outMs<=inMs||outMs>m.durationMs||(track.kind==='video'&&!m.hasVideo)||(track.kind==='audio'&&!m.hasAudio)||
        (c.audioTrackId!=null&&(!audioTrack||audioTrack.kind!=='audio'||audioTrack.locked||track.kind!=='video'||!m.hasAudio))||
        typeof c.clipId!=='string'||!c.clipId||project.clips.some(x=>x.id===c.clipId))throw Error('Inserción inválida');
      const end=startMs+outMs-inMs;
      const targets=new Set([track.id,...(audioTrack?[audioTrack.id]:[])]);
      const affected=project.clips.filter(x=>targets.has(x.trackId)&&x.startMs+duration(x)>startMs&&(mode==='insert'||x.startMs<end));
      for(const x of affected)if(x.linkId&&project.clips.some(y=>y.linkId===x.linkId&&!targets.has(y.trackId)))
        throw Error('Incluye todas las pistas de los clips vinculados o desvincúlalos primero');
      let next=structuredClone(project);
      for(const at of mode==='insert'?[startMs]:[startMs,end]) {
        const crossing=next.clips.filter(x=>targets.has(x.trackId)&&x.startMs<at&&x.startMs+duration(x)>at);
        const done=new Set();
        for(const clip of crossing) {
          if(done.has(clip.id))continue;
          const group=clip.linkId?next.clips.filter(x=>x.linkId===clip.linkId):[clip],pairs=[];
          for(const member of group) {
            if(!targets.has(member.trackId)||member.startMs>=at||member.startMs+duration(member)<=at)
              throw Error('No se puede dividir el grupo vinculado en este punto');
            const rightId=randomUUID();next=await splitProject(next,member,at,rightId);
            pairs.push([member.id,rightId]);done.add(member.id);
          }
          if(clip.linkId) {
            const rightLink=randomUUID(),leftIds=new Set(pairs.map(p=>p[0])),rightIds=new Set(pairs.map(p=>p[1]));
            next.clips=next.clips.map(x=>leftIds.has(x.id)?{...x,linkId:clip.linkId}:rightIds.has(x.id)?{...x,linkId:rightLink}:x);
          }
        }
      }
      if(mode==='insert')next.clips=next.clips.map(x=>targets.has(x.trackId)&&x.startMs>=startMs?{...x,startMs:x.startMs+outMs-inMs}:x);
      else next.clips=next.clips.filter(x=>!targets.has(x.trackId)||x.startMs<startMs||x.startMs>=end);
      const linkId=audioTrack?randomUUID():null;
      next=await runEngine({type:'addClip',clip:{id:c.clipId,mediaId:m.id,trackId:track.id,startMs,inMs,outMs,
        ...(linkId?{linkId,muted:true}:{})}},next);
      if(audioTrack)next=await runEngine({type:'addClip',clip:{id:randomUUID(),mediaId:m.id,trackId:audioTrack.id,startMs,inMs,outMs,linkId}},next);
      const magnetic=project.tracks.filter(t=>targets.has(t.id)&&t.magnetic).map(t=>t.id);
      if(magnetic.length)next=packTracks(next,magnetic);
      return save({...next,...(c.rememberSourceRange===true?{sourceRanges:{...next.sourceRanges,[m.id]:{inMs,outMs}}}:{}),revision:project.revision+1});
    }
    if(c.type==='split')return save({...await splitProject(project,project.clips.find(x=>x.id===c.clipId),c.atMs,c.newId),revision:project.revision+1});
    if(c.type==='clearSmoothMotion') {
      if(!project.clips.some(x=>x.id===c.clipId))throw Error('Clip no encontrado');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,smoothMotion:null}:x)});
    }
    if(c.type==='clearStabilization') {
      if(!project.clips.some(x=>x.id===c.clipId))throw Error('Clip no encontrado');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,stabilizedId:null}:x)});
    }
    if(c.type==='clearDucking') {
      if(!project.clips.some(x=>x.id===c.clipId))throw Error('Clip no encontrado');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,duckKeyframes:[]}:x)});
    }
    if(c.type==='clearReframe') {
      const clip=project.clips.find(x=>x.id===c.clipId);if(!clip)throw Error('Clip no encontrado');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,
        ...(x.trackingMode==='track'?{}:{cropFrames:[],cropX:50,cropY:50}),trackingMode:null,trackingAnchors:null,trackingFrames:null,trackingQuality:null}:x)});
    }
    if(c.type==='attachSubject') {
      const source=project.clips.find(x=>x.id===c.sourceClipId),overlay=project.clips.find(x=>x.id===c.overlayClipId);
      const srcTrack=project.tracks.findIndex(t=>t.id===source?.trackId),dstTrack=project.tracks.findIndex(t=>t.id===overlay?.trackId);
      const medium=project.media.find(m=>m.id===source?.mediaId),canvas=resolveCanvas(project);
      const offsetX=c.offsetX??0,offsetY=c.offsetY??0;
      if(!source?.trackingFrames?.length||!overlay||source.id===overlay.id||!medium||srcTrack<0||dstTrack<=srcTrack||
        project.tracks[srcTrack].kind!=='video'||project.tracks[dstTrack].kind!=='video'||project.tracks[dstTrack].locked||
        overlay.startMs<source.startMs||overlay.startMs+duration(overlay)>source.startMs+duration(source)||
        !Number.isFinite(offsetX)||Math.abs(offsetX)>1||!Number.isFinite(offsetY)||Math.abs(offsetY)>1)throw Error('Selecciona un gráfico superpuesto dentro del clip seguido');
      const keyframes=subjectOverlayFrames(source,overlay,medium,canvas,offsetX,offsetY);
      if(!validFrames(keyframes,duration(overlay)))throw Error('La trayectoria queda fuera del lienzo');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===overlay.id?{...x,keyframes,subjectLink:{sourceClipId:source.id,offsetX,offsetY}}:x)});
    }
    if(c.type==='detachSubject') {
      if(!project.clips.some(x=>x.id===c.clipId))throw Error('Clip no encontrado');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,subjectLink:null}:x)});
    }
    if(c.type==='clearReverse') {
      const clip=project.clips.find(x=>x.id===c.clipId),original=clip?.reverseSource;
      if(!original||!project.media.some(m=>m.id===original.mediaId))throw Error('El clip no está invertido');
      const inMs=Math.max(original.inMs,original.outMs-clip.outMs),outMs=Math.min(original.outMs,original.outMs-clip.inMs);
      if(outMs<=inMs)throw Error('Rango original inválido');
      const restored={...clip,mediaId:original.mediaId,inMs,outMs,stabilizedId:original.stabilizedId||null};
      delete restored.reverseSource;
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===clip.id?restored:x)});
    }
    if(c.type==='clearBackground') {
      const clip=project.clips.find(x=>x.id===c.clipId),original=clip?.backgroundSource;
      const source=project.media.find(m=>m.id===original?.mediaId);
      if(!original||!source)throw Error('El clip no tiene un fondo restaurable');
      const inMs=clip.inMs+original.offsetMs,outMs=clip.outMs+original.offsetMs;
      if(!Number.isSafeInteger(inMs)||inMs<0||outMs>source.durationMs||outMs>original.outMs)throw Error('Rango original inválido');
      if(clip.reverseSource||clip.stabilizedId)throw Error('Quita primero la inversión o estabilización');
      const restored={...clip,...(original.tracking||{}),mediaId:source.id,inMs,outMs};delete restored.backgroundSource;
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===clip.id?restored:x)});
    }
    if(c.type==='freeze') {
      const clip=project.clips.find(x=>x.id===c.clipId),track=project.tracks.find(t=>t.id===clip?.trackId);
      const source=project.media.find(m=>m.id===clip?.mediaId);
      if(!clip||track?.kind!=='video'||!source?.hasVideo||source.hasImage||!Number.isSafeInteger(c.atMs)||
        c.atMs<=clip.startMs||c.atMs>=clip.startMs+duration(clip)||!Number.isSafeInteger(c.durationMs)||c.durationMs<100||c.durationMs>10000)
        throw Error('Selecciona un punto interior del video y una duración válida');
      const offset=Math.round(timeToSource(clip,c.atMs-clip.startMs));
      if(offset<=0||offset>=clip.outMs-clip.inMs)throw Error('Fotograma fuera del origen');
      const effective=project.media.find(m=>m.id===clip.stabilizedId&&m.derivedFrom===source.id)||source;
      const mediaId=randomUUID(),file=path.join(mediaDir,mediaId+'.png'),rightId=randomUUID(),freezeId=randomUUID();
      try {
        await exec(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String((clip.inMs+offset)/1000),'-i',effective.path,'-frames:v','1','-threads','1',file],{windowsHide:true});
        const image={id:mediaId,name:source.name+' · Fotograma',path:file,...await probe(file),sha256:await hashFile(file),derivedFrom:source.id,derivedKind:'freeze'};
        let next=await runEngine({type:'split',clipId:clip.id,atMs:clip.startMs+offset,newId:rightId});
        const left=next.clips.find(x=>x.id===clip.id),right=next.clips.find(x=>x.id===rightId);
        right.startMs=c.atMs+c.durationMs;
        if(clip.speedCurve){left.speedCurve=sliceCurve(clip,0,offset);right.speedCurve=sliceCurve(clip,offset,clip.outMs-clip.inMs);}
        const cut=c.atMs-clip.startMs,len=duration(clip);
        left.fadeInMs=Math.min(clip.fadeInMs||0,duration(left));left.fadeOutMs=0;left.audioTailMs=0;
        right.fadeInMs=0;right.fadeOutMs=Math.min(clip.fadeOutMs||0,duration(right));
        right.audioTailMs=Math.min(clip.audioTailMs||0,duration(right));
        if(clip.clipMotion){left.clipMotion=sliceClipMotion(clip.clipMotion,len,0,duration(left));right.clipMotion=sliceClipMotion(clip.clipMotion,len,cut,duration(right));}
        if(clip.loopMotion)right.loopMotion=shiftLoopMotion(clip.loopMotion,cut);
        if(clip.keyframes?.length){left.keyframes=sliceFrames(clip.keyframes,0,cut,clip.rotation);right.keyframes=sliceFrames(clip.keyframes,cut,len,clip.rotation);}
        if(clip.volumeKeyframes?.length){left.volumeKeyframes=sliceVolume(clip,0,cut);right.volumeKeyframes=sliceVolume(clip,cut,len);}
        if(clip.opacityKeyframes?.length){left.opacityKeyframes=sliceOpacity(clip,0,cut);right.opacityKeyframes=sliceOpacity(clip,cut,len);}
        if(clip.duckKeyframes?.length){left.duckKeyframes=sliceVolume(clip,0,cut,'duckKeyframes');right.duckKeyframes=sliceVolume(clip,cut,len,'duckKeyframes');}
        if(clip.cropFrames?.length){left.cropFrames=sliceCrop(clip,0,cut);right.cropFrames=sliceCrop(clip,cut,len);}
        if(clip.maskKeyframes?.length){left.maskKeyframes=sliceMaskKeys(clip,0,cut);right.maskKeyframes=sliceMaskKeys(clip,cut,len);}
        if(clip.maskBoundsKeys?.length){left.maskBoundsKeys=sliceBounds(clip,0,cut);right.maskBoundsKeys=sliceBounds(clip,cut,len);}
        if(clip.extraMasks?.length){left.extraMasks=sliceExtraMasks(clip.extraMasks,0,cut);right.extraMasks=sliceExtraMasks(clip.extraMasks,cut,len);}
        if(clip.layerEffectKeys?.length){left.layerEffectKeys=sliceLayerEffectKeys(clip,0,cut);right.layerEffectKeys=sliceLayerEffectKeys(clip,cut,len);}
        if(clip.colorKeys?.length){left.colorKeys=sliceGradeKeys(clip,0,cut);right.colorKeys=sliceGradeKeys(clip,cut,len);}
        if(clip.curveKeys?.length){left.curveKeys=sliceCurveKeys(clip,0,cut);right.curveKeys=sliceCurveKeys(clip,cut,len);}
        if(clip.lutStrengthKeys?.length){left.lutStrengthKeys=sliceLutKeys(clip,0,cut);right.lutStrengthKeys=sliceLutKeys(clip,cut,len);}
        if(clip.hslKeys?.length){left.hslKeys=sliceHslKeys(clip,0,cut);right.hslKeys=sliceHslKeys(clip,cut,len);}
        next.clips=next.clips.map(x=>x.id!==left.id&&x.trackId===clip.trackId&&x.startMs>=c.atMs?{...x,startMs:x.id===rightId?x.startMs:x.startMs+c.durationMs}:x);
        next.media=[...next.media,image];
        const sampled=sampleFrame(clip.keyframes||[],cut,clip.rotation);
        const frozen={...clip,id:freezeId,mediaId,startMs:c.atMs,inMs:0,outMs:c.durationMs,speedPct:100,speedCurve:null,
          fadeInMs:0,fadeOutMs:0,audioTailMs:0,clipMotion:null,muted:true,stabilizedId:null,volumeKeyframes:[],duckKeyframes:[],
          opacityPct:opacityAt(clip,cut),opacityKeyframes:[],
          cropFrames:clip.cropFrames?.length?[{timeMs:0,...cropAt(clip,cut)}]:[],
          maskKeyframes:clip.maskKeyframes?.length?sliceMaskKeys(clip,cut,cut):[],
          maskBoundsKeys:clip.maskBoundsKeys?.length?sliceBounds(clip,cut,cut):[],
          extraMasks:sliceExtraMasks(clip.extraMasks,cut,cut),
          audioMixKeys:[],
          layerEffectKeys:clip.layerEffectKeys?.length?sliceLayerEffectKeys(clip,cut,cut):[],
          colorKeys:clip.colorKeys?.length?sliceGradeKeys(clip,cut,cut):[],
          curveKeys:clip.curveKeys?.length?sliceCurveKeys(clip,cut,cut):[],
          lutStrengthKeys:clip.lutStrengthKeys?.length?sliceLutKeys(clip,cut,cut):[],
          hslKeys:clip.hslKeys?.length?sliceHslKeys(clip,cut,cut):[],
          keyframes:sampled?[{...sampled,timeMs:0}]:[]};
        delete frozen.reverseSource;
        delete frozen.trackingAnchors;delete frozen.trackingFrames;delete frozen.trackingQuality;delete frozen.subjectLink;
        next=await runEngine({type:'addClip',clip:frozen},next);
        return save({...next,revision:project.revision+1});
      } catch(e){await fsp.rm(file,{force:true}).catch(()=>{});throw e;}
    }
    if(c.type==='title'||c.type==='updateTitle') {
      if(!validTitle(c))throw Error('Título inválido');
      const titles=project.titles||[];
      if(c.type==='updateTitle'&&!titles.some(t=>t.id===c.id))throw Error('Título no encontrado');
      const old=c.type==='updateTitle'?titles.find(x=>x.id===c.id):null;
      const motion=Object.hasOwn(c,'motion')?c.motion:old?.motion??null,animation=c.animation||'none',animationMs=c.animationMs??500;
      const reveal=Object.hasOwn(c,'reveal')?c.reveal:old?.reveal??null;
      if(!validTextReveal(reveal,c.text))throw Error('Revelado de texto inválido');
      const t={id:c.type==='title'?randomUUID():c.id,text:c.text,startMs:c.startMs,endMs:c.endMs,size:c.size,x:c.x,y:c.y,color:c.color,box:c.box,animation,animationMs,typography:c.typography??null,
        ...(reveal?{reveal}:{}),...(reveal&&old?.revealRange&&JSON.stringify(old.reveal)===JSON.stringify(reveal)?{revealRange:revealTimingRange(old,c.startMs,c.endMs)}:{}),
        ...(motion?{motion}:{}),
        ...(old?.motionRange&&old.animation===animation&&old.animationMs===animationMs&&JSON.stringify(old.motion??null)===JSON.stringify(motion)?{motionRange:titleTimingRange(old,c.startMs,c.endMs)}:{})};
      return save({...project,revision:project.revision+1,titles:c.type==='title'?[...titles,t]:titles.map(x=>x.id===t.id?t:x)});
    }
    if(c.type==='deleteTitle')return save({...project,revision:project.revision+1,titles:(project.titles||[]).filter(t=>t.id!==c.id)});
    if(c.type==='caption'||c.type==='updateCaption') {
      if(!Number.isSafeInteger(c.startMs)||!Number.isSafeInteger(c.endMs)||c.startMs<0||c.endMs<=c.startMs||typeof c.text!=='string'||c.text.length>2000) throw Error('Subtítulo inválido');
      if((c.style!=null&&!['classic','bold','highlight'].includes(c.style))||!validTypography(c.typography)||!validTitleMotion(c.motion))throw Error('Estilo inválido');
      const old=c.type==='updateCaption'?project.captions?.find(x=>x.id===c.id):null;
      const motion=Object.hasOwn(c,'motion')?c.motion:old?.motion??null;
      const reveal=Object.hasOwn(c,'reveal')?c.reveal:old?.reveal??null;
      if(!validTextReveal(reveal,c.text))throw Error('Revelado de texto inválido');
      const length=c.endMs-c.startMs;
      const highlight=Object.hasOwn(c,'wordHighlight')?c.wordHighlight:old?.wordHighlight?
        (old.text===c.text?scaleWordHighlight(old.wordHighlight,c.text,old.endMs-old.startMs,length):makeWordHighlight(c.text,length,old.wordHighlight)):null;
      if(!validWordHighlight(highlight,c.text,length)||(old?.wordHighlight&&!highlight&&!Object.hasOwn(c,'wordHighlight')))throw Error('Resaltado de palabras inválido');
      const value={id:c.type==='caption'?randomUUID():c.id,startMs:c.startMs,endMs:c.endMs,text:c.text,style:c.style||'classic',typography:c.typography??null,
        ...(reveal?{reveal}:{}),...(reveal&&old?.revealRange&&JSON.stringify(old.reveal)===JSON.stringify(reveal)?{revealRange:revealTimingRange(old,c.startMs,c.endMs)}:{}),
        ...(old?.webvtt?{webvtt:old.webvtt}:{}),
        ...(highlight?{wordHighlight:highlight}:{}),
        ...(motion?{motion}:{}),...(old?.motionRange&&JSON.stringify(old.motion??null)===JSON.stringify(motion)?{motionRange:titleTimingRange(old,c.startMs,c.endMs)}:{})};
      if(c.type==='updateCaption'&&!(project.captions||[]).some(x=>x.id===c.id)) throw Error('Subtítulo no encontrado');
      const captions=c.type==='caption'?[...(project.captions||[]),value]:project.captions.map(x=>x.id===c.id?value:x);
      return save({...project,revision:project.revision+1,captions});
    }
    if(c.type==='setCaptionWordHighlight') {
      const cap=project.captions.find(x=>x.id===c.id);
      if(!cap||!Object.hasOwn(c,'settings'))throw Error('Subtítulo inválido');
      const s=c.settings,len=cap.endMs-cap.startMs;
      if(s!==null&&(!s||typeof s!=='object'||Object.keys(s).some(k=>!['mode','color','baseColor','words'].includes(k))))throw Error('Resaltado de palabras inválido');
      const h=s===null?null:makeWordHighlight(cap.text,len,s);
      const value=h&&s.words!==undefined?{...h,words:s.words}:h;
      if(s!==null&&(!value||!validWordHighlight(value,cap.text,len)))throw Error('Resaltado de palabras inválido');
      const updated={...cap};if(value)updated.wordHighlight=value;else delete updated.wordHighlight;
      return save({...project,revision:project.revision+1,captions:project.captions.map(x=>x.id===cap.id?updated:x)});
    }
    if(c.type==='importVtt') {
      const doc=parseWebVttDocument(c.text),cues=doc.cues.map(x=>({id:randomUUID(),...x}));
      const blocks=[...new Set([...(project.webvttBlocks||[]),...doc.blocks])];
      if(!validWebVttBlocks(blocks))throw Error('Demasiados bloques WebVTT en el proyecto');
      return save({...project,revision:project.revision+1,captions:[...project.captions,...cues],...(blocks.length?{webvttBlocks:blocks}:{})});
    }
    if(c.type==='importSrt') {
      if(typeof c.text!=='string'||c.text.length>500000) throw Error('SRT inválido');
      const time=s=>{const m=/^(\d{2,}):(\d{2}):(\d{2})[,.](\d{3})$/.exec(s);if(!m||+m[2]>59||+m[3]>59)throw Error('Tiempo SRT inválido');return ((+m[1]*60 + +m[2])*60 + +m[3])*1000 + +m[4];};
      const cues=c.text.replace(/^\uFEFF/,'').replace(/\r/g,'').trim().split(/\n\s*\n/).filter(Boolean).map(part=>{
        const lines=part.split('\n');if(/^\d+$/.test(lines[0].trim()))lines.shift();
        const times=lines.shift()?.trim().split(/\s*-->\s*/);if(times?.length!==2)throw Error('SRT inválido');
        const startMs=time(times[0]),endMs=time(times[1]),text=lines.join('\n');
        if(endMs<=startMs||!text||text.length>2000)throw Error('Subtítulo inválido');
        return {id:randomUUID(),startMs,endMs,text};
      });
      if(!cues.length)throw Error('SRT vacío');
      return save({...project,revision:project.revision+1,captions:[...(project.captions||[]),...cues]});
    }
    if(c.type==='setKeyframeGraph') {
      const clip=project.clips.find(x=>x.id===c.clipId),track=project.tracks.find(t=>t.id===clip?.trackId);
      if(!clip||track?.kind!=='video'||track.locked||clip.subjectLink||
        (c.keyframes==null&&c.opacityKeyframes==null)||
        (c.keyframes!=null&&!validFrames(c.keyframes,duration(clip)))||
        (c.opacityKeyframes!=null&&!validOpacityKeys(c.opacityKeyframes,duration(clip))))throw Error('Curvas de fotogramas clave inválidas');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===clip.id?{...x,
        ...(c.keyframes!=null?{keyframes:[...c.keyframes].sort((a,b)=>a.timeMs-b.timeMs)}:{}),...(c.opacityKeyframes!=null?{opacityKeyframes:c.opacityKeyframes}:{})}:x)});
    }
    if(c.type==='setTransform') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||(c.keyframes==null&&c.rotation==null)||(c.keyframes!=null&&!validFrames(c.keyframes,duration(clip)))||
        (c.rotation!=null&&(!Number.isInteger(c.rotation)||c.rotation<0||c.rotation>=360)))throw Error('Transformación inválida');
      let frames=c.keyframes;
      if(frames==null&&c.rotation!=null&&clip.keyframes?.some(k=>k.rotation!=null)) {
        const delta=c.rotation-(clip.rotation||0);
        frames=clip.keyframes.map(k=>k.rotation==null?k:{...k,rotation:k.rotation+delta});
        if(!validFrames(frames,duration(clip)))throw Error('El giro animado queda fuera del rango permitido');
      }
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===c.clipId?{...x,
        ...(frames!=null?{keyframes:[...frames].sort((a,b)=>a.timeMs-b.timeMs)}:{}),
        ...(c.rotation!=null?{rotation:c.rotation}:{})}:x)});
    }
    if(c.type==='setVolumeKeyframes') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||!validVolumeFrames(c.keyframes,duration(clip)))throw Error('Fotogramas de volumen inválidos');
      return save({...project,revision:project.revision+1,clips:project.clips.map(x=>x.id===clip.id?{...x,volumeKeyframes:[...c.keyframes].sort((a,b)=>a.timeMs-b.timeMs)}:x)});
    }
    if(c.type==='setClipSettings') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||!c.settings||typeof c.settings!=='object')throw Error('Clip inválido');
      if(Object.keys(c.settings).some(k=>!Object.hasOwn(clipDefaults(clip),k)))throw Error('Ajuste desconocido');
      const s={...clipDefaults(clip),...c.settings};
      if(!s.lutId)s.lutStrengthKeys=[];
      if(Object.hasOwn(c.settings,'hsl'))s.hsl=mergeHsl(clip.hsl,c.settings.hsl);
      if(!validCurve(s.speedCurve))throw Error('Curva de velocidad inválida');
      if(!Object.hasOwn(c.settings,'clipMotion')&&duration({...clip,...s})!==duration(clip))s.clipMotion=resetClipMotionWindow(s.clipMotion);
      if(clip.speedCurve&&s.speedCurve&&s.speedPct!==(clip.speedPct??100))throw Error('Desactiva la curva para usar velocidad fija');
      const check={...s,maskKeyframes:Object.hasOwn(c.settings,'maskKeyframes')?s.maskKeyframes:[],
        maskBoundsKeys:Object.hasOwn(c.settings,'maskBoundsKeys')?s.maskBoundsKeys:[],
        extraMasks:Object.hasOwn(c.settings,'extraMasks')?s.extraMasks:s.extraMasks.map(m=>({...m,keys:[]})),
        audioMixKeys:Object.hasOwn(c.settings,'audioMixKeys')?s.audioMixKeys:[],
        layerEffectKeys:Object.hasOwn(c.settings,'layerEffectKeys')?s.layerEffectKeys:[],
        colorKeys:Object.hasOwn(c.settings,'colorKeys')?s.colorKeys:[],
        curveKeys:Object.hasOwn(c.settings,'curveKeys')?s.curveKeys:[],
        lutStrengthKeys:Object.hasOwn(c.settings,'lutStrengthKeys')?s.lutStrengthKeys:[],
        hslKeys:Object.hasOwn(c.settings,'hslKeys')?s.hslKeys:[],
        opacityKeyframes:Object.hasOwn(c.settings,'opacityKeyframes')?s.opacityKeyframes:[]};
      if(!validSettings(check,duration({...clip,...s})))throw Error('Ajustes inválidos o fundidos demasiado largos');
      const settings=Object.fromEntries(Object.keys(clipDefaults(clip)).map(k=>[k,s[k]]));
      const updated={...clip,...settings};
      if(clip.opacityKeyframes?.length&&!Object.hasOwn(c.settings,'opacityKeyframes')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.opacityKeyframes=[...new Map(clip.opacityKeyframes.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validOpacityKeys(updated.opacityKeyframes??[],duration(updated)))throw Error('Claves de opacidad incompatibles');
      if(Object.hasOwn(c.settings,'rotation')&&clip.keyframes?.some(k=>k.rotation!=null)) {
        const delta=s.rotation-(clip.rotation||0);
        updated.keyframes=clip.keyframes.map(k=>k.rotation==null?k:{...k,rotation:k.rotation+delta});
        if(updated.keyframes.some(k=>k.rotation!=null&&Math.abs(k.rotation)>3600))throw Error('El giro animado queda fuera del rango permitido');
      }
      if(clip.keyframes?.length && (speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        const limit=duration(updated);
        updated.keyframes=[...new Map(updated.keyframes.map(k=>{const timeMs=Math.max(0,Math.min(limit,Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(clip.volumeKeyframes?.length && (speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.volumeKeyframes=[...new Map(clip.volumeKeyframes.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(clip.duckKeyframes?.length && (speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.duckKeyframes=[...new Map(clip.duckKeyframes.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(clip.cropFrames?.length && (speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.cropFrames=[...new Map(clip.cropFrames.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(clip.maskKeyframes?.length && !Object.hasOwn(c.settings,'maskKeyframes') && (speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.maskKeyframes=[...new Map(clip.maskKeyframes.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validMaskKeys(updated.maskKeyframes,updated.maskBezier,duration(updated)))throw Error('Claves de máscara incompatibles');
      if(clip.maskBoundsKeys?.length&&!Object.hasOwn(c.settings,'maskBoundsKeys')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.maskBoundsKeys=[...new Map(clip.maskBoundsKeys.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validBoundsKeys(updated.maskBoundsKeys,duration(updated)))throw Error('Claves de límites de máscara incompatibles');
      if(!Object.hasOwn(c.settings,'extraMasks')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.extraMasks=retimeExtraMasks(clip.extraMasks,t=>Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,t))))));
      }
      if(clip.audioMixKeys?.length&&!Object.hasOwn(c.settings,'audioMixKeys')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.audioMixKeys=[...new Map(clip.audioMixKeys.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validAudioMixKeys(updated.audioMixKeys,duration(updated)))throw Error('Claves de mezcla incompatibles');
      if(clip.layerEffectKeys?.length&&!Object.hasOwn(c.settings,'layerEffectKeys')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.layerEffectKeys=[...new Map(clip.layerEffectKeys.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validLayerEffectKeys(updated.layerEffectKeys,duration(updated)))throw Error('Claves de efectos incompatibles');
      if(clip.colorKeys?.length&&!Object.hasOwn(c.settings,'colorKeys')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.colorKeys=[...new Map(clip.colorKeys.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validGradeKeys(updated.colorKeys,duration(updated)))throw Error('Claves de color incompatibles');
      if(clip.curveKeys?.length&&!Object.hasOwn(c.settings,'curveKeys')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.curveKeys=[...new Map(clip.curveKeys.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validCurveKeys(updated.curveKeys,duration(updated)))throw Error('Claves de curvas incompatibles');
      if(clip.lutStrengthKeys?.length&&s.lutId&&!Object.hasOwn(c.settings,'lutStrengthKeys')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.lutStrengthKeys=[...new Map(clip.lutStrengthKeys.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validLutKeys(updated.lutStrengthKeys,duration(updated)))throw Error('Claves LUT incompatibles');
      if(clip.hslKeys?.length&&!Object.hasOwn(c.settings,'hslKeys')&&(speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null))) {
        updated.hslKeys=[...new Map(clip.hslKeys.map(k=>{const timeMs=Math.max(0,Math.min(duration(updated),Math.round(sourceToTime(updated,timeToSource(clip,k.timeMs)))));return [timeMs,{...k,timeMs}];})).values()];
      }
      if(!validHslKeys(updated.hslKeys,duration(updated)))throw Error('Claves HSL incompatibles');
      const retimed=speed(clip)!==speed(updated)||JSON.stringify(clip.speedCurve??null)!==JSON.stringify(updated.speedCurve??null);
      const group=retimed?linkedClips(project,[clip.id]):[clip],changes=new Map([[clip.id,updated]]);
      for(const other of group.filter(x=>x.id!==clip.id)) {
        if(other.outMs-other.inMs!==clip.outMs-clip.inMs||speed(other)!==speed(clip)||
          JSON.stringify(other.speedCurve??null)!==JSON.stringify(clip.speedCurve??null))
          throw Error('Las fuentes vinculadas tienen velocidades distintas. Desvincúlalas primero.');
        const copy={...other,speedPct:updated.speedPct,speedCurve:updated.speedCurve};
        copy.clipMotion=resetClipMotionWindow(copy.clipMotion);
        copy.extraMasks=retimeExtraMasks(other.extraMasks,t=>Math.max(0,Math.min(duration(copy),Math.round(sourceToTime(copy,timeToSource(other,t))))));
        if(!validSettings({...clipDefaults(copy),opacityKeyframes:[],audioMixKeys:[],colorKeys:[],curveKeys:[],lutStrengthKeys:[],hslKeys:[]},duration(copy)))throw Error('La velocidad excede los ajustes del clip vinculado');
        for(const key of ['keyframes','volumeKeyframes','duckKeyframes','opacityKeyframes','cropFrames','maskKeyframes','maskBoundsKeys','audioMixKeys','layerEffectKeys','colorKeys','curveKeys','lutStrengthKeys','hslKeys']) {
          if(!other[key]?.length)continue;
          copy[key]=[...new Map(other[key].map(k=>{
            const timeMs=Math.max(0,Math.min(duration(copy),Math.round(sourceToTime(copy,timeToSource(other,k.timeMs)))));
            return [timeMs,{...k,timeMs}];
          })).values()];
        }
        changes.set(other.id,copy);
      }
      let next={...project,revision:project.revision+1,clips:project.clips.map(x=>changes.get(x.id)||x)};
      for(const item of group)next=magneticTrim(project,next,item.id);
      return save(next);
    }
    if(c.type==='duplicate') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip||typeof c.newId!=='string'||!c.newId||project.clips.some(x=>x.id===c.newId))throw Error('Duplicado inválido');
      const group=linkedClips(project,[clip.id]),start=c.startMs??clip.startMs+duration(clip),linkId=group.length>1?randomUUID():null;
      if(!Number.isSafeInteger(start)||start<0)throw Error('Posición inválida');
      let next=project;const ids=[];
      for(const item of group) {
        const copy={...item,id:item.id===clip.id?c.newId:randomUUID(),startMs:start+item.startMs-clip.startMs};
        if(linkId)copy.linkId=linkId;else delete copy.linkId;
        ids.push(copy.id);next=await runEngine({type:'addClip',clip:copy},next);
      }
      return save({...await placeMagneticGroup(project,next,ids,c.newId),revision:project.revision+1});
    }
    if(c.type==='detachAudio') {
      const source=project.clips.find(x=>x.id===c.clipId),sourceTrack=project.tracks.find(t=>t.id===source?.trackId);
      const medium=project.media.find(m=>m.id===source?.mediaId);
      if(!source||sourceTrack?.kind!=='video'||sourceTrack.locked||sourceTrack.hidden||!medium?.hasAudio||source.muted)throw Error('Selecciona un video con audio activo en una pista visible y desbloqueada');
      const id=c.audioClipId??randomUUID();
      if(typeof id!=='string'||!id||project.clips.some(x=>x.id===id))throw Error('Identificador de audio inválido');
      const end=source.startMs+duration(source);
      const available=t=>t.kind==='audio'&&!t.locked&&!t.muted&&!t.magnetic&&
        !project.clips.some(x=>x.trackId===t.id&&x.startMs<end&&x.startMs+duration(x)>source.startMs);
      let track=c.trackId?project.tracks.find(t=>t.id===c.trackId):project.tracks.find(available),next=project;
      if(c.trackId&&(!track||!available(track)))throw Error('La pista de audio debe estar libre y desbloqueada');
      if(!track) {
        track={id:randomUUID(),kind:'audio',name:'Audio separado'};
        next={...next,tracks:[...next.tracks,track]};
      }
      const s=clipDefaults(source);
      const audio={id,mediaId:source.mediaId,trackId:track.id,startMs:source.startMs,inMs:source.inMs,outMs:source.outMs,
        label:'Audio · '+medium.name,speedPct:s.speedPct,speedCurve:s.speedCurve,volumePct:s.volumePct,gainDb:s.gainDb,
        audioMix:s.audioMix,audioMixKeys:s.audioMixKeys,audioEcho:s.audioEcho,pitchSemitones:s.pitchSemitones,noiseReduction:s.noiseReduction,fadeInMs:s.fadeInMs,fadeOutMs:s.fadeOutMs,audioTailMs:s.audioTailMs,
        audioFadeInCurve:s.audioFadeInCurve,audioFadeOutCurve:s.audioFadeOutCurve,muted:!!sourceTrack.muted,
        volumeKeyframes:source.volumeKeyframes||[],duckKeyframes:source.duckKeyframes||[]};
      if(c.link===true) {
        const linkId=source.linkId||randomUUID();
        audio.linkId=linkId;
        next={...next,clips:next.clips.map(x=>x.id===source.id?{...x,linkId}:x)};
      }
      next=await runEngine({type:'addClip',clip:audio},next);
      return save({...next,revision:project.revision+1,clips:next.clips.map(x=>x.id===source.id?{...x,muted:true}:x)});
    }
    if(c.type==='audioCrossfade') {
      const incoming=project.clips.find(x=>x.id===c.clipId);
      const track=project.tracks.find(t=>t.id===incoming?.trackId);
      const onTrack=project.clips.filter(x=>x.trackId===track?.id);
      const matches=onTrack.filter(x=>x.id!==incoming?.id&&x.startMs+duration(x)===incoming?.startMs);
      const previous=matches[0],ms=c.durationMs,curve=c.curve??'equalPower';
      if(!incoming||track?.kind!=='audio'||track.locked||matches.length!==1||
        !['linear','equalPower'].includes(curve)||!Number.isSafeInteger(ms)||ms<100||
        ms>=duration(previous)||ms>=duration(incoming)||
        ms+Math.max(incoming.fadeOutMs||0,incoming.audioTailMs||0)>duration(incoming))
        throw Error('Se requieren dos clips de audio consecutivos y un fundido válido');
      const moving=onTrack.filter(x=>x.startMs>=incoming.startMs);
      if([previous,...moving].some(x=>x.linkId))throw Error('Desvincula los clips afectados antes del fundido');
      if(onTrack.some(x=>x.id!==previous.id&&x.id!==incoming.id&&x.startMs<incoming.startMs+duration(incoming)&&x.startMs+duration(x)>previous.startMs))
        throw Error('Hay otros clips superpuestos en la transición');
      const clips=project.clips.map(x=>{
        if(x.id===previous.id)return {...x,fadeOutMs:ms,audioTailMs:0,audioFadeOutCurve:curve,fadeInMs:Math.min(x.fadeInMs||0,duration(x)-ms)};
        if(x.trackId===track.id&&x.startMs>=incoming.startMs)
          return {...x,startMs:x.startMs-ms,...(x.id===incoming.id?{fadeInMs:ms,audioFadeInCurve:curve}:{})};
        return x;
      });
      return save({...project,clips,revision:project.revision+1});
    }
    if(c.type==='applyTransitionBatch') {
      if(!Number.isSafeInteger(c.expectedRevision))throw Error('Se requiere la revisión del proyecto');
      const plan=planTransitionBatch(project,c);
      if(plan.error)throw Error(plan.error);
      return save({...project,clips:plan.clips,revision:project.revision+1});
    }
    if(c.type==='crossfade') {
      const incoming=project.clips.find(x=>x.id===c.clipId);
      const track=project.tracks.find(t=>t.id===incoming?.trackId);
      const previous=incoming&&project.clips.filter(x=>x.trackId===incoming.trackId&&x.startMs<incoming.startMs)
        .sort((a,b)=>b.startMs-a.startMs)[0];
      const ms=c.durationMs;
      const transitionType=c.transitionType||'dissolve';
      const transitionEasing=c.transitionEasing??'linear';
      if(!incoming||track?.kind!=='video'||!previous||previous.startMs+duration(previous)!==incoming.startMs||
        !transitionTypes.includes(transitionType)||!transitionEasings.includes(transitionEasing)||
        !Number.isSafeInteger(ms)||ms<100||ms>=duration(previous)||ms>=duration(incoming)||
        ms+Math.max(incoming.fadeOutMs||0,incoming.audioTailMs||0)>duration(incoming))throw Error('Se requieren dos clips consecutivos y un fundido válido');
      const clips=project.clips.map(x=>{
        if(x.id===previous.id)return {...x,fadeOutMs:0,audioTailMs:ms,fadeInMs:Math.min(x.fadeInMs||0,duration(x)-ms)};
        if(x.trackId===incoming.trackId&&x.startMs>=incoming.startMs)
          return {...x,startMs:x.startMs-ms,...(x.id===incoming.id?{fadeInMs:ms,transitionType,transitionEasing}:{})};
        return x;
      });
      return save({...project,clips,revision:project.revision+1});
    }
    if(c.type==='rippleDelete') {
      const clip=project.clips.find(x=>x.id===c.clipId);
      if(!clip)throw Error('Clip no encontrado');
      const next=rippleAfterRemoval(project,await runEngine({type:'delete',clipId:clip.id}),[clip.id],[clip.trackId]);
      return save({...packTracks(next,project.tracks.filter(t=>t.magnetic&&t.id===clip.trackId).map(t=>t.id)),revision:project.revision+1});
    }
    if(c.type==='deleteCaption') return save({...project,revision:project.revision+1,captions:(project.captions||[]).filter(x=>x.id!==c.id)});
    if(!['inspect','split','move','trim','delete','addClip'].includes(c.type)) throw Error('Comando desconocido');
    if(['addClip','move','trim'].includes(c.type)) {
      if(c.type==='trim'&&c.startMs!=null&&(!Number.isSafeInteger(c.startMs)||c.startMs<0))throw Error('Posición inválida');
      const existing=project.clips.find(x=>x.id===c.clipId);
      const clip=c.type==='addClip'?c.clip:existing&&{...existing,...(c.type==='move'?{trackId:c.trackId,startMs:c.startMs}:{inMs:c.inMs,outMs:c.outMs})};
      const medium=project.media.find(x=>x.id===clip?.mediaId), track=project.tracks.find(x=>x.id===clip?.trackId);
      if(!clip||!medium||!track||![clip.startMs,clip.inMs,clip.outMs].every(n=>Number.isSafeInteger(n)&&n>=0)||clip.outMs<=clip.inMs||clip.outMs>medium.durationMs||(track.kind==='video'&&!medium.hasVideo)||(track.kind==='audio'&&!medium.hasAudio)||(c.type!=='trim'&&(!validSettings(clipDefaults(clip),duration(clip))||(clip.keyframes!=null&&!validFrames(clip.keyframes,duration(clip)))||(clip.cropFrames!=null&&!validCropFrames(clip.cropFrames,duration(clip)))||['volumeKeyframes','duckKeyframes'].some(k=>clip[k]!=null&&!validVolumeFrames(clip[k],duration(clip)))))) throw Error('Clip, pista o duración inválidos');
    }
    const next=await runEngine(c);
    if(c.type==='inspect') return project;
    if(!next) throw Error('Respuesta inválida del motor');
    let result=next;
    if(c.type==='delete') {
      result=rippleAfterRemoval(project,next,[c.clipId],project.tracks.filter(t=>t.ripple).map(t=>t.id));
      const clip=project.clips.find(x=>x.id===c.clipId);
      result=packTracks(result,project.tracks.filter(t=>t.magnetic&&t.id===clip?.trackId).map(t=>t.id));
    }
    if(c.type==='addClip')result=magneticPlace(project,next,[c.clip.id],c.clip.id);
    if(c.type==='move')result=magneticPlace(project,next,[c.clipId],c.clipId);
    return save({...result,revision:project.revision+1});
  });
}
async function probe(file) {
  const {stdout}=await exec(process.env.FFPROBE || 'ffprobe',['-v','error','-show_format','-show_streams','-of','json',file],{maxBuffer:8*1024*1024,windowsHide:true});
  const p=JSON.parse(stdout), v=p.streams.find(s=>s.codec_type==='video'), a=p.streams.find(s=>s.codec_type==='audio');
  const hasImage=['.png','.jpg','.jpeg','.webp'].includes(path.extname(file).toLowerCase())&&!!v;
  const durationMs=hasImage?3600000:Math.round(Number(p.format.duration||v?.duration||a?.duration)*1000);
  if(!Number.isFinite(durationMs)||durationMs<=0||(!v&&!a)) throw Error('Archivo multimedia inválido');
  const rate=String(v?.avg_frame_rate||'0/1').split('/').map(Number),fps=rate[1]?rate[0]/rate[1]:0;
  const hasAlpha=!!v&&(/^(yuva|rgba|argb|bgra|abgr|gbrap|ayuv|ya)/i.test(v.pix_fmt||'')||v.tags?.alpha_mode==='1');
  return {durationMs,width:v?.width||0,height:v?.height||0,hasAudio:!!a,hasVideo:!!v,hasImage,hasAlpha,
    ...(v?.codec_name?{videoCodec:v.codec_name}:{}),fps:Number.isFinite(fps)?fps:0};
}
async function importMedia(req,name,binId=null) {
  const id=randomUUID(), ext=path.extname(name).toLowerCase();
  if(!mediaExtensions.has(ext)) throw Error('Formato no permitido');
  const file=path.join(mediaDir,id+ext);
  try {const sha256=await receiveMedia(req,file),info=await probe(file);
    return await serial(async()=>{
      if(binId!=null&&!(project.mediaBins||[]).some(b=>b.id===binId))throw Error('Carpeta de destino no encontrada');
      const item={id,name:path.basename(name),path:file,...info,sha256,offline:false,...(binId?{binId}:{})};
      await save({...project,revision:project.revision+1,media:[...project.media,item]});return item;
    });
  } catch(e) {await fsp.rm(file,{force:true}).catch(()=>{}); throw e;}
}
async function relinkMedia(req,id,name,allowUnverified,revision) {
  const old=project.media.find(m=>m.id===id),ext=path.extname(name).toLowerCase();
  if(!old||!mediaExtensions.has(ext)||ext!==path.extname(old.path).toLowerCase())throw Error('Selecciona un archivo del mismo formato');
  const file=path.join(mediaDir,randomUUID()+ext);
  try {
    const sha256=await receiveMedia(req,file),info=await probe(file);
    const expected=old.sha256||(fs.existsSync(old.path)?await hashFile(old.path):null);
    if(expected&&sha256!==expected)throw Error('El archivo no coincide con la huella del medio original');
    if(!expected&&(!allowUnverified||!sameMediaShape(old,info)))throw Error('Sin huella original se requiere confirmar y usar un archivo con los mismos datos técnicos');
    return await serial(async()=>{
      if(!Number.isSafeInteger(revision)||revision!==project.revision||!project.media.some(m=>m.id===id&&m.path===old.path))throw Error('El proyecto cambió. Vuelve a intentar el reenlace.');
      const next={...project,revision:project.revision+1,media:project.media.map(m=>m.id===id?{...m,...info,path:file,sha256,offline:false}:m)};
      return save(next);
    });
  } catch(e){await fsp.rm(file,{force:true}).catch(()=>{});throw e;}
}
function json(res,status,obj) {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
async function body(req,limit=1024*1024) {let s='';for await(const chunk of req){s+=chunk;if(s.length>limit) throw Error('Solicitud demasiado grande');}return JSON.parse(s||'{}');}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav','.mov':'video/quicktime'};
mime['.gif']='image/gif';
mime['.flac']='audio/flac';
function serveFile(req,res,file) {
  const st=fs.statSync(file);const headers={'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
  const range=req.headers.range;
  if(range) {const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(!m){res.writeHead(416);return res.end();}const start=+m[1],end=m[2]?Math.min(+m[2],st.size-1):st.size-1;if(start>end||start>=st.size){res.writeHead(416);return res.end();}res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+st.size,'Content-Length':end-start+1});fs.createReadStream(file,{start,end}).pipe(res);}
  else {res.writeHead(200,{...headers,'Content-Length':st.size});fs.createReadStream(file).pipe(res);}
}
const jobs=new Map();
const proxies=createProxyCache({directory:path.join(data,'proxies'),jobs,
  getMedia:id=>id==null?project.media:project.media.find(m=>m.id===id)});
async function autoReframe(clipId) {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  if(!clip||!source?.hasVideo||source.hasImage||project.tracks.find(t=>t.id===clip.trackId)?.kind!=='video')
    throw Error('Selecciona un clip de video');
  const shape=resolveCanvas(project),canvas=JSON.stringify(shape);
  const aspect=source.width/source.height,target=shape.width/shape.height;
  const cropW=Math.min(1,target/aspect),cropH=Math.min(1,aspect/target);
  const scale=Math.min(160/source.width,160/source.height);
  const w=Math.max(2,Math.round(source.width*scale/2)*2),h=Math.max(2,Math.round(source.height*scale/2)*2);
  const len=clip.outMs-clip.inMs,fps=Math.min(2,90000/len);
  const id=randomUUID(),job={id,kind:'reframe',status:'running',progress:0};jobs.set(id,job);
  const medium=project.media.find(m=>m.id===clip.stabilizedId&&m.derivedFrom===source.id)||source;
  const child=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String(clip.inMs/1000),'-t',String(len/1000),'-i',medium.path,
    '-an','-vf','fps='+fps+',scale='+w+':'+h+',format=gray','-f','rawvideo','pipe:1'],{windowsHide:true});
  job.child=child;let pending=Buffer.alloc(0),previous=null,index=0,cx=.5,cy=.5,error='';const frames=[];
  child.stdout.on('data',chunk=>{
    pending=Buffer.concat([pending,chunk]);
    while(pending.length>=w*h) {
      const frame=pending.subarray(0,w*h);pending=pending.subarray(w*h);
      let sum=0,sx=0,sy=0;
      for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2) {
        const i=y*w+x,edge=Math.abs(frame[i+1]-frame[i-1])+Math.abs(frame[i+w]-frame[i-w]);
        const motion=previous?Math.max(0,Math.abs(frame[i]-previous[i])-8):0;
        const center=1-.35*(Math.abs(x/w-.5)+Math.abs(y/h-.5)),weight=(motion*2+edge*.25)*center;
        sum+=weight;sx+=weight*(x+.5)/w;sy+=weight*(y+.5)/h;
      }
      const tx=sum?sx/sum:.5,ty=sum?sy/sum:.5;
      cx=index?cx*.15+tx*.85:tx;cy=index?cy*.15+ty*.85:ty;
      const pos=(center,size)=>size>=.999?50:Math.max(0,Math.min(100,(center-size/2)/(1-size)*100));
      const timeMs=Math.min(duration(clip),Math.round(sourceToTime(clip,Math.min(len,(index+.5)*1000/fps))));
      frames.push({timeMs,x:Math.round(pos(cx,cropW)),y:Math.round(pos(cy,cropH))});
      previous=Buffer.from(frame);index++;job.progress=Math.min(.95,index/fps/(len/1000));
    }
  });
  child.stderr.on('data',d=>{error=(error+d).slice(-2000);});
  child.on('error',e=>{job.status='failed';job.error=e.message;});
  child.on('close',async code=>{
    if(job.status==='cancelled')return;
    try {
      if(code!==0||!frames.length)throw Error(error||'No se pudo analizar el video');
      frames.unshift({...frames[0],timeMs:0});frames.push({...frames.at(-1),timeMs:duration(clip)});
      const reduced=[...new Map(frames.map(f=>[f.timeMs,f])).values()];
      const keys=reduced.length<=100?reduced:Array.from({length:100},(_,i)=>reduced[Math.round(i*(reduced.length-1)/99)]);
      await serial(async()=>{
        if(job.status==='cancelled')throw Error('Cancelado');
        const current=project.clips.find(c=>c.id===clipId);
        if(JSON.stringify(current)!==JSON.stringify(clip)||JSON.stringify(resolveCanvas(project))!==canvas)throw Error('El clip o el lienzo cambiaron');
        await save({...project,revision:project.revision+1,clips:project.clips.map(c=>c.id===clipId?{...c,fit:'cover',cropFrames:keys,trackingMode:null,trackingAnchors:null,trackingFrames:null,trackingQuality:null}:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;
    }catch(e){if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}}
  });
  return {id,status:job.status,kind:job.kind};
}
async function trackReframe(clipId,anchors,mode='reframe',censorOptions=null) {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  if(!clip||!source?.hasVideo||source.hasImage||project.tracks.find(t=>t.id===clip.trackId)?.kind!=='video'||
    !['reframe','track','censor'].includes(mode)||!validTrackingAnchors(anchors,clip.inMs,clip.outMs)||clip.outMs-clip.inMs<300)throw Error('Selecciona un video y referencias válidas de al menos 0,3 s');
  if(mode==='censor'&&(!censorOptions||!['solid','blur'].includes(censorOptions.mode)||
    !['rectangle','ellipse'].includes(censorOptions.shape)||!Number.isInteger(censorOptions.strength)||
    censorOptions.strength<1||censorOptions.strength>100||!Number.isInteger(censorOptions.padding)||
    censorOptions.padding<0||censorOptions.padding>100))throw Error('Ajustes de censura inválidos');
  const medium=project.media.find(m=>m.id===clip.stabilizedId&&m.derivedFrom===source.id)||source;
  const shape=resolveCanvas(project),canvas=JSON.stringify(shape),aspect=medium.width/medium.height,target=shape.width/shape.height;
  const cropW=Math.min(1,target/aspect),cropH=Math.min(1,aspect/target);
  const scale=Math.min(320/medium.width,320/medium.height,1),w=Math.max(2,Math.round(medium.width*scale/2)*2),h=Math.max(2,Math.round(medium.height*scale/2)*2);
  const len=clip.outMs-clip.inMs,fps=Math.min(6,360000/len);
  const indices=anchors.map(a=>Math.round((a.sourceMs-clip.inMs)*fps/1000));
  if(new Set(indices).size!==indices.length)throw Error('Separa más las referencias en el tiempo');
  const id=randomUUID(),job={id,kind:'subject',status:'running',progress:0};jobs.set(id,job);
  const child=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-ss',String(clip.inMs/1000),'-t',String(len/1000),'-i',medium.path,
    '-an','-vf','fps=fps='+fps+':start_time=0,scale='+w+':'+h+',format=gray','-f','rawvideo','pipe:1'],{windowsHide:true});
  job.child=child;let pending=Buffer.alloc(0),error='';const frames=[];
  child.stdout.on('data',chunk=>{
    pending=Buffer.concat([pending,chunk]);
    while(pending.length>=w*h&&frames.length<362){frames.push(Uint8Array.from(pending.subarray(0,w*h)));pending=pending.subarray(w*h);}
    job.progress=Math.min(.24,frames.length/(len*fps/1000)*.24);
  });
  child.stderr.on('data',d=>{error=(error+d).slice(-2000);});
  child.on('error',e=>{job.status='failed';job.error=e.message;});
  child.on('close',async code=>{
    if(job.status!=='running')return;
    try {
      if(code!==0||!frames.length)throw Error(error||'No se pudieron leer los fotogramas');
      const seeds=anchors.map((a,i)=>({...a,index:Math.min(frames.length-1,indices[i])}));
      if(new Set(seeds.map(a=>a.index)).size!==seeds.length)throw Error('Las referencias coinciden en un fotograma de análisis');
      const worker=new Worker(new URL('./tracking-worker.mjs',import.meta.url),{workerData:{frames,width:w,height:h,anchors:seeds},transferList:frames.map(f=>f.buffer)});
      job.worker=worker;
      const result=await new Promise((resolve,reject)=>{
        worker.on('message',m=>{if(m.progress!=null)job.progress=.25+.7*m.progress;if(m.error)reject(Error(m.error));if(m.result)resolve(m.result);});
        worker.on('error',reject);worker.on('exit',code=>{if(code!==0)reject(Error('Seguimiento interrumpido'));});
      });
      if(job.status!=='running')return;
      const pos=(center,size)=>size>=.999?50:Math.max(0,Math.min(100,(center-size/2)/(1-size)*100));
      let keys=result.map((b,i)=>({timeMs:Math.min(duration(clip),Math.round(sourceToTime(clip,Math.min(len,i*1000/fps)))),
        x:Math.round(pos((b.x+b.width/2)/1000,cropW)),y:Math.round(pos((b.y+b.height/2)/1000,cropH))}));
      keys.unshift({...keys[0],timeMs:0});keys.push({...keys.at(-1),timeMs:duration(clip)});
      keys=[...new Map(keys.map(k=>[k.timeMs,k])).values()].sort((a,b)=>a.timeMs-b.timeMs);
      if(keys.length>100)keys=Array.from({length:100},(_,i)=>keys[Math.round(i*(keys.length-1)/99)]);
      let longestOcclusion=0,occlusion=0;
      for(const b of result){occlusion=b.status==='occluded'?occlusion+1:0;longestOcclusion=Math.max(longestOcclusion,occlusion);}
      const quality={lowConfidence:result.filter(b=>b.confidence<.6).length,frames:result.length,
        occluded:result.filter(b=>b.status==='occluded').length,reacquired:result.filter(b=>b.status==='reacquired').length,longestOcclusion};
      let trackingFrames=result.map((b,i)=>({...b,sourceMs:Math.min(clip.outMs-1,clip.inMs+Math.round(i*1000/fps))}));
      trackingFrames=[...new Map(trackingFrames.map(b=>[b.sourceMs,b])).values()];
      if(trackingFrames.length>100)trackingFrames=Array.from({length:100},(_,i)=>trackingFrames[Math.round(i*(trackingFrames.length-1)/99)]);
      await serial(async()=>{
        if(job.status!=='running')throw Error('Cancelado');
        const current=project.clips.find(c=>c.id===clipId);
        if(JSON.stringify(current)!==JSON.stringify(clip)||JSON.stringify(resolveCanvas(project))!==canvas)throw Error('El clip o el lienzo cambiaron');
        if(mode==='censor') {
          const keys=trackedCensorKeys({...clip,trackingFrames},medium,shape,censorOptions.padding);
          const censor={mode:censorOptions.mode,shape:censorOptions.shape,strength:censorOptions.strength,keys};
          const settings={...adjustmentDefaults(),name:'Censura seguida',startMs:clip.startMs,endMs:clip.startMs+duration(clip),censor};
          if(!keys.length||!validCensor(censor,duration(clip)))throw Error('No se pudo proyectar la zona al lienzo');
          job.result={clipId,revision:project.revision,settings,quality};
          return;
        }
        await save({...project,revision:project.revision+1,clips:project.clips.map(c=>c.id===clipId?{...c,...(mode==='reframe'?{fit:'cover',cropFrames:keys}:{}),trackingMode:mode,trackingAnchors:anchors,trackingFrames,trackingQuality:quality}:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;job.quality=quality;
    }catch(e){if(job.status==='running'){job.status='failed';job.error=e.message;}}
  });
  return {id,status:job.status,kind:job.kind};
}
async function analyzeScenes(clipId,threshold=.35,minGapMs=500) {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  const track=project.tracks.find(t=>t.id===clip?.trackId);
  const medium=project.media.find(m=>m.id===clip?.stabilizedId&&m.derivedFrom===source?.id)||source;
  if(!clip||track?.kind!=='video'||!medium?.hasVideo||medium.hasImage||medium.offline||!fs.existsSync(medium.path)||
    !Number.isFinite(threshold)||threshold<.05||threshold>.95||!Number.isSafeInteger(minGapMs)||minGapMs<100||minGapMs>60000)
    throw Error('Selecciona un video disponible y ajustes de detección válidos');
  const revision=project.revision,group=linkedClips(project,[clipId]);
  const id=randomUUID(),job={id,kind:'scenes',status:'running',progress:0,clipId};jobs.set(id,job);
  (async()=>{
    try {
      const result=await detectScenes({file:medium.path,clip,threshold,minGapMs,onChild:c=>job.child=c,onProgress:p=>job.progress=p});
      if(job.status!=='running')return;
      job.result={revision,clipId,truncated:result.truncated,cuts:result.cuts.map(c=>({...c,
        selectable:group.every(x=>canMagneticSplit(x,c.atMs)&&!project.tracks.find(t=>t.id===x.trackId)?.locked)}))};
      job.status='complete';job.progress=1;
    } catch(e){if(job.status==='running'){job.status='failed';job.error=e.message;}}
  })();
  return {id,status:job.status,kind:job.kind};
}
async function analyzeBeats(clipId,sensitivity=.65,minGapMs=250,montage=null) {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  const medium=project.media.find(m=>m.id===clip?.stabilizedId&&m.derivedFrom===source?.id)||source;
  if(!clip||!medium?.hasAudio||medium.offline||!fs.existsSync(medium.path)||clip.outMs-clip.inMs>600000||
    !Number.isFinite(sensitivity)||sensitivity<0||sensitivity>1||!Number.isSafeInteger(minGapMs)||minGapMs<100||minGapMs>2000)
    throw Error('Selecciona un clip con audio de hasta 10 minutos y ajustes válidos');
  if(montage) {
    const {sources}=validateMontageSources(project,montage);
    if(sources.some(m=>!fs.existsSync(m.path)))throw Error('Hay medios visuales sin conexión');
  }
  const snapshot=project,revision=project.revision,id=randomUUID(),job={id,kind:montage?'montage':'beats',status:'running',progress:0,clipId};jobs.set(id,job);
  const worker=new Worker(new URL('./beat-worker.mjs',import.meta.url),{workerData:{file:medium.path,clip,sensitivity,minGapMs}});
  job.worker=worker;job.cancel=()=>worker.postMessage('cancel');
  worker.on('message',m=>{
    if(m.progress!=null)job.progress=m.progress;
    if(job.status!=='running')return;
    if(m.error){job.status='failed';job.error=m.error;}
    if(m.result){
      try {
        if(montage) {
          if(m.result.truncated)throw Error('Hay demasiados pulsos. Aumenta la separación mínima.');
          const config={audioClipId:clipId,mediaIds:montage.mediaIds,every:montage.every??2,
            minShotMs:montage.minShotMs??500,beatTimes:m.result.times};
          job.result={revision,config,plan:planBeatMontage(snapshot,config),bpm:m.result.bpm};
        } else job.result={...m.result,revision,clipId};
        job.status='complete';job.progress=1;
      } catch(e){job.status='failed';job.error=e.message;}
    }
  });
  worker.on('error',e=>{if(job.status==='running'){job.status='failed';job.error=e.message;}});
  worker.on('exit',()=>{if(job.status==='running'){job.status='failed';job.error='Análisis interrumpido';}});
  return {id,status:job.status,kind:job.kind};
}
async function duckAudio(clipId,voiceId,depth) {
  const music=project.clips.find(c=>c.id===clipId),voice=project.clips.find(c=>c.id===voiceId);
  const medium=project.media.find(m=>m.id===voice?.mediaId);
  const voiceTrack=project.tracks.find(t=>t.id===voice?.trackId);
  if(!music||!voice||music.id===voice.id||!medium?.hasAudio||!project.media.find(m=>m.id===music.mediaId)?.hasAudio||
    voice.muted||voiceTrack?.muted||voiceTrack?.hidden||![12,18,24].includes(depth))throw Error('Selecciona dos clips de audio activos');
  if(voice.startMs>=music.startMs+duration(music)||voice.startMs+duration(voice)<=music.startMs)throw Error('Los clips deben coincidir en el tiempo');
  const id=randomUUID(),job={id,kind:'duck',status:'running',progress:0};jobs.set(id,job);
  (async()=>{
    try {
      const bins=await waveform(medium);job.progress=.8;
      const keyframes=duckEnvelope(music,voice,medium,bins,depth);
      await serial(async()=>{
        if(job.status==='cancelled')throw Error('Cancelado');
        const a=project.clips.find(c=>c.id===clipId),b=project.clips.find(c=>c.id===voiceId);
        if(JSON.stringify(a)!==JSON.stringify(music)||JSON.stringify(b)!==JSON.stringify(voice))throw Error('Los clips cambiaron durante el análisis');
        await save({...project,revision:project.revision+1,clips:project.clips.map(c=>c.id===clipId?{...c,duckKeyframes:keyframes}:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;
    } catch(e){if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}}
  })();
  return {id,status:job.status,kind:job.kind};
}
async function normalizeAudio(clipId,target) {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  const medium=project.media.find(m=>m.id===clip?.stabilizedId&&m.derivedFrom===source?.id)||source;
  if(!clip||!medium?.hasAudio||![-14,-16,-23].includes(target))throw Error('Clip o objetivo de sonoridad inválido');
  const id=randomUUID(),job={id,kind:'normalize',status:'running',progress:0};jobs.set(id,job);
  const len=clip.outMs-clip.inMs;
  const child=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-nostats','-ss',String(clip.inMs/1000),'-t',String(len/1000),
    '-i',medium.path,'-vn','-af','loudnorm=I='+target+':TP=-1:LRA=11:print_format=json','-f','null','-','-progress','pipe:1'],{windowsHide:true});
  job.child=child;let error='';
  child.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g))job.progress=Math.min(.99,+m[1]/1000/len);});
  child.stderr.on('data',d=>{error=(error+d).slice(-8000);});
  child.on('error',e=>{job.status='failed';job.error=e.message;});
  child.on('close',async code=>{
    if(job.status==='cancelled')return;
    try {
      if(code!==0)throw Error(error||'Falló el análisis de audio');
      const match=error.match(/\{\s*"input_i"[\s\S]*?\}/);
      if(!match)throw Error('No se pudo medir la sonoridad');
      const measured=JSON.parse(match[0]),integrated=Number(measured.input_i),peak=Number(measured.input_tp);
      if(!Number.isFinite(integrated)||!Number.isFinite(peak))throw Error('El audio es silencioso');
      const gainDb=Math.max(-24,Math.min(24,Math.floor(Math.min(target-integrated,-1-peak)*10)/10));
      await serial(async()=>{
        if(job.status==='cancelled')throw Error('Cancelado');
        const current=project.clips.find(c=>c.id===clipId);
        if(!current||current.mediaId!==clip.mediaId||current.inMs!==clip.inMs||current.outMs!==clip.outMs)throw Error('El clip cambió durante el análisis');
        await save({...project,revision:project.revision+1,clips:project.clips.map(c=>c.id===clipId?{...c,gainDb}:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;
    }catch(e){if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}}
  });
  return {id,status:job.status,kind:job.kind};
}
async function reverseClip(clipId) {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  if(!clip||!source?.hasVideo||source.hasImage||source.hasAlpha||clip.reverseSource||
    project.tracks.find(t=>t.id===clip.trackId)?.kind!=='video')throw Error('Selecciona un video sin invertir');
  const effective=project.media.find(m=>m.id===clip.stabilizedId&&m.derivedFrom===source.id)||source;
  const id=randomUUID(),mediaId=randomUUID(),job={id,kind:'reverse',status:'running',progress:0};
  jobs.set(id,job);
  const work=path.join(data,'work','reverse-'+id),output=path.join(mediaDir,mediaId+'.mp4');
  const run=(args,from,to)=>new Promise((resolve,reject)=>{
    if(job.status==='cancelled')return reject(Error('Cancelado'));
    const child=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-y',...args,'-progress','pipe:1'],{windowsHide:true,cwd:work});
    job.child=child;let error='';
    child.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g))
      job.progress=from+(to-from)*Math.min(1,+m[1]/1000/(clip.outMs-clip.inMs));});
    child.stderr.on('data',d=>{error=(error+d).slice(-4000);});
    child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error(error||'Falló la inversión')));
  });
  (async()=>{
    try {
      await fsp.mkdir(work,{recursive:true});
      const fps=Math.max(1,Math.min(120,Math.round(source.fps||30))),len=clip.outMs-clip.inMs;
      const frames=Math.max(1,Math.round(len*fps/1000));
      const chunk=Math.max(1,Math.min(Math.floor(fps*2),Math.floor(64*1024*1024/Math.max(1,source.width*source.height*1.5))));
      const parts=Math.ceil(frames/chunk),files=[];
      for(let i=0;i<parts;i++) {
        const end=frames-i*chunk,begin=Math.max(0,end-chunk),startMs=clip.inMs+Math.round(begin*len/frames);
        const spanMs=Math.max(1,Math.round(end*len/frames)-Math.round(begin*len/frames));
        const name='part-'+String(i).padStart(6,'0')+'.mkv';files.push(name);
        await run(['-ss',String(startMs/1000),'-t',String(spanMs/1000),'-i',effective.path,'-map','0:v:0',
          ...(source.hasAudio?['-map','0:a:0','-af','areverse','-c:a','flac']:['-an']),
          '-vf','fps='+fps+',reverse,scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p',name],
          i/parts*.9,(i+1)/parts*.9);
        job.progress=(i+1)/parts*.9;
      }
      await fsp.writeFile(path.join(work,'list.txt'),files.map(f=>"file '"+f+"'").join('\n'));
      await run(['-f','concat','-safe','1','-i','list.txt','-c:v','copy','-c:a','aac','-movflags','+faststart',output],.9,.99);
      const derived={id:mediaId,name:source.name+' · Invertido',path:output,...await probe(output),sha256:await hashFile(output),
        derivedFrom:source.id,derivedKind:'reverse'};
      await serial(async()=>{
        if(job.status==='cancelled')throw Error('Cancelado');
        const current=project.clips.find(c=>c.id===clipId);
        if(!current||current.mediaId!==clip.mediaId||current.inMs!==clip.inMs||current.outMs!==clip.outMs||
          current.stabilizedId!==clip.stabilizedId)throw Error('El clip cambió durante el procesamiento');
        const reversed={...current,mediaId, inMs:0,outMs:len,stabilizedId:null,trackingMode:null,trackingAnchors:null,trackingFrames:null,trackingQuality:null,
          reverseSource:{mediaId:clip.mediaId,inMs:clip.inMs,outMs:clip.outMs,stabilizedId:clip.stabilizedId||null}};
        derived.durationMs=Math.max(derived.durationMs,len);
        await save({...project,revision:project.revision+1,media:[...project.media,derived],
          clips:project.clips.map(c=>c.id===clipId?reversed:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;
    } catch(e) {
      if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}
      await fsp.rm(output,{force:true}).catch(()=>{});
    } finally {await fsp.rm(work,{recursive:true,force:true}).catch(()=>{});}
  })();
  return {id,status:job.status,kind:job.kind};
}
async function smoothMotion(clipId,fps) {
  const clip=project.clips.find(c=>c.id===clipId),original=project.media.find(m=>m.id===clip?.mediaId);
  const track=project.tracks.find(t=>t.id===clip?.trackId);
  const source=project.media.find(m=>m.id===clip?.stabilizedId&&m.derivedFrom===original?.id)||original;
  const speedPct=clip?.speedPct??100;
  if(!clip||!source?.hasVideo||source.hasImage||source.hasAlpha||source.offline||track?.kind!=='video'||track.locked||
    clip.speedCurve||!Number.isInteger(speedPct)||speedPct<25||speedPct>=100||![30,60].includes(fps)||clip.outMs-clip.inMs<500)
    throw Error('Selecciona un video de al menos 0,5 s con velocidad fija entre 25 % y 99 %');
  const sourceFps=Math.ceil(fps*100/speedPct);
  if(source.fps>=sourceFps)throw Error('El video ya tiene suficientes fotogramas para esta velocidad y frecuencia');
  const spec={offsetMs:clip.inMs,endMs:clip.outMs,speedPct,fps};
  const cached=project.media.find(m=>!m.offline&&m.derivedFrom===source.id&&m.smoothMotion&&
    Object.keys(spec).every(k=>m.smoothMotion[k]===spec[k]));
  const id=randomUUID(),job={id,kind:'smooth-motion',status:'running',progress:0};jobs.set(id,job);
  const mediaId=randomUUID(),output=path.join(mediaDir,mediaId+'.mp4'),len=(clip.outMs-clip.inMs)/1000;
  (async()=>{
    try {
      let derived=cached;
      if(!derived) {
        await new Promise((resolve,reject)=>{
          const vf='scale=trunc(iw/2)*2:trunc(ih/2)*2,tpad=start_mode=clone:start_duration=0.2:stop_mode=clone:stop_duration=0.4,'+
            'minterpolate=fps='+sourceFps+':mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,trim=start=0.2:duration='+len+',setpts=PTS-STARTPTS,format=yuv420p';
          const child=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-y','-ss',String(clip.inMs/1000),'-t',String(len),'-i',source.path,
            '-map','0:v:0','-map','0:a:0?','-vf',vf,'-c:v','libx264','-preset','fast','-crf','18','-c:a','aac',
            '-t',String(len),'-movflags','+faststart','-progress','pipe:1',output],{windowsHide:true});
          job.child=child;let error='';
          child.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g))job.progress=Math.min(.99,+m[1]/(len*1000000));});
          child.stderr.on('data',d=>{error=(error+d).slice(-4000);});
          child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error(error||'Falló la interpolación')));
        });
        derived={id:mediaId,name:source.name+' · Cámara lenta fluida',path:output,...await probe(output),
          sha256:await hashFile(output),derivedFrom:source.id,smoothMotion:spec};
      }
      await serial(async()=>{
        if(job.status==='cancelled')throw Error('Cancelado');
        const current=project.clips.find(c=>c.id===clipId);
        if(!current||current.mediaId!==clip.mediaId||current.inMs!==clip.inMs||current.outMs!==clip.outMs||
          (current.speedPct??100)!==speedPct||current.speedCurve||current.stabilizedId!==clip.stabilizedId||
          project.tracks.find(t=>t.id===current.trackId)?.locked)throw Error('El clip cambió durante el procesamiento');
        job.committing=true;
        await save({...project,revision:project.revision+1,
          media:cached?project.media:[...project.media,derived],
          clips:project.clips.map(c=>c.id===clipId?{...c,smoothMotion:{...spec,mediaId:derived.id,sourceId:source.id}}:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;job.committing=false;
    } catch(e) {
      if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}
      if(!cached)await fsp.rm(output,{force:true}).catch(()=>{});
    }
  })();
  return {id,status:job.status,kind:job.kind};
}
async function stabilize(clipId,strength='medium') {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  const smoothing={low:10,medium:30,high:60}[strength];
  if(!clip||!source?.hasVideo||source.hasImage||source.hasAlpha||source.derivedFrom||!['low','medium','high'].includes(strength)||
    project.tracks.find(t=>t.id===clip.trackId)?.kind!=='video')throw Error('Selecciona un clip de video y una intensidad válida');
  const id=randomUUID(),job={id,kind:'stabilize',status:'running',progress:0};jobs.set(id,job);
  const cached=project.media.find(m=>m.derivedFrom===source.id&&m.stabilizationStrength===strength);
  const outputId=randomUUID(),output=path.join(mediaDir,outputId+'.mp4'),transforms=path.join(mediaDir,outputId+'.trf');
  const run=(args,from,to)=>new Promise((resolve,reject)=>{
    if(job.status==='cancelled')return reject(Error('Cancelado'));
    const child=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-y',...args,'-progress','pipe:1'],{windowsHide:true,cwd:mediaDir});
    job.child=child;let error='';
    child.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g))
      job.progress=from+(to-from)*Math.min(1,+m[1]/1000/source.durationMs);});
    child.stderr.on('data',d=>{error=(error+d).slice(-4000);});
    child.on('error',reject);
    child.on('close',code=>code===0?resolve():reject(Error(error||'Falló la estabilización')));
  });
  (async()=>{
    try {
      let derived=cached;
      if(!derived) {
        const trf=path.basename(transforms),out=path.basename(output);
        await run(['-i',source.path,'-an','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2,vidstabdetect=shakiness=5:accuracy=9:result='+trf,'-f','null','-'],0,.45);
        await run(['-i',source.path,'-map','0:v:0','-map','0:a:0?','-vf',
          'scale=trunc(iw/2)*2:trunc(ih/2)*2,vidstabtransform=input='+trf+':smoothing='+smoothing+':optzoom=1',
          '-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',out],.45,.99);
        derived={id:outputId,name:source.name+' · Estabilizado',path:output,...await probe(output),sha256:await hashFile(output),
          derivedFrom:source.id,stabilizationStrength:strength};
      }
      await serial(async()=>{
        if(job.status==='cancelled')throw Error('Cancelado');
        const current=project.clips.find(c=>c.id===clipId&&c.mediaId===source.id);
        if(!current)throw Error('El clip cambió durante el procesamiento');
        const media=project.media.some(m=>m.id===derived.id)?project.media:[...project.media,derived];
        await save({...project,media,revision:project.revision+1,
          clips:project.clips.map(c=>c.id===clipId?{...c,stabilizedId:derived.id}:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;
    } catch(e) {
      if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}
      if(!cached)await fsp.rm(output,{force:true}).catch(()=>{});
    } finally {if(!cached)await fsp.rm(transforms,{force:true}).catch(()=>{});}
  })();
  return {id,status:job.status,kind:job.kind};
}
async function removeBackground(clipId) {
  const clip=project.clips.find(c=>c.id===clipId),source=project.media.find(m=>m.id===clip?.mediaId);
  if(!clip||!source?.hasVideo||source.hasAlpha||clip.backgroundSource||clip.stabilizedId||clip.reverseSource||
    project.tracks.find(t=>t.id===clip.trackId)?.kind!=='video'||project.tracks.find(t=>t.id===clip.trackId)?.locked||(!source.hasImage&&clip.outMs-clip.inMs<300))
    throw Error('Selecciona un clip sin transparencia de al menos 0,3 s o una imagen. Quita antes los medios derivados activos.');
  const id=randomUUID(),job={id,kind:'background',status:'running',progress:0};jobs.set(id,job);
  const mediaId=randomUUID(),output=path.join(mediaDir,mediaId+(source.hasImage?'.png':'.webm'));
  (async()=>{
    try {
      const inMs=source.hasImage?0:clip.inMs,outMs=source.hasImage?source.durationMs:clip.outMs;
      let derived=project.media.find(m=>m.backgroundRemoval?.sourceId===source.id&&m.backgroundRemoval.inMs===inMs&&m.backgroundRemoval.outMs===outMs);
      if(!derived) {
        const result=await renderBackground({source,clip,output,job});
        derived={id:mediaId,name:source.name+' · Sin fondo',path:output,...await probe(output),sha256:await hashFile(output),hasAlpha:true,
          derivedFrom:source.id,backgroundRemoval:{sourceId:source.id,inMs,outMs,frames:result.frames}};
      }
      await serial(async()=>{
        if(job.status==='cancelled')throw Error('Cancelado');
        const current=project.clips.find(c=>c.id===clipId&&c.mediaId===source.id&&c.inMs===clip.inMs&&c.outMs===clip.outMs&&!c.stabilizedId&&!c.reverseSource&&!c.backgroundSource);
        if(!current)throw Error('El clip cambió durante el procesamiento');
        const offsetMs=source.hasImage?0:clip.inMs;
        const restoredTracking={trackingMode:current.trackingMode??null,trackingAnchors:current.trackingAnchors??null,
          trackingFrames:current.trackingFrames??null,trackingQuality:current.trackingQuality??null};
        const changed={...current,mediaId:derived.id,inMs:current.inMs-offsetMs,outMs:current.outMs-offsetMs,
          backgroundSource:{mediaId:source.id,offsetMs,outMs,tracking:restoredTracking},
          trackingMode:null,trackingAnchors:null,trackingFrames:null,trackingQuality:null};
        job.committing=true;
        await save({...project,revision:project.revision+1,
          media:project.media.some(m=>m.id===derived.id)?project.media:[...project.media,derived],
          clips:project.clips.map(c=>c.id===clipId?changed:c)});
      });
      job.status='complete';job.progress=1;job.clipId=clipId;job.committing=false;
    }catch(e) {
      if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}
      await fsp.rm(output,{force:true}).catch(()=>{});
    }
  })();
  return {id,status:job.status,kind:job.kind};
}
const waveformJobs=new Map();
async function waveform(m) {
  if(!m.hasAudio)throw Error('El medio no contiene audio');
  const dir=path.join(data,'waveforms');await fsp.mkdir(dir,{recursive:true});
  const file=path.join(dir,createHash('sha256').update(m.id).digest('hex')+'.json');
  try{return JSON.parse(await fsp.readFile(file,'utf8'));}catch{}
  if(waveformJobs.has(m.id))return waveformJobs.get(m.id);
  const task=new Promise((resolve,reject)=>{
    const bins=Array(1024).fill(0),samples=Math.max(1,Math.round(m.durationMs*8));
    const child=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-i',m.path,'-vn','-ac','1','-ar','8000','-f','s16le','pipe:1'],{windowsHide:true});
    let count=0,carry=Buffer.alloc(0),error='';
    child.stdout.on('data',chunk=>{
      const b=carry.length?Buffer.concat([carry,chunk]):chunk;
      const end=b.length-b.length%2;
      for(let i=0;i<end;i+=2){const bin=Math.min(1023,Math.floor(count++*1024/samples));bins[bin]=Math.max(bins[bin],Math.abs(b.readInt16LE(i))/32768);}
      carry=b.subarray(end);
    });
    child.stderr.on('data',d=>{error=(error+d).slice(-1000);});
    child.on('error',reject);
    child.on('close',code=>code===0?resolve(bins):reject(Error(error||'No se pudo analizar el audio')));
  }).then(async bins=>{await fsp.writeFile(file,JSON.stringify(bins));return bins;});
  waveformJobs.set(m.id,task);
  try{return await task;}finally{waveformJobs.delete(m.id);}
}
function curve(frames,key,start,otherwise) {
  if(!frames?.length)return String(otherwise);
  const f=[...frames].sort((a,b)=>a.timeMs-b.timeMs);
  let expr=String(f.at(-1)[key]);
  for(let i=f.length-2;i>=0;i--) {
    const a=f[i],b=f[i+1],ta=start+a.timeMs/1000,tb=start+b.timeMs/1000;
    if(tb<=ta)continue;
    const p=interpolationExpression(curveFor(a,key),'(t-'+ta+')/('+(tb-ta)+')');
    expr='if(lt(t,'+tb+'),('+a[key]+'+('+b[key]+'-('+a[key]+'))*('+p+')),'+expr+')';
  }
  return 'if(lt(t,'+(start+f[0].timeMs/1000)+'),'+f[0][key]+','+expr+')';
}
function tempoFilters(rate) {
  let result='';
  while(rate>2){result+=',atempo=2';rate/=2;}
  while(rate<0.5){result+=',atempo=0.5';rate/=0.5;}
  if(Math.abs(rate-1)>1e-8)result+=',atempo='+rate;
  return result;
}
function rampAudio(filters,n,clip) {
  const len=clip.outMs-clip.inMs,count=Math.min(48,Math.max(2,Math.ceil(len/400)));
  const smooth=clip.speedCurve.slice(0,-1).filter(p=>p.easing==='smooth').length;
  const subdivisions=smooth?Math.min(8,Math.max(2,Math.floor(64/smooth))):1;
  const smoothCuts=clip.speedCurve.slice(0,-1).flatMap((p,i)=>p.easing==='smooth'?
    Array.from({length:subdivisions-1},(_,j)=>Math.round(len*(p.at+(clip.speedCurve[i+1].at-p.at)*(j+1)/subdivisions)/1000)):[]);
  const candidates=[...new Set([0,len,...Array.from({length:count-1},(_,i)=>Math.round(len*(i+1)/count)),
    ...clip.speedCurve.map(p=>Math.round(len*p.at/1000)),...smoothCuts])].sort((a,b)=>a-b);
  const cuts=smooth?candidates.reduce((a,x)=>{
    if(x===len){if(a.length>1&&len-a.at(-1)<40)a.pop();a.push(x);}
    else if(!a.length||x-a.at(-1)>=40)a.push(x);
    return a;
  },[]):candidates;
  const parts=cuts.length-1,base='ramp'+n;
  const pitch=clip.pitchSemitones??0;
  const pitchChain=pitch?pitchFilters(pitch)+',apad,atrim=duration='+len/1000+',asetpts=PTS-STARTPTS':'';
  filters.push('['+n+':a]aresample=48000,asetpts=PTS-STARTPTS'+noiseReductionFilters(clip.noiseReduction??0)+pitchChain+',asplit='+parts+
    Array.from({length:parts},(_,i)=>'['+base+'in'+i+']').join(''));
  for(let i=0;i<parts;i++) {
    const a=cuts[i],b=cuts[i+1],dt=(sourceToTime(clip,b)-sourceToTime(clip,a))/1000;
    const rate=(b-a)/1000/dt;
    filters.push('['+base+'in'+i+']atrim=start='+a/1000+':end='+b/1000+',asetpts=PTS-STARTPTS'+tempoFilters(rate)+
      ',apad=whole_dur='+dt+',atrim=duration='+dt+',asetpts=PTS-STARTPTS['+base+'part'+i+']');
  }
  filters.push(Array.from({length:parts},(_,i)=>'['+base+'part'+i+']').join('')+'concat=n='+parts+':v=0:a=1['+base+'out]');
  return '['+base+'out]';
}
async function validateExport(options={},source=project) {
  if(!options||typeof options!=='object'||Array.isArray(options))throw Error('Ajustes de exportación inválidos');
  if(!source.clips.length&&!source.titles?.length&&!source.captions?.length) throw Error('No hay contenido para exportar');
  const {resolution=1080,fps=options.format==='gif'?15:(source.frameRate??30),quality='balanced',format='mp4',range,frameMs=0,gifLoop=true,codec='h264',videoKbps=0,audioKbps=0,encoderMode='software',alpha=false}=options;
  if(![480,720,1080,2160,'canvas'].includes(resolution)||!(format==='gif'?gifRates:videoRates).includes(fps)||
    !['small','balanced','high'].includes(quality)||!['mp4','mov','webm','wav','mp3','gif','png'].includes(format)||typeof gifLoop!=='boolean'||
    !validEncoding({format,codec,videoKbps,audioKbps,encoderMode,alpha}))throw Error('Ajustes de exportación inválidos');
  let encoder=alpha&&['mov','webm'].includes(format)?
    (availableAlphaEncoders(await encoderListing())[format]?(format==='mov'?'prores_ks':'libvpx-vp9'):null):
    ['mp4','mov'].includes(format)?(await exportEncoders())[codec]:null;
  if(encoderMode!=='software') {
    const hardware=await hardwareProbe(codec);
    if(hardware.length)encoder=hardware[0];
    else if(encoderMode==='hardware')throw Error('No hay codificador de hardware operativo para '+codec);
  }
  const rate=frameRateExpression(fps);
  if((['mp4','mov','webm'].includes(format))&&!encoder)throw Error('El codificador solicitado no está disponible en FFmpeg');
  if(format==='png'&&(range!=null||!Number.isSafeInteger(frameMs)||frameMs<0||frameMs>=timelineExtent(source)))throw Error('Fotograma fuera del proyecto');
  if(range!=null&&!validWorkRange(range==='work'?source.workRange:range,timelineExtent(source)))throw Error('Rango de exportación inválido');
  return {rate,encoder};
}
async function exportVideo(options={},source=project,internal={}) {
  const snapshot=structuredClone(source);
  const {rate,encoder}=await validateExport(options,snapshot);
  const {resolution=1080,fps=options.format==='gif'?15:(snapshot.frameRate??30),quality='balanced',format='mp4',range,frameMs=0,gifLoop=true,codec='h264',videoKbps=0,audioKbps=0,encoderMode='software',alpha=false}=options;
  const transparent=!!internal.compound||alpha;
  const audioOnly=['wav','mp3'].includes(format);
  const videoOnly=['gif','png'].includes(format);
  const id=randomUUID(), dir=path.join(data,'exports');await fsp.mkdir(dir,{recursive:true});
  if(format==='png'&&(range!=null||!Number.isSafeInteger(frameMs)||frameMs<0||frameMs>=timelineExtent(snapshot)))throw Error('Fotograma fuera del proyecto');
  const exportRange=range==='work'?snapshot.workRange:range;
  if((range!=null&&!validWorkRange(exportRange,timelineExtent(snapshot))))throw Error('Rango de exportación inválido');
  const output=path.join(dir,id+'.'+(internal.compound?'webm':format)), args=['-hide_banner','-y'];
  const filters=[], videos=[],audios=[],polygonMasks=[],animatedMasks=[],hslStreams=[],hslFiles=[],audioFiles=[];let n=0, totalDuration=0,anyVideo=false,anyAudio=false;
  const {width,height}=exportDimensions(snapshot,resolution);
  const solo=hasTrackSolo(snapshot.tracks);
  const ordered=[...snapshot.clips].sort((a,b)=>snapshot.tracks.findIndex(t=>t.id===a.trackId)-snapshot.tracks.findIndex(t=>t.id===b.trackId)||a.startMs-b.startMs);
  for(const clip of ordered) {
    const source=snapshot.media.find(x=>x.id===clip.mediaId);if(!source) throw Error('Medio ausente');
    const smooth=smoothMediaForClip(clip,id=>snapshot.media.find(x=>x.id===id));
    const m=smooth||snapshot.media.find(x=>x.id===clip.stabilizedId&&x.derivedFrom===source.id)||source;
    const track=snapshot.tracks.find(t=>t.id===clip.trackId);
    const settings=clipDefaults(clip),len=duration(clip);if(len<=0) continue;
    const start=clip.startMs/1000, end=(clip.startMs+len)/1000;totalDuration=Math.max(totalDuration,end);
    if(track?.hidden)continue;
    anyVideo ||= !!(m.hasVideo&&track?.kind==='video');
    anyAudio ||= !!(m.hasAudio&&!settings.muted&&trackAudible(track,solo)&&(settings.volumePct>0||clip.volumeKeyframes?.some(k=>k.volumePct>0)));
    if(exportRange&&(clip.startMs+len<=exportRange.startMs||clip.startMs>=exportRange.endMs))continue;
    const needed=(!audioOnly&&m.hasVideo&&track?.kind==='video')||(!videoOnly&&m.hasAudio&&!settings.muted&&trackAudible(track,solo)&&(settings.volumePct>0||clip.volumeKeyframes?.some(k=>k.volumePct>0)));
    if(!needed)continue;
    if(m.offline||!fs.existsSync(m.path))throw Error('Medio sin conexión: '+m.name+'. Reenlázalo antes de exportar.');
    if(m.hasImage)args.push('-loop','1','-framerate','30');
    args.push('-ss',String((clip.inMs-(smooth?clip.smoothMotion.offsetMs:0))/1000),'-t',String((clip.outMs-clip.inMs)/1000));
    if((m.backgroundRemoval||m.compound||m.hasAlpha&&path.extname(m.path).toLowerCase()==='.webm')&&!m.hasImage)
      args.push('-c:v',m.videoCodec==='vp8'?'libvpx':'libvpx-vp9');
    args.push('-i',m.path);
    const fadeIn=settings.fadeInMs/1000,fadeOut=settings.fadeOutMs/1000;
    if(!audioOnly&&m.hasVideo && track?.kind==='video') {
      const bg=settings.canvasBackground,hasBackground=bg.mode!=='none',blurBackground=bg.mode==='blur';
      if(blurBackground)filters.push('['+n+':v]split=2[foregroundsrc'+n+'][backgroundsrc'+n+']');
      const pts=clip.speedCurve?"'"+ptsExpression(clip)+"'":'(PTS-STARTPTS)/'+speed(clip);
      let vf=(blurBackground?'[foregroundsrc'+n+']':'['+n+':v]')+'setpts='+pts+(m.hasImage?',format=rgba':'');
      const sourceCrop=sourceCropFilter(settings.sourceCrop);if(sourceCrop)vf+=','+sourceCrop;
      if(settings.keyColor!=='none') {
        const hex=keyHex(settings.keyColor,settings.keyCustomColor);
        vf+=',format=yuva420p,chromakey=0x'+hex.slice(1)+':'+settings.keySimilarity/100+':'+settings.keyBlend/100;
        const spill=spillFilter(hex,settings.keySimilarity,settings.keyBlend,settings.keySpill);if(spill)vf+=','+spill;
      }
      if(settings.fit==='cover') {
        const x=clip.cropFrames?.length?curve(clip.cropFrames,'x',0,50):String(settings.cropX);
        const y=clip.cropFrames?.length?curve(clip.cropFrames,'y',0,50):String(settings.cropY);
        vf+=',scale='+width+':'+height+':force_original_aspect_ratio=increase,crop='+width+':'+height+":x='(iw-ow)*("+x+")/100':y='(ih-oh)*("+y+")/100'";
      }
      else vf+=',scale='+width+':'+height+':force_original_aspect_ratio=decrease'+(transparent||hasBackground||hasClipSurface(settings.surface)?',format=rgba':'')+',pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2'+(transparent||hasBackground||hasClipSurface(settings.surface)||m.hasImage||m.hasAlpha||settings.keyColor!=='none'?':color=black@0':'');
      vf+=',setsar=1';
      if(settings.flipX)vf+=',hflip';
      if(settings.flipY)vf+=',vflip';
      const loopRotation=loopExpression(settings.loopMotion,'rotation');
      if(loopRotation!=='0') {
        const angles=clip.keyframes?.map(k=>({...k,rotation:k.rotation??settings.rotation}));
        const base=angles?.length?curve(angles,'rotation',0,settings.rotation):String(settings.rotation);
        vf+=",format=yuva420p,rotate=angle='(("+base+")+("+loopRotation+"))*PI/180':ow=iw:oh=ih:c=black@0";
      } else if(clip.keyframes?.some(k=>k.rotation!=null)) {
        const angles=clip.keyframes.map(k=>({...k,rotation:k.rotation??settings.rotation}));
        vf+=",format=yuva420p,rotate=angle='"+curve(angles,'rotation',0,settings.rotation)+"*PI/180':ow=iw:oh=ih:c=black@0";
      } else if(settings.rotation)vf+=',format=yuva420p,rotate='+settings.rotation+'*PI/180:ow=iw:oh=ih:c=black@0';
      const lut=resolveLut(settings.lutId,snapshot.colorLuts||[]);
      if(lut&&settings.lutStrengthKeys.length>1) {
        const name='colorlut-'+id+'-'+n+'.cube';
        await fsp.writeFile(path.join(dir,name),lutCube(lut,100),'utf8');hslFiles.push(name);
        filters.push(vf+',format=gbrap,split=2[lutbase'+n+'][lutinput'+n+']');
        filters.push('[lutinput'+n+']lut3d=file='+name+':interp=trilinear[lutgraded'+n+']');
        const mix='A+(B-A)*('+lutStrengthExpression(settings.lutStrengthKeys)+')/100';
        filters.push('[lutbase'+n+'][lutgraded'+n+"]blend=c0_expr='"+mix+"':c1_expr='"+mix+"':c2_expr='"+mix+"':c3_expr='A':shortest=1[lutout"+n+']');
        vf='[lutout'+n+']null';
      } else if(lut&&(settings.lutStrengthKeys[0]?.strength??settings.lutStrength)) {
        const name='colorlut-'+id+'-'+n+'.cube';
        await fsp.writeFile(path.join(dir,name),lutCube(lut,settings.lutStrengthKeys[0]?.strength??settings.lutStrength),'utf8');hslFiles.push(name);
        vf+=',format=gbrap,lut3d=file='+name+':interp=trilinear';
      }
      if(settings.hslKeys.length>1) {
        const hi=hslStreams.length;hslStreams.push({settings,frames:Math.max(1,Math.ceil(len*fps/1000))});
        filters.push(vf+',format=gbrap[hslpre'+n+']');
        filters.push('[hslpre'+n+']split=2[hslcolor'+n+'][hslalpha'+n+']');
        filters.push('[hslalpha'+n+']alphaextract[hslmask'+n+']');
        filters.push('[hslcolor'+n+']format=gbrp[hslrgb'+n+']');
        filters.push('[hslrgb'+n+'][__HSLANIM_'+hi+'__:v]haldclut=interp=trilinear[hslgraded'+n+']');
        filters.push('[hslgraded'+n+'][hslmask'+n+']alphamerge[hsljoined'+n+']');vf='[hsljoined'+n+']null';
      } else if(hasHsl(hslAt(settings,0))) {
        const name='hsl-'+id+'-'+n+'.cube';
        await fsp.writeFile(path.join(dir,name),hslCube(hslAt(settings,0)),'utf8');hslFiles.push(name);
        vf+=',format=gbrap,lut3d=file='+name+':interp=trilinear';
      }
      const look=settings.colorKeys.length?[colorFilters({look:settings.look}).ffmpeg,animatedGradeFilter(settings)].filter(Boolean).join(','):colorFilters(settings).ffmpeg;
      if(look)vf+=','+look;
      const matched=colorCurveFilter(colorMatchCurves(settings.colorMatch));if(matched)vf+=','+matched;
      if(settings.curveKeys.length>1) {
        const ci=hslStreams.length;hslStreams.push({settings,kind:'curves',frames:Math.max(1,Math.ceil(len*fps/1000))});
        filters.push(vf+',format=gbrap[curvepre'+n+']');
        filters.push('[curvepre'+n+']split=2[curvecolor'+n+'][curvealpha'+n+']');
        filters.push('[curvealpha'+n+']alphaextract[curvemask'+n+']');
        filters.push('[curvecolor'+n+']format=gbrp[curvergb'+n+']');
        filters.push('[curvergb'+n+'][__HSLANIM_'+ci+'__:v]haldclut=interp=trilinear[curvegraded'+n+']');
        filters.push('[curvegraded'+n+'][curvemask'+n+']alphamerge[curvejoined'+n+']');vf='[curvejoined'+n+']null';
      } else {
        const curves=colorCurveFilter(settings.curveKeys[0]?.curves||settings.colorCurves);if(curves)vf+=','+curves;
      }
      vf+=',format=yuva420p';
      for(const effect of effectPasses(settings)) {
        const tag=effect+n,expr='('+effectExpression(settings,effect)+')/100';
        const filter=effect==='blur'?'gblur=sigma='+Math.max(.01,Math.min(width,height)*.012)+':steps=3:planes=7':
          effect==='sharpen'?'unsharp=5:5:1.5:5:5:1.5':effect==='vignette'?'vignette=angle=PI/4':'noise=c0s=40:c0f=t+u';
        filters.push(vf+',split=2[original'+tag+'][effect'+tag+']');
        filters.push('[effect'+tag+']'+filter+',format=yuva420p[filtered'+tag+']');
        const mix="A+(B-A)*("+expr+")";
        filters.push('[original'+tag+'][filtered'+tag+"]blend=c0_expr='"+mix+"':c1_expr='"+mix+"':c2_expr='"+mix+"':c3_expr='A':shortest=1[effectout"+tag+']');
        vf='[effectout'+tag+']null';
      }
      if(settings.extraMasks?.length||['polygon','bezier'].includes(settings.maskType)) {
        let input;
        if(settings.extraMasks?.length) {
          if(hasAnimatedMultiMask(settings)) {
            const mi=animatedMasks.length;animatedMasks.push({settings,multi:true,frames:Math.max(1,Math.ceil(len*fps/1000))});input='__ANIMASK_'+mi+'__';
          } else {
            const key=JSON.stringify(['multi',settings]);let mi=polygonMasks.findIndex(m=>m.key===key);
            if(mi<0){mi=polygonMasks.length;polygonMasks.push({key,multi:settings});}input='__POLYGON_'+mi+'__';
          }
        } else if(settings.maskType==='bezier'&&settings.maskKeyframes?.length>1) {
          const mi=animatedMasks.length;animatedMasks.push({settings,frames:Math.max(1,Math.ceil(len*fps/1000))});
          input='__ANIMASK_'+mi+'__';
        } else {
          const shape=settings.maskType==='bezier'?bezierAt(settings,0):null;
          const points=shape?.points||settings.maskPoints,feather=shape?.feather??settings.maskFeather;
          const key=JSON.stringify([settings.maskType,points,feather]);
          let mi=polygonMasks.findIndex(m=>m.key===key);
          if(mi<0){mi=polygonMasks.length;polygonMasks.push({key,points,feather,bezier:!!shape});}
          input='__POLYGON_'+mi+'__';
        }
        filters.push(vf+'[premask'+n+']');
        filters.push('[premask'+n+']split=2[maskcolor'+n+'][maskalpha'+n+']');
        filters.push('[maskalpha'+n+']alphaextract[originalalpha'+n+']');
        filters.push('['+input+':v]scale='+width+':'+height+',format=gray[shape'+n+']');
        filters.push('[originalalpha'+n+'][shape'+n+"]blend=all_expr='A*("+(!settings.extraMasks?.length&&settings.maskInverted?'255-B':'B')+")/255'[combined"+n+']');
        vf='[maskcolor'+n+'][combined'+n+']alphamerge';
      }
      const mask=settings.extraMasks?.length?'':maskFilter(settings);if(mask)vf+=','+mask;
      const wipe=wipeFilter(settings);if(wipe)vf+=','+wipe;
      else if(fadeIn&&settings.transitionType==='dissolve')vf+=settings.transitionEasing==='linear'?',fade=t=in:st=0:d='+fadeIn+':alpha=1':','+transitionAlphaFilter(settings);
      const shape=shapeFilter(settings);if(shape)vf+=','+shape;
      const motionAlpha=clipMotionExpressions(settings.clipMotion,len,0,'T').opacity;
      if(settings.opacityKeyframes.length>1||motionAlpha!=='1') {
        const alpha=(settings.opacityKeyframes.length>1?curve(settings.opacityKeyframes,'opacityPct',0,100).replace(/\bt\b/g,'T'):String(settings.opacityKeyframes[0]?.opacityPct??settings.opacityPct))+'*('+motionAlpha+')';
        vf+=",format=yuva444p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='alpha(X,Y)*("+alpha+")/100',format=yuva420p";
      } else {
        const opacity=settings.opacityKeyframes[0]?.opacityPct??settings.opacityPct;
        if(opacity!==100)vf+=",lut=a='val*"+opacity+"/100'";
      }
      if(fadeIn&&isDip(settings.transitionType))vf+=settings.transitionEasing==='linear'?',fade=t=in:st='+fadeIn/2+':d='+fadeIn/2+':alpha=1':','+transitionAlphaFilter(settings,true);
      const spin=spinFilter(settings);if(spin)vf+=','+spin;
      if(fadeOut)vf+=',fade=t=out:st='+Math.max(0,len/1000-fadeOut)+':d='+fadeOut+':alpha=1';
      vf+=',setpts=PTS+'+start+'/TB';
      const zoom=transitionScale(settings,start),motionScale=clipMotionExpressions(settings.clipMotion,len,start).scale;
      const loopScale=loopExpression(settings.loopMotion,'scale',start);
      if(clip.keyframes?.length||zoom||motionScale!=='1'||loopScale!=='1') {const s='('+curve(clip.keyframes,'scale',start,1)+')'+(zoom?'*'+zoom:'')+'*('+motionScale+')*('+loopScale+')';vf+=",scale=w='max(2,trunc("+width+"*("+s+")/2)*2)':h='max(2,trunc("+height+"*("+s+")/2)*2)':eval=frame";}
      if(hasBackground) {
        let bf;
        if(blurBackground) {
          const scale=canvasBlurScale(bg),bw=Math.ceil(width*scale/2)*2,bh=Math.ceil(height*scale/2)*2;
          bf='[backgroundsrc'+n+']setpts='+pts+',scale='+bw+':'+bh+':force_original_aspect_ratio=increase,crop='+bw+':'+bh+',crop='+width+':'+height+',setsar=1';
          if(bg.blur)bf+=',gblur=sigma='+canvasBlurSigma(bg,width,height)+':steps=3';
        } else bf='color=c=0x'+bg.color.slice(1)+':s='+width+'x'+height+':r='+rate+':d='+len/1000;
        bf+=',format=yuva420p';
        if(fadeIn)bf+=',fade=t=in:st=0:d='+fadeIn+':alpha=1';
        if(fadeOut)bf+=',fade=t=out:st='+Math.max(0,len/1000-fadeOut)+':d='+fadeOut+':alpha=1';
        bf+=',setpts=PTS+'+start+'/TB';
        filters.push(bf+'[vbg'+n+']');
        videos.push({n,id:clip.id+'-canvas',label:'vbg'+n,suborder:-1,trackId:clip.trackId,startMs:clip.startMs,start,end,settings:{},blendMode:'normal'});
      }
      filters.push(vf+'[v'+n+']');videos.push({n,id:clip.id,label:'v'+n,trackId:clip.trackId,startMs:clip.startMs,start,end,len,keyframes:clip.keyframes,blendMode:settings.blendMode,settings});
    }
    if(!videoOnly&&m.hasAudio&&!settings.muted&&trackAudible(track,solo)&&(settings.volumePct>0||clip.volumeKeyframes?.some(k=>k.volumePct>0))) {
      const pitch=settings.pitchSemitones?pitchFilters(settings.pitchSemitones)+',apad,atrim=duration='+(clip.outMs-clip.inMs)/1000+',asetpts=PTS-STARTPTS':'';
      let af=clip.speedCurve?rampAudio(filters,n,clip)+'anull':'['+n+':a]aresample=48000,asetpts=PTS-STARTPTS'+noiseReductionFilters(settings.noiseReduction)+pitch+tempoFilters(speed(clip));
      let automationFile='';
      if(settings.audioMixKeys.length>1) {
        automationFile='audio-'+id+'-'+n+'.txt';audioFiles.push(automationFile);
        await fsp.writeFile(path.join(dir,automationFile),audioMixCommands(settings.audioMix,settings.audioMixKeys,'eq'+n+'_'),'utf8');
      }
      af+=audioMixFilters(settings.audioMix,settings.audioMixKeys,automationFile,'eq'+n+'_');
      af=appendEchoFilters(filters,af,settings.audioEcho,n,len);
      af+=trackPanFilters(track);
      const gain=Math.pow(10,settings.gainDb/20)*trackGain(track);
      if(clip.volumeKeyframes?.length||clip.duckKeyframes?.length) {
        const v=clip.volumeKeyframes?.length?curve(clip.volumeKeyframes,'volumePct',0,100):String(settings.volumePct);
        const d=clip.duckKeyframes?.length?curve(clip.duckKeyframes,'volumePct',0,100):'100';
        af+=",volume='("+v+")/100*("+d+")/100*"+gain+"':eval=frame";
      } else af+=',volume='+settings.volumePct/100*gain;
      if(fadeIn)af+=',afade=t=in:st=0:d='+fadeIn+':curve='+(settings.audioFadeInCurve==='equalPower'?'qsin':'tri');
      const audioOut=Math.max(fadeOut,settings.audioTailMs/1000);
      if(audioOut)af+=',afade=t=out:st='+Math.max(0,len/1000-audioOut)+':d='+audioOut+':curve='+(settings.audioFadeOutCurve==='equalPower'?'qsin':'tri');
      filters.push(af+',adelay='+Math.round(start*1000)+'|'+Math.round(start*1000)+'[a'+n+']');audios.push('a'+n);
    }
    n++;
  }
  for(const [i,m] of polygonMasks.entries()) {
    const factor=Math.min(1,2048/Math.max(width,height)),w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor));
    const pixels=m.multi?rasterizeMultiMask(m.multi,0,w,h):(m.bezier?rasterizeBezier:rasterizePolygon)(m.points,m.feather,w,h),name='mask-'+id+'-'+i+'.pgm';
    await fsp.writeFile(path.join(dir,name),Buffer.concat([Buffer.from('P5\n'+w+' '+h+'\n255\n'),Buffer.from(pixels)]));
    args.push('-loop','1','-framerate',rate,'-i',name);
    for(let j=0;j<filters.length;j++)filters[j]=filters[j].replaceAll('__POLYGON_'+i+'__',String(n+i));
  }
  const maskSize=Math.min(width,height)>=2160?1024:768;
  const maskServers=[],maskWorkers=[],maskSockets=[];
  let child,job;
  for(const [i,m] of animatedMasks.entries()) {
    const server=net.createServer();
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    maskServers.push(server);
    server.once('connection',socket=>{
      maskSockets.push(socket);server.close();
      const worker=new Worker(new URL('./mask-worker.mjs',import.meta.url),{workerData:{...m,fps,size:maskSize}});
      maskWorkers.push(worker);
      socket.on('error',()=>{void worker.terminate();});
      socket.on('close',()=>{void worker.terminate();});
      worker.on('message',msg=>{
        if(msg.done){socket.end();return;}
        if(!socket.destroyed)socket.write(Buffer.from(msg.data),e=>{if(e)void worker.terminate();else worker.postMessage('next');});
      });
      worker.on('error',e=>{if(job)job.error=e.message;child?.kill();});
      worker.postMessage('next');
    });
    args.push('-f','rawvideo','-pixel_format','gray','-video_size',maskSize+'x'+maskSize,'-framerate',rate,'-i','tcp://127.0.0.1:'+server.address().port);
    for(let j=0;j<filters.length;j++)filters[j]=filters[j].replaceAll('__ANIMASK_'+i+'__',String(n+polygonMasks.length+i));
  }
  for(const [i,m] of hslStreams.entries()) {
    const server=net.createServer();
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    maskServers.push(server);
    server.once('connection',socket=>{
      maskSockets.push(socket);server.close();
      const worker=new Worker(new URL('./hsl-worker.mjs',import.meta.url),{workerData:{...m,fps}});maskWorkers.push(worker);
      socket.on('error',()=>{void worker.terminate();});socket.on('close',()=>{void worker.terminate();});
      worker.on('message',msg=>{if(msg.done){socket.end();return;}
        if(!socket.destroyed)socket.write(Buffer.from(msg.data),e=>{if(e)void worker.terminate();else worker.postMessage('next');});});
      worker.on('error',e=>{if(job)job.error=e.message;child?.kill();});worker.postMessage('next');
    });
    args.push('-f','rawvideo','-pixel_format','rgb24','-video_size',HSL_HALD_SIDE+'x'+HSL_HALD_SIDE,'-framerate',rate,'-i','tcp://127.0.0.1:'+server.address().port);
    for(let j=0;j<filters.length;j++)filters[j]=filters[j].replaceAll('__HSLANIM_'+i+'__',String(n+polygonMasks.length+animatedMasks.length+i));
  }
  if(internal.compound&&internal.durationMs)totalDuration=Math.max(totalDuration,internal.durationMs/1000);
  if(!videoOnly&&exportRange&&!audios.length&&anyAudio) {
    filters.push('anullsrc=r=48000:cl=stereo,atrim=duration='+Math.max(totalDuration,exportRange.endMs/1000)+'[silentaudio]');audios.push('silentaudio');
  }
  if(!audioOnly&&!videos.length&&!(exportRange&&anyVideo)&&!snapshot.titles?.length&&!snapshot.captions?.length)
    throw Error('Se requiere video, títulos o subtítulos');
  if(audioOnly&&!audios.length)throw Error('No hay audio activo para exportar');
  if(!audioOnly) {
  for(const text of [...(snapshot.captions||[]),...(snapshot.titles||[])])totalDuration=Math.max(totalDuration,text.endMs/1000);
  for(const a of snapshot.adjustments||[])totalDuration=Math.max(totalDuration,a.endMs/1000);
  filters.unshift('color=c='+(transparent?'black@0':'black')+':s='+width+'x'+height+':r='+rate+':d='+totalDuration+
    (transparent?',format=yuva420p':'')+'[base]');
  const order=new Map(snapshot.tracks.map((t,i)=>[t.id,i]));
  const adjustments=(snapshot.adjustments||[]).filter(a=>a.enabled&&!snapshot.tracks.find(t=>t.id===a.trackId)?.hidden)
    .map(a=>({...a,adjustment:true}));
  let last='base';for(const v of [...videos,...adjustments].sort((a,b)=>visualCompare(order,a,b))){
    if(v.adjustment) {
      const filter=v.videoEffect?videoEffectFilter(v.videoEffect,width,height):v.censor?(v.censor.mode==='solid'?'drawbox=color=black:t=fill':
        'gblur=sigma='+censorSigma(width,height,v.censor.strength)+':steps=3'):adjustmentFilters(v,width,height);
      if(!filter)continue;
      const k=adjustments.indexOf(v),next='adjustout'+k;
      if(transparent) {
        filters.push('['+last+']format=yuva420p,split=2[adjustcolor'+k+'][adjustalpha'+k+']');
        filters.push('[adjustalpha'+k+']alphaextract[adjustmask'+k+']');
      }
      filters.push('['+(transparent?'adjustcolor'+k:last)+']format=yuv420p,split=2[adjustbase'+k+'][adjustsrc'+k+']');
      filters.push('[adjustsrc'+k+']'+filter+',format=yuv420p[adjustfx'+k+']');
      const effect=v.videoEffect?"A+(B-A)*("+videoEffectExpression(v.videoEffect,v.startMs/1000)+")":
        v.censor?"A+(B-A)*("+censorMaskExpression(v.censor,v.startMs/1000)+")":"B";
      filters.push("[adjustbase"+k+"][adjustfx"+k+"]blend=all_expr='if(between(T,"+v.startMs/1000+","+v.endMs/1000+"),"+effect+",A)':shortest=1["+(transparent?'adjustgraded'+k:next)+"]");
      if(transparent)filters.push('[adjustgraded'+k+'][adjustmask'+k+']alphamerge,format=yuva420p['+next+']');
      last=next;continue;
    }
    const next='out'+v.label;let pos='';
    if(v.keyframes?.length||v.settings.clipMotion||v.settings.loopMotion||((v.settings.fadeInMs||0)>0&&(isSlide(v.settings.transitionType)||hasScaleMotion(v.settings.transitionType)))) {
      const x=curve(v.keyframes,'x',v.start,0),y=curve(v.keyframes,'y',v.start,0),offset=slideOffset(v.settings,v.start);
      const motion=clipMotionExpressions(v.settings.clipMotion,v.len,v.start);
      const lx=loopExpression(v.settings.loopMotion,'x',v.start),ly=loopExpression(v.settings.loopMotion,'y',v.start);
      pos="x='(W-w)/2+W*(("+x+")+ ("+offset.x+")+("+motion.x+")+("+lx+"))':y='(H-h)/2+H*(("+y+")+ ("+offset.y+")+("+motion.y+")+("+ly+"))':";
    }
    const blend=blendFilter(v.blendMode),enable='enable=between(t\\,'+v.start+'\\,'+v.end+')';
    if(v.settings.fadeInMs&&isDip(v.settings.transitionType)) {
      const k=v.n,half=v.settings.fadeInMs/2000,finish=v.start+half*2;
      const dipAlpha=v.settings.transitionEasing==='linear'?'format=yuva420p,fade=t=in:st='+v.start+':d='+half+':alpha=1':
        "format=yuva444p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='255*min(1,2*("+transitionExpression(v.settings,'T',v.start)+"))',format=yuva420p";
      filters.push('color=c='+(v.settings.transitionType==='dipBlack'?'black':'white')+':s='+width+'x'+height+':r='+rate+':d='+totalDuration+','+dipAlpha+'[dip'+k+']');
      filters.push('['+last+'][dip'+k+']overlay='+(transparent?'format=auto:':'')+'enable=between(t\\,'+v.start+'\\,'+finish+'):eof_action=pass[withdip'+k+']');
      last='withdip'+k;
    }
    let alignedSurface=null;
    if(hasClipSurface(v.settings.surface)) {
      const k=v.n;
      filters.push('color=c=black@0:s='+width+'x'+height+':r='+rate+':d='+totalDuration+',format=yuva420p[surfacebase'+k+']');
      filters.push('[surfacebase'+k+']['+v.label+']overlay='+pos+'format=auto:'+enable+':eof_action=pass[surfacealigned'+k+']');
      const graph=surfaceGraph(v.settings.surface,{width,height,rate,duration:totalDuration,index:k,input:'surfacealigned'+k});
      filters.push(...graph.filters);alignedSurface=graph.output;
    }
    if(!blend&&alignedSurface)filters.push('['+last+']['+alignedSurface+']overlay=format=auto:eof_action=pass['+next+']');
    else if(!blend)filters.push('['+last+']['+v.label+']overlay='+(transparent?'format=auto:':'')+pos+enable+':eof_action=pass['+next+']');
    else {
      const k=v.n;
      if(!alignedSurface) {
        filters.push('color=c=black@0:s='+width+'x'+height+':r='+rate+':d='+totalDuration+',format=yuva420p[transparent'+k+']');
        filters.push('[transparent'+k+']['+v.label+']overlay='+pos+'format=auto:'+enable+':eof_action=pass[aligned'+k+']');
      }
      if(transparent) {
        const fg=alignedSurface||'aligned'+k;
        filters.push('['+last+']format=gbrap,split=3[blendbase'+k+'][blendbg'+k+'][blendba'+k+']');
        filters.push('[blendba'+k+']alphaextract,format=gbrp[blendbm'+k+']');
        filters.push('[blendbg'+k+']format=gbrp[blendbc'+k+']');
        filters.push('['+fg+']format=gbrap,split=2[blendfc'+k+'][blendfa'+k+']');
        filters.push('[blendfa'+k+']alphaextract[blendfm'+k+']');
        filters.push('[blendfc'+k+']format=gbrp,split=2[blendfr'+k+'][blendfx'+k+']');
        filters.push('[blendbc'+k+'][blendfx'+k+']'+blend+'[blendmix'+k+']');
        filters.push('[blendfr'+k+'][blendmix'+k+'][blendbm'+k+']maskedmerge[blendeff'+k+']');
        filters.push('[blendeff'+k+'][blendfm'+k+']alphamerge,format=yuva420p[blendfg'+k+']');
        filters.push('[blendbase'+k+'][blendfg'+k+']overlay=format=auto:eof_action=pass,format=yuva420p['+next+']');
      } else {
      filters.push('['+(alignedSurface||'aligned'+k)+']split=2[foreground'+k+'][alpha'+k+']');
      filters.push('[alpha'+k+']alphaextract,format=gbrp[maskblend'+k+']');
      filters.push('[foreground'+k+']format=gbrp[fg'+k+']');
      filters.push('['+last+']format=gbrp,split=2[bg1'+k+'][bg2'+k+']');
      filters.push('[bg1'+k+'][fg'+k+']'+blend+'[mixed'+k+']');
      filters.push('[bg2'+k+'][mixed'+k+'][maskblend'+k+']maskedmerge,format=yuv420p['+next+']');
      }
    }
    last=next;}
  if(snapshot.captions?.length||snapshot.titles?.length) {
    const copiedFonts=new Map();
    const exportFont=async typography=>{
      const v=typography||defaultTypography(),name=typographyFontFile(v);
      if(copiedFonts.has(name))return copiedFonts.get(name);
      const bundled=path.join(root,'assets','fonts',name);
      const override=v.font==='sans'&&v.weight==='regular'&&process.env.BLOODCUT_FONT;
      const font=override&&fs.existsSync(override)?override:bundled;
      const local='font-'+id+'-'+name;
      await fsp.copyFile(font,path.join(dir,local));audioFiles.push(local);copiedFonts.set(name,local);return local;
    };
    let titleIndex=0;
    for(const t of snapshot.titles||[]) {
      if(t.reveal){
        const name='reveal-title-'+id+'-'+titleIndex+'.ass',next='titleout'+titleIndex++;
        const fontData=await fsp.readFile(path.join(dir,await exportFont(t.typography)));
        await fsp.writeFile(path.join(dir,name),textRevealAss(t,{kind:'title',width,height,fps,fontData}),'utf8');audioFiles.push(name);
        filters.push('['+last+']ass=filename='+name+':fontsdir=.'+(transparent?':alpha=1':'')+'['+next+']');last=next;continue;
      }
      const name='title-'+id+'-'+titleIndex+'.txt',next='titleout'+titleIndex++;
      await fsp.writeFile(path.join(dir,name),t.text,'utf8');
      const size=Math.round(t.size*width/1080);
      const motion=titleMotionExpr(t);
      const fontName=await exportFont(t.typography);
      filters.push('['+last+']drawtext=fontfile='+fontName+':textfile='+name+':expansion=none'+textSizeFilter(size,motion)+':fontcolor='+titleFfmpegColor(t.color)+':box='+(t.box?1:0)+typographyFilters(t.typography,width/1080)+':x=\''+motion.x+'\':y=\''+motion.y+'\''+(motion.alpha?':alpha=\''+motion.alpha+'\'':'')+':enable=between(t\\,'+(t.startMs/1000)+'\\,'+(t.endMs/1000)+')['+next+']');last=next;
    }
    let k=0;const captionBottoms=captionOffsets(snapshot.captions||[]),wordCaptions=[],wordFontData=new Map();
    for(const c of snapshot.captions) {
      if(!Number.isSafeInteger(c.startMs)||!Number.isSafeInteger(c.endMs)||typeof c.text!=='string') continue;
      if(c.reveal){
        const name='reveal-caption-'+id+'-'+k+'.ass',next='captionout'+k++;
        const fontData=await fsp.readFile(path.join(dir,await exportFont(c.typography)));
        await fsp.writeFile(path.join(dir,name),textRevealAss(c,{kind:'caption',width,height,fps,bottom:captionBottoms.get(c.id)||150,fontData}),'utf8');audioFiles.push(name);
        filters.push('['+last+']ass=filename='+name+':fontsdir=.'+(transparent?':alpha=1':'')+'['+next+']');last=next;continue;
      }
      if(c.wordHighlight) {
        const typography=c.typography||defaultTypography(),file=typographyFontFile(typography);
        if(!wordFontData.has(file))wordFontData.set(file,await fsp.readFile(path.join(dir,await exportFont(typography))));
        wordCaptions.push(c);continue;
      }
      const name='caption-'+id+'-'+k+'.txt'; await fsp.writeFile(path.join(dir,name),c.text,'utf8');
      const next='captionout'+k++;
      const size=Math.round((c.style==='bold'?76:60)*width/1080),color=c.style==='highlight'?'yellow':'white';
      const fontName=await exportFont(c.typography);
      const bottom=Math.round((captionBottoms.get(c.id)||150)*width/1080),motion=captionMotionExpr(c,bottom);
      filters.push('['+last+']drawtext=fontfile='+fontName+':textfile='+name+':expansion=none'+textSizeFilter(size,motion)+':fontcolor='+color+':box=1'+typographyFilters(c.typography||{...defaultTypography(),boxOpacity:c.style==='highlight'?80:65},width/1080)+
        ":x='"+(motion?.x||'(w-tw)/2')+"':y='"+(motion?.y||'h-th-'+bottom)+"'"+(motion?":alpha='"+motion.alpha+"'":'')+':enable=between(t\\,'+(c.startMs/1000)+'\\,'+(c.endMs/1000)+')['+next+']');last=next;
    }
    if(wordCaptions.length) {
      const name='words-'+id+'.ass';
      await fsp.writeFile(path.join(dir,name),captionWordsAss(wordCaptions,{width,height,fps,bottoms:captionBottoms,fontData:wordFontData}),'utf8');
      audioFiles.push(name);
      filters.push('['+last+']ass=filename='+name+':fontsdir=.'+(transparent?':alpha=1':'')+'[wordcaptionout]');last='wordcaptionout';
    }
  }
  if(exportRange) {
    filters.push('['+last+']trim=start='+exportRange.startMs/1000+':end='+exportRange.endMs/1000+',setpts=PTS-STARTPTS[rangevideo]');last='rangevideo';
  }
  if(format==='png') {
    filters.push('['+last+']trim=start='+frameSeconds(frameAtMs(frameMs,fps),fps)+',setpts=PTS-STARTPTS[stillframe]');last='stillframe';
  }
  args.push('-filter_complex',filters.join(';'),'-map','['+last+']');
  }
  if(audios.length) { // Audio mixing needs to be in the same filter graph.
    const padDuration=exportRange?Math.max(totalDuration,exportRange.endMs/1000):totalDuration;
    filters.push(audios.map(a=>'['+a+']').join('')+'amix=inputs='+audios.length+':duration=longest:normalize=0'+(audioOnly||exportRange?',apad=whole_dur='+padDuration:'')+(exportRange?'[rangemix]':'[aout]'));
    if(exportRange)filters.push('[rangemix]atrim=start='+exportRange.startMs/1000+':end='+exportRange.endMs/1000+',asetpts=PTS-STARTPTS[aout]');
    if(audioOnly)args.push('-filter_complex',filters.join(';'));
    else args[args.indexOf('-filter_complex')+1]=filters.join(';');
    args.push('-map','[aout]','-c:a',internal.compound||format==='webm'?'libopus':format==='wav'?'pcm_s16le':format==='mp3'?'libmp3lame':'aac');
  }
  const outputDuration=exportRange?(exportRange.endMs-exportRange.startMs)/1000:totalDuration;
  args.push('-t',String(outputDuration));
  const gifSource=path.join(dir,id+'-source.mkv'),gifPalette=path.join(dir,id+'-palette.png');
  if(internal.compound)args.push('-r',rate,'-c:v','libvpx-vp9','-deadline','good','-cpu-used','4','-row-mt','1','-pix_fmt','yuva420p','-auto-alt-ref','0','-crf','18','-b:v','0');
  else if(format==='gif')args.push('-r',rate,'-an','-c:v','ffv1','-level','3','-pix_fmt','bgr0');
  else if(format==='png')args.push('-an','-frames:v','1','-c:v','png','-threads','1',...(alpha?['-pix_fmt','rgba']:[]));
  else if(alpha&&format==='mov')args.push('-r',rate,'-c:v','prores_ks','-profile:v',quality==='high'?'5':'4','-pix_fmt','yuva444p10le','-movflags','+faststart');
  else if(alpha&&format==='webm')args.push('-r',rate,'-c:v','libvpx-vp9','-deadline','good','-cpu-used','4','-row-mt','1','-pix_fmt','yuva420p','-auto-alt-ref','0','-crf',quality==='high'?'15':quality==='small'?'35':'24','-b:v','0');
  else if(!audioOnly)args.push('-r',rate,...videoEncoderArgs(codec,encoder,quality,videoKbps));
  if(!transparent&&!audioOnly&&!videoOnly&&codec!=='av1'&&!/_(nvenc|qsv|amf)$/.test(encoder||'')&&snapshot.clips.some(c=>effectPasses(c).includes('grain')))args.push('-tune','grain');
  if(audioKbps)args.push('-b:a',audioKbps+'k');
  else if(format==='mp3')args.push('-b:a',quality==='high'?'320k':quality==='small'?'128k':'192k');
  // Keep large filter graphs within Windows command-line limits.
  const filterIndex=args.indexOf('-filter_complex'),filterScript='filters-'+id+'.txt';
  if(filterIndex>=0) {
    await fsp.writeFile(path.join(dir,filterScript),args[filterIndex+1],'utf8');
    args.splice(filterIndex,2,await filterGraphFileOption(),filterScript);
  }
  args.push('-progress','pipe:1',format==='gif'?gifSource:output);
  child=spawn(process.env.FFMPEG||'ffmpeg',args,{windowsHide:true,cwd:dir});
  job={id,status:'running',progress:0,output,child,encoder,format:internal.compound?'webm':format};jobs.set(id,job);
  child.stdout.on('data',d=>{for(const match of d.toString().matchAll(/out_time_us=(\d+)/g)) job.progress=Math.min(.99,+match[1]/1e6/outputDuration*(format==='gif' ? .65 : 1));});
  let err='';child.stderr.on('data',d=>{err=(err+d).slice(-4000);});
  child.on('error',e=>{job.status='failed';job.error=e.message;});
  child.on('close',async code=>{
    for(const w of maskWorkers)void w.terminate();for(const s of maskSockets)s.destroy();for(const s of maskServers)s.close();
    for(const name of [filterScript,...hslFiles,...audioFiles,...polygonMasks.map((_,i)=>'mask-'+id+'-'+i+'.pgm')])void fsp.rm(path.join(dir,name),{force:true}).catch(()=>{});
    if(code!==0&&encoderMode==='auto'&&/_(nvenc|qsv|amf)$/.test(encoder||'')&&job.status==='running') {
      // Rebuild the graph for software, including any streamed masks and LUTs.
      let retry;
      try {
        retry=await exportVideo({...options,encoderMode:'software'},snapshot,internal);
        const fallback=jobs.get(retry.id);job.child=fallback.child;job.encoder=fallback.encoder;
        job.cancel=()=>cancelJob(retry.id);
        if(job.status==='cancelled')cancelJob(retry.id);
        while(fallback.status==='running') {
          job.progress=fallback.progress;await new Promise(r=>setTimeout(r,200));
        }
        if(job.status==='cancelled'||fallback.status==='cancelled') {
          job.status='cancelled';await fsp.rm(fallback.output,{force:true}).catch(()=>{});return;
        }
        if(fallback.status!=='complete')throw Error(fallback.error||'Falló la exportación por software');
        await fsp.rm(output,{force:true}).catch(()=>{});await fsp.rename(fallback.output,output);
        job.status='complete';job.progress=1;
      } catch(e) {if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}}
      finally {if(retry)jobs.delete(retry.id);}
      return;
    }
    if(format==='gif') {
      try {
        if(code!==0)throw Error(err||'Falló la composición del GIF');
        const stage=(argv,lo,hi)=>new Promise((resolve,reject)=>{
          if(job.status==='cancelled'){reject(Error('Exportación cancelada'));return;}
          const proc=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-y',...argv,'-progress','pipe:1'],{windowsHide:true});
          job.child=proc;let error='';
          proc.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g))job.progress=Math.max(job.progress,Math.min(hi,lo+(hi-lo)*Number(m[1])/1e6/outputDuration));});
          proc.stderr.on('data',d=>{error=(error+d).slice(-4000);});
          proc.on('error',reject);proc.on('close',c=>c===0?resolve():reject(Error(error||'Falló la conversión GIF')));
        });
        const colors={small:128,balanced:192,high:256}[quality];
        await stage(['-i',gifSource,'-vf','palettegen=stats_mode=full:max_colors='+colors,'-frames:v','1','-threads','1',gifPalette],.65,.8);
        job.progress=.8;
        await stage(['-i',gifSource,'-i',gifPalette,'-filter_complex_threads','1','-filter_complex',
          '[0:v][1:v]paletteuse=dither='+(quality==='small'?'bayer':'sierra2_4a')+':diff_mode=rectangle',
          '-loop',gifLoop?'0':'-1',output],.8,.99);
        code=0;
      } catch(e){code=1;if(!job.error)job.error=e.message;}
      finally {
        await Promise.all([gifSource,gifPalette,...(code!==0||job.status==='cancelled'?[output]:[])].map(f=>fsp.rm(f,{force:true}).catch(()=>{})));
      }
    }
    if(job.status==='cancelled')return;
    job.status=code===0?'complete':'failed';job.progress=code===0?1:job.progress;if(code&&!job.error)job.error=err;
  });
  return {id,status:job.status,encoder:job.encoder};
}
async function createCompound({clipIds,name,mediaId:editId,changes,expectedRevision}) {
  if(!Number.isSafeInteger(expectedRevision)||(!editId&&(typeof name!=='string'||!name.trim()||name.trim().length>120||/[\\/\x00-\x1f]/.test(name))))
    throw Error('Nombre o revisión del compuesto inválidos');
  return serial(async()=>{
    if(project.revision!==expectedRevision)throw Error('Conflicto de revisión. Recarga el proyecto.');
    let working=structuredClone(project),plan,mediaId,clipId;
    const order=[];
    if(editId) {
      const definition=editCompoundDefinition(working,editId,changes);
      working.media=working.media.map(m=>m.id===editId?{...m,compound:definition}:m);
      const affected=new Set([editId]);let more=true;
      while(more){more=false;for(const m of working.media)if(m.compound&&!affected.has(m.id)&&m.compound.clips.some(c=>affected.has(c.mediaId))){affected.add(m.id);more=true;}}
      const visit=id=>{if(order.includes(id))return;const m=working.media.find(x=>x.id===id);
        for(const c of m.compound.clips)if(affected.has(c.mediaId))visit(c.mediaId);
        order.push(id);};
      for(const id of affected)visit(id);
      if(working.clips.some(c=>affected.has(c.mediaId)&&working.tracks.find(t=>t.id===c.trackId)?.locked))
        throw Error('Desbloquea las pistas con instancias del compuesto antes de editarlo');
      mediaId=editId;
    } else {
      plan=planCompound(working,clipIds);mediaId=randomUUID();clipId=randomUUID();
      working.media.push({id:mediaId,name:name.trim(),compound:{version:1,durationMs:plan.durationMs,trackId:plan.trackId,
        clips:plan.clips,tracks:plan.tracks}});
      order.push(mediaId);
    }
    const id=randomUUID();let active=null;
    const job={id,kind:'compound',status:'running',progress:0,cancel:()=>{if(active)cancelJob(active.id);}};
    jobs.set(id,job);
    void (async()=>{
      const files=[];
      try {
        for(const [i,renderId] of order.entries()) {
          if(job.status==='cancelled')throw Error('Creación cancelada');
          const m=working.media.find(x=>x.id===renderId),definition=m.compound;
          const nested={...working,tracks:definition.tracks,clips:definition.clips,titles:[],captions:[],adjustments:[],markers:[],workRange:null};
          const render=await exportVideo({format:'mov',resolution:'canvas',fps:30,quality:'high'},nested,
            {compound:true,durationMs:definition.durationMs});
          active=render;const r=jobs.get(render.id);
          while(r.status==='running'&&job.status==='running') {
            job.progress=(i+r.progress*.95)/order.length;await new Promise(resolve=>setTimeout(resolve,200));
          }
          if(job.status==='cancelled'||r.status==='cancelled') {
            cancelJob(render.id);
            if(r.child&&r.child.exitCode===null&&r.child.signalCode===null)await new Promise(resolve=>r.child.once('close',resolve));
            await fsp.rm(r.output,{force:true}).catch(()=>{});jobs.delete(render.id);throw Error('Creación cancelada');
          }
          if(r.status!=='complete'){jobs.delete(render.id);await fsp.rm(r.output,{force:true}).catch(()=>{});throw Error(r.error||'Falló la composición');}
          const file=path.join(mediaDir,randomUUID()+'.webm');files.push(file);
          await fsp.rename(r.output,file);jobs.delete(render.id);active=null;
          const info=await probe(file),sha256=await hashFile(file);
          const updated={...m,path:file,...info,durationMs:Math.max(info.durationMs,definition.durationMs),hasAlpha:true,sha256,offline:false};
          working.media=working.media.map(x=>x.id===renderId?updated:x);
        }
        await serial(async()=>{
          if(job.status==='cancelled')throw Error('Creación cancelada');
          if(project.revision!==expectedRevision)throw Error('El proyecto cambió durante el render. Vuelve a crear el compuesto.');
          job.committing=true;
          const wrapper=plan?{id:clipId,mediaId,trackId:plan.trackId,startMs:plan.startMs,inMs:0,outMs:plan.durationMs}:null;
          await save({...project,revision:project.revision+1,media:working.media,
            clips:plan?[...project.clips.filter(c=>!plan.ids.includes(c.id)),wrapper]:project.clips});
        });
        job.result={clipId,mediaId};job.progress=1;job.status='complete';
      } catch(e) {
        await Promise.all(files.map(f=>fsp.rm(f,{force:true}).catch(()=>{})));
        if(job.status!=='cancelled'){job.status='failed';job.error=e.message;}
      }
    })();
    return publicJob(job);
  });
}
function publicJob(j){return j&&{id:j.id,kind:j.kind||'export',format:j.format,encoder:j.encoder,status:j.status,progress:j.progress,error:j.error,clipId:j.clipId,quality:j.quality,mediaId:j.mediaId,profile:j.profile,result:j.result,
  download:j.status==='complete'&&!j.kind?'/api/export/'+j.id:null};}
function cancelJob(id) {
  const j=jobs.get(id);if(!j)return null;
  if(!j.committing&&['running','queued'].includes(j.status)){
    j.status='cancelled';j.child?.kill();for(const child of j.children||[])child.kill();
    if(j.cancel)j.cancel();else j.worker?.terminate();
  }
  return j;
}
const exportQueue=await createExportQueue({
  directory:path.join(data,'export-queue'),
  start:(options,source)=>exportVideo(options,source),
  status:id=>publicJob(jobs.get(id)),
  cancel:cancelJob,
  validate:validateExport,
  restore:async(id,format)=>{
    const output=path.join(data,'exports',id+'.'+format);
    if(!fs.existsSync(output))return false;
    jobs.set(id,{id,format,output,status:'complete',progress:1});return true;
  }
});
const server=http.createServer(async(req,res)=>{
  try {
    const host=req.headers.host||''; if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)) return json(res,403,{error:'Host inválido'});
    const origin=req.headers.origin;if(origin&&!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(origin)) return json(res,403,{error:'Origen inválido'});
    const u=new URL(req.url,'http://127.0.0.1:'+port), p=u.pathname;
    if(p==='/api/session'&&req.method==='GET') return json(res,200,{token});
    if(p.startsWith('/api/pitch-media/')&&req.method==='GET') {
      const key=p.slice('/api/pitch-media/'.length);
      if(!/^[a-f0-9]{64}$/.test(key))return json(res,404,{error:'Audio no disponible'});
      const file=path.join(pitchDir,key+'.flac');
      return fs.existsSync(file)?serveFile(req,res,file):json(res,404,{error:'Audio no disponible'});
    }
    if(p.startsWith('/api/speech-media/')&&req.method==='GET') {
      const file=speech.file(p.slice('/api/speech-media/'.length));
      return file&&fs.existsSync(file)?serveFile(req,res,file):json(res,404,{error:'Vista previa no disponible'});
    }
    const bundleDownload=p==='/api/project/bundle'&&req.method==='GET'&&u.searchParams.get('key')===token;
    if(p.startsWith('/api/') && req.headers['x-bloodcut-token']!==token && !bundleDownload && !p.startsWith('/api/media/') && !p.startsWith('/api/proxy-media/') && !p.startsWith('/api/thumbnail/') && !p.startsWith('/api/film-frame/') && !p.startsWith('/api/export/')) return json(res,403,{error:'Acceso denegado'});
    if(p==='/api/state'&&req.method==='GET') return json(res,200,project);
    if(p==='/api/projects'&&req.method==='GET')return json(res,200,{projects:await projectLibrary.list(project)});
    if(p==='/api/speech/voices'&&req.method==='GET')return json(res,200,await speech.voices());
    if(p==='/api/speech/preview'&&req.method==='POST')return json(res,200,await speech.preview(await body(req)));
    if(p==='/api/speech/commit'&&req.method==='POST')return json(res,200,await importSpeech((await body(req)).id));
    if(p==='/api/speech/generate'&&req.method==='POST') {
      const preview=await speech.preview(await body(req));return json(res,200,await importSpeech(preview.id));
    }
    if(p==='/api/color-match/analyze'&&req.method==='POST')return json(res,200,await analyzeColorMatch(await body(req)));
    if(p==='/api/video-scopes/analyze'&&req.method==='POST')return json(res,200,await analyzeVideoScopes(await body(req)));
    if((p==='/api/pitch-preview'||p==='/api/audio-preview')&&req.method==='POST') {
      const b=await body(req),m=project.media.find(x=>x.id===b.mediaId);
      return json(res,200,{url:await preparePitch(m,b.semitones??0,b.noiseReduction??0)});
    }
    if(p==='/api/recovery'&&req.method==='GET') return json(res,200,{snapshots:await recovery.list(),startupRecovered});
    if(p==='/api/clipboard'&&req.method==='POST') {const b=await body(req);return json(res,200,await serial(()=>captureClips(b)));}
    if(p==='/api/stickers'&&req.method==='GET') return json(res,200,stickers);
    if(p==='/api/title-templates'&&req.method==='GET')return json(res,200,
      [...titleTemplates,...(project.titleTemplates||[])].map(t=>{
        const {id,name,baseId,settings}=resolveTitleTemplate(t.id,project.titleTemplates||[]);
        return {id,name,baseId,settings,builtin:!t.baseId};
      }));
    if(p==='/api/text-styles'&&req.method==='GET')return json(res,200,[...builtinTextStyles,...(project.textStyles||[])]);
    if(p==='/api/proxies'&&req.method==='GET')return json(res,200,await proxies.list(u.searchParams.get('profile')??540));
    if(p==='/api/proxies'&&req.method==='POST'){const b=await body(req);return json(res,200,await proxies.enqueue(b.mediaIds,b.profile??540));}
    if(p==='/api/proxies/cancel'&&req.method==='POST')return json(res,200,proxies.cancel());
    if(p==='/api/proxies/clear'&&req.method==='POST')return json(res,200,await proxies.clear());
    if(p.startsWith('/api/proxy-media/')&&req.method==='GET') {
      const file=await proxies.fileFor(p.split('/').pop(),u.searchParams.get('profile')??540);
      return file?serveFile(req,res,file):json(res,404,{error:'Proxy no disponible'});
    }
    if(p==='/api/captions.srt'&&req.method==='GET') {
      const stamp=n=>{const ms=n%1000,s=Math.floor(n/1000)%60,m=Math.floor(n/60000)%60,h=Math.floor(n/3600000);return [h,m,s].map(x=>String(x).padStart(2,'0')).join(':')+','+String(ms).padStart(3,'0');};
      const srt=(project.captions||[]).map((c,i)=>(i+1)+'\n'+stamp(c.startMs)+' --> '+stamp(c.endMs)+'\n'+c.text+'\n').join('\n');
      res.writeHead(200,{'Content-Type':'application/x-subrip; charset=utf-8','Content-Disposition':'attachment; filename="bloodcut.srt"'});return res.end(srt);
    }
    if(p==='/api/color-luts'&&req.method==='GET')return json(res,200,[...builtinLuts(),...(project.colorLuts||[])].map(({id,name,size})=>({
      id,name,size,builtin:id.startsWith('builtin-'),inUse:project.clips.some(c=>c.lutId===id)
    })));
    if(p==='/api/command'&&req.method==='POST') return json(res,200,await command(await body(req,16*1024*1024)));
    if(p==='/api/scenes'&&req.method==='POST') {const b=await body(req);return json(res,200,await analyzeScenes(b.clipId,b.threshold,b.minGapMs));}
    if(p==='/api/beats'&&req.method==='POST') {const b=await body(req);return json(res,200,await analyzeBeats(b.clipId,b.sensitivity,b.minGapMs));}
    if(p==='/api/montage/analyze'&&req.method==='POST') {
      const b=await body(req);
      return json(res,200,await analyzeBeats(b.audioClipId,b.sensitivity,b.minGapMs,b));
    }
    if(p==='/api/project/bundle'&&req.method==='GET') {
      res.setHeader('Content-Type','application/zip');res.setHeader('Content-Disposition','attachment; filename="BloodCut.bloodcut"');
      res.setHeader('Cache-Control','no-store');
      return await streamProjectBundle(project,mediaDir,res);
    }
    if(p==='/api/project/import'&&req.method==='POST') {
      const revision=Number(req.headers['x-bloodcut-revision']);
      if(req.headers['x-bloodcut-revision']==null||!Number.isSafeInteger(revision)||revision<0)throw Error('Revisión inválida');
      const work=path.join(data,'work');await fsp.mkdir(work,{recursive:true});
      const file=path.join(work,'project-'+randomUUID()+'.zip');
      try {
        await receiveProjectBundle(req,file);
        const result=await importProjectBundle(file,mediaDir,p=>command({type:'openProject',project:p,expectedRevision:revision}));
        return json(res,200,result);
      } finally {await fsp.rm(file,{force:true}).catch(()=>{});}
    }
    if(p==='/api/import'&&req.method==='POST') return json(res,200,await importMedia(req,u.searchParams.get('name')||'',u.searchParams.get('binId')));
    if(p==='/api/relink'&&req.method==='POST') {
      const revision=req.headers['x-bloodcut-revision'];
      if(revision==null)throw Error('Revisión requerida');
      return json(res,200,await relinkMedia(req,u.searchParams.get('id'),u.searchParams.get('name')||'',u.searchParams.get('unverified')==='1',Number(revision)));
    }
    if(p.startsWith('/api/media/')&&req.method==='GET') {const m=project.media.find(x=>x.id===p.split('/').pop());if(!m||m.offline||!fs.existsSync(m.path))return json(res,404,{error:'Medio sin conexión'});return serveFile(req,res,m.path);}
    if(p.startsWith('/api/film-frame/')&&req.method==='GET') {
      const m=project.media.find(x=>x.id===p.split('/').pop());
      if(!m?.hasVideo||m.offline||!fs.existsSync(m.path))return json(res,404,{error:'Medio sin conexión'});
      const file=await filmFrame(m,u.searchParams.get('at'));
      const st=fs.statSync(file);res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':st.size,'Cache-Control':'no-cache'});
      return fs.createReadStream(file).pipe(res);
    }
    if(p.startsWith('/api/thumbnail/')&&req.method==='GET') {
      const m=project.media.find(x=>x.id===p.split('/').pop());if(!m?.hasVideo||m.offline||!fs.existsSync(m.path))return json(res,404,{error:'Miniatura no disponible'});
      const dir=path.join(data,'thumbnails');await fsp.mkdir(dir,{recursive:true});
      const key=createHash('sha256').update(String(m.id)).digest('hex'),file=path.join(dir,key+'.jpg');
      if(!fs.existsSync(file)) {
        const tmp=path.join(dir,key+'-'+randomUUID()+'.jpg');
        try {await exec(process.env.FFMPEG||'ffmpeg',['-v','error',...(m.hasImage?[]:['-ss',String(Math.min(1,m.durationMs/3000))]),'-i',m.path,'-frames:v','1','-vf','scale=160:-2','-y',tmp],{windowsHide:true});await fsp.rename(tmp,file).catch(async()=>fsp.rm(tmp,{force:true}));}
        catch(e){await fsp.rm(tmp,{force:true});throw e;}
      }
      const st=fs.statSync(file);res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':st.size});return fs.createReadStream(file).pipe(res);
    }
    if(p.startsWith('/api/waveform/')&&req.method==='GET') {
      const m=project.media.find(x=>x.id===p.split('/').pop());
      if(!m||m.offline||!fs.existsSync(m.path))return json(res,404,{error:'Medio sin conexión'});
      return json(res,200,await waveform(m));
    }
    if(p==='/api/encoders'&&req.method==='GET') return json(res,200,await exportEncoders());
    if(p==='/api/alpha-encoders'&&req.method==='GET')return json(res,200,availableAlphaEncoders(await encoderListing()));
    if(p==='/api/hardware-encoders'&&req.method==='GET')return json(res,200,{codec:u.searchParams.get('codec'),encoders:await hardwareProbe(u.searchParams.get('codec'))});
    if(p==='/api/export-queue'&&req.method==='GET')return json(res,200,exportQueue.list());
    if(p==='/api/export-queue'&&req.method==='POST'){
      const b=await body(req);return json(res,200,await exportQueue.add({name:b.name,options:b.options,project}));
    }
    if(p==='/api/export-queue/action'&&req.method==='POST'){
      const b=await body(req);
      if(!['pause','resume','cancel','retry','remove'].includes(b.action))throw Error('Acción de cola inválida');
      return json(res,200,await exportQueue.action(b.action,b.id));
    }
    if(p==='/api/export'&&req.method==='POST') return json(res,200,await exportVideo(await body(req)));
    if(p==='/api/compound'&&req.method==='POST')return json(res,200,await createCompound(await body(req)));
    if(p==='/api/smooth-motion'&&req.method==='POST') {const b=await body(req);return json(res,200,await smoothMotion(b.clipId,b.fps));}
    if(p==='/api/stabilize'&&req.method==='POST') {const b=await body(req);return json(res,200,await stabilize(b.clipId,b.strength));}
    if(p==='/api/remove-background'&&req.method==='POST') {const b=await body(req);return json(res,200,await removeBackground(b.clipId));}
    if(p==='/api/reverse'&&req.method==='POST') {const b=await body(req);return json(res,200,await reverseClip(b.clipId));}
    if(p==='/api/normalize'&&req.method==='POST') {const b=await body(req);return json(res,200,await normalizeAudio(b.clipId,b.target));}
    if(p==='/api/duck'&&req.method==='POST') {const b=await body(req);return json(res,200,await duckAudio(b.clipId,b.voiceId,b.depth));}
    if(p==='/api/reframe'&&req.method==='POST') {const b=await body(req);return json(res,200,await autoReframe(b.clipId));}
    if(p==='/api/track-subject'&&req.method==='POST') {const b=await body(req);return json(res,200,await trackReframe(b.clipId,b.anchors,b.mode,b.censor));}
    if(p.startsWith('/api/jobs/')&&req.method==='GET') {const j=jobs.get(p.split('/').pop());return json(res,j?200:404,publicJob(j)||{});}
    if(p.startsWith('/api/cancel/')&&req.method==='POST') {const j=cancelJob(p.split('/').pop());return json(res,j?200:404,publicJob(j)||{});}
    if(p.startsWith('/api/export/')&&req.method==='GET') {const j=jobs.get(p.split('/').pop());if(j?.status!=='complete')return json(res,404,{});return serveFile(req,res,j.output);}
    const base=p.startsWith('/assets/')?path.join(root,'assets'):path.join(root,'public');const rel=p.startsWith('/assets/')?p.slice(8):p==='/'?'index.html':p.slice(1);
    const f=path.resolve(base,decodeURIComponent(rel));if(!f.startsWith(base+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return json(res,404,{error:'No encontrado'});return serveFile(req,res,f);
  } catch(e) {if(!res.headersSent) json(res,400,{error:e.message});else res.destroy();}
});
server.listen(port,'127.0.0.1',()=>{
  fs.writeFileSync(path.join(data,'server.pid'),String(process.pid));
  exportQueue.start();
  console.error('BloodCut http://127.0.0.1:'+port);
});
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{exportQueue.close();server.close();for(const j of jobs.values())if(j.status==='running')j.child?.kill();process.exit(0);});
