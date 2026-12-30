import {speed,duration,clipDefaults,fadeLevel,colorFilters,volumeAt,duckAt,cropAt} from './editing.js';
import {smoothMediaForClip} from './smooth-motion.js';
import {resolveCanvas,validCanvasSize,exportDimensions} from './canvas-formats.js';
import {opacityAt} from './opacity.js';
import {attributeGroups,clipKinds,availableGroups,copyAttributes} from './clip-attributes.js';
import {packTextLanes,textDragTiming,captionOffsets} from './text-timeline.js';
import {timelineExtent,validWorkRange} from './timeline-range.js';
import {drawProcessed} from './chroma.js';
import {setupChromaSampler} from './chroma-sampler.js';
import {hasHsl} from './hsl.js';
import {hslAt} from './hsl-automation.js';
import {setupHslEditor} from './hsl-editor.js';
import {maskStyle,previewWipe} from './masks.js';
import {multiMaskStyle} from './multi-mask.js';
import {setupMultiMaskEditor} from './multi-mask-editor.js';
import {timeToSource,sourceToTime,rateAtSource,sliceCurve} from './retiming.js';
import {titleMotion} from './title-motion.js';
import {setupTitleMotionEditor} from './title-motion-editor.js';
import {setupTextRevealEditor} from './text-reveal-editor.js';
import {revealParts,revealCount} from './text-reveal.js';
import {gifRates,estimatedMegabytes} from './export-settings.js';
import {setupExportPresets} from './export-presets-editor.js';
import {setupExportQueue} from './export-queue-editor.js';
import {setupSpeedRamp} from './speed-ramp-editor.js';
import {sourceCropPixels} from './source-crop.js';
import {setupSourceCrop} from './source-crop-editor.js';
import {setupWelcome} from './welcome.js';
import {resolveLut} from './color-luts.js';
import {lutStrengthAt} from './lut-automation.js';
import {setupColorLuts} from './color-lut-editor.js';
import {setupProjectRecovery} from './project-recovery-editor.js';
import {typographyCss,titlePalette,titleCssColor,defaultTypography} from './typography.js';
import {setupTypographyFields} from './typography-editor.js';
import {sampleTransform,visualBounds,insideVisualBounds} from './visual-transform.js';
import {setupVisualTransform} from './visual-transform-editor.js';
import {setupCanvasGuides} from './canvas-guides-editor.js';
import {setupVideoScopes} from './video-scopes-editor.js';
import {setupProjectLibrary} from './project-library-editor.js';
import {setupTimebaseEditor} from './project-timebase-editor.js';
import {snapFrame,stepFrame,formatTimecode,frameAtMs,frameToMs} from './project-timebase.js';
import {wavFromAudio} from './voiceover.js';
import {setupKeyframeGraph} from './keyframe-graph-editor.js';
import {stickers} from './stickers.js';
import {setupPolygonEditor} from './polygon-editor.js';
import {setupBezierEditor} from './bezier-editor.js';
import {setupMaskBoundsEditor} from './mask-bounds-editor.js';
import {blendModes} from './blending.js';
import {colorCurveCss,colorLutCss} from './color-curves.js';
import {colorMatchCurves} from './color-match.js';
import {setupColorMatch} from './color-match-editor.js';
import {curveOutputLuts} from './curve-automation.js';
import {setupColorCurves} from './color-curve-editor.js';
import {layerEffectsAt,createLayerEffectFilter} from './layer-effects.js';
import {hasClipSurface,createSurfaceFilter} from './clip-surface.js';
import {setupClipSurfaceEditor} from './clip-surface-editor.js';
import {loopAt,defaultLoopMotion} from './loop-motion.js';
import {setupLoopMotionEditor} from './loop-motion-editor.js';
import {setupLayerEffectEditor} from './layer-effect-editor.js';
import {gradeAt} from './color-automation.js';
import {setupColorAutomationEditor} from './color-automation-editor.js';
import {createAudioMixChain} from './audio-mix.js';
import {echoPresets} from './audio-echo.js';
import {trackAudio,hasTrackSolo,trackAudible,trackGain} from './track-audio.js';
import {setupTrackMixer} from './track-mixer.js';
import {setupTrackOrderEditor} from './track-order-editor.js';
import {setupMediaLibrary} from './media-library.js';
import {setupMediaRelink} from './media-relink-editor.js';
import {setupSceneEditor} from './scene-editor.js';
import {setupBeatEditor} from './beat-editor.js';
import {setupBeatMontageEditor} from './beat-montage-editor.js';
import {setupSplitLayoutEditor} from './split-layout-editor.js';
import {setupTextStyleEditor} from './text-style-editor.js';
import {setupTitleTemplates} from './title-template-editor.js';
import {setupTransitionBatch} from './transition-batch-editor.js';
import {setupAudioMixEditor} from './audio-mix-editor.js';
import {setupVolumeEnvelope} from './volume-envelope-editor.js';
import {setupRollEditor} from './roll-edit-editor.js';
import {setupSlideEditor} from './slide-edit-editor.js';
import {rollCandidates,planRoll} from './roll-edit.js';
import {setupRippleTrimEditor} from './ripple-trim-editor.js';
import {planRippleTrim,rippleTrimBounds} from './ripple-trim.js';
import {setupSourceEditor} from './source-editor.js';
import {setupSubjectEditor} from './subject-editor.js';
import {setupProxies} from './proxy-client.js';
import {PreviewCache} from './playback-cache.js';
import {ProcessedFrameCache} from './processed-frame-cache.js';
import {PlaybackMetrics} from './playback-metrics.js';
import {TimelineIndex,IntervalIndex} from './timeline-index.js';
import {transitionMotion,shapePreview} from './transitions.js';
import {clipMotionAt} from './clip-motion.js';
import {setupClipMotionEditor} from './clip-motion-editor.js';
import {createFilmstripRenderer} from './filmstrip.js';
import {maxZoomLevel,timelineContentWidth,timelineZoomFactor,rulerTicks,parseTimelineTime} from './timeline-view.js';
import {setupShortcuts} from './shortcuts.js';
import {magneticGroupTarget} from './magnetic.js';
import {adjustmentCss,censorOverlayStyle,visualCompare} from './adjustments.js';
import {createVideoEffectPreview} from './video-effects.js';
import {setupAdjustmentEditor} from './adjustment-editor.js';
import {setupCensorEditor} from './censor-editor.js';
import {canvasBlurSigma,canvasBlurScale,defaultCanvasBackground} from './canvas-background.js';
import {captionWordParts,wordColorAt} from './caption-words.js';
import {setupCaptionWordsEditor} from './caption-words-editor.js';
import {formatWebVtt} from './webvtt.js';
import {setupCompoundEditor} from './compound-editor.js';
import {setupMulticam} from './multicam-editor.js';
import {setupSpeechEditor} from './speech-editor.js';
function mediaPreviewUrl(id) {
  const url=proxyController.url(id),m=media(id);
  return m?.compound?url+(url.includes('?')?'&':'?')+'v='+m.sha256:url;
}
const $ = id => document.getElementById(id);
const captionWordsEditor=setupCaptionWordsEditor();
const filmstrips=createFilmstripRenderer(()=>timelineViewport());
const fillClipMotion=setupClipMotionEditor({getClip:()=>project?.clips.find(c=>c.id===selected),
  save:(clipId,settings)=>command('setClipSettings',{clipId,settings})});
const titleType=setupTypographyFields('title'),captionType=setupTypographyFields('caption');
const titleMotionEditor=setupTitleMotionEditor();
const captionMotionEditor=setupTitleMotionEditor('caption');
const titleRevealEditor=setupTextRevealEditor('title'),captionRevealEditor=setupTextRevealEditor('caption');
$('title-color').onchange=()=>{$('title-custom-color-row').hidden=$('title-color').value!=='custom';};
for(const [value,label] of Object.entries(blendModes)){const option=document.createElement('option');option.value=value;option.textContent=label;$('blend-mode').append(option);}
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
let token = '', project = null, selected = null, position = 0, playing = false;
let hslPreview=null;
let curvesPreview=null;
let matchPreview=null;
let layerPreview=null,surfacePreview=null,loopPreview=null;
let adjustmentDraft=null,openAdjustment=null,censorEditor=null;
const adjustmentOverlays=new Map();
let audioMixPreview=null;
let volumePreview=null,volumeGraphUpdate=null;
let visualEditor=null,visualDraft=null,visualTitleId=null;
const clipHsl=c=>hslPreview?.id===c.id?hslPreview.settings:hslAt(c,playing?Math.floor((position-c.startMs)/100)*100:position-c.startMs);
const lutOptions=c=>({lut:resolveLut(c.lutId,project?.colorLuts||[]),lutStrength:Math.round(lutStrengthAt(c,position-c.startMs)*100)/100});
const selection=new Set();
let attributeClipboard=null,attributeSourceName='';
let timelineClipboard=null;
let selectedText=null;
let dragContext=null;
function clearDropGuide(){document.querySelectorAll('.drop-guide').forEach(n=>n.remove());}
document.addEventListener('dragend',()=>{dragContext=null;clearDropGuide();});
function magneticDropTime(track,at) {
  if(!track.magnetic||!dragContext||!project)return null;
  const {mediaId,clipId,ids}=dragContext;
  let moving;
  if(mediaId) {
    const m=media(mediaId);if(!m||(track.kind==='video'?!m.hasVideo:!m.hasAudio))return null;
    moving=[{id:'__drag-preview__',mediaId,trackId:track.id,startMs:at,inMs:0,outMs:m.hasImage?5000:m.durationMs}];
  } else {
    const anchor=project.clips.find(c=>c.id===clipId),from=project.tracks.findIndex(t=>t.id===anchor?.trackId),to=project.tracks.findIndex(t=>t.id===track.id);
    if(!anchor)return null;
    moving=project.clips.filter(c=>ids?.includes(c.id)).map(c=>({ ...c,startMs:c.startMs+at-anchor.startMs,
      trackId:anchor.linkId&&c.linkId===anchor.linkId?(c.id===anchor.id?track.id:c.trackId):
        project.tracks[project.tracks.findIndex(t=>t.id===c.trackId)+to-from]?.id}));
    if(moving.some(c=>c.startMs<0||!c.trackId))return null;
  }
  const map=new Map(moving.map(c=>[c.id,c]));
  const after={...project,clips:[...project.clips.filter(c=>!map.has(c.id)),...moving]};
  try{return magneticGroupTarget(project,after,[...map.keys()],mediaId?'__drag-preview__':clipId);}
  catch{return null;}
}
function linkedIds(id) {
  const clip=project?.clips.find(c=>c.id===id);
  return clip?.linkId?project.clips.filter(c=>c.linkId===clip.linkId).map(c=>c.id):id?[id]:[];
}
function selectOnly(id) {selectedText=null;visualTitleId=null;selected=id;selection.clear();for(const key of linkedIds(id))selection.add(key);}
function selectClip(id,extend=false) {
  selectedText=null;visualTitleId=null;
  if(!extend){selectOnly(id);return;}
  if(selection.has(id)){for(const key of linkedIds(id))selection.delete(key);if(!selection.has(selected))selected=[...selection].at(-1)||null;}
  else {for(const key of linkedIds(id))selection.add(key);selected=id;}
}
let lastTick = 0, frame = 0, job = null, poll = null;
let editingCaption = null;
let editingTitle = null, titleSignature = '',captionSignature='';
let editingMarker=null;
let editingKeyClip = null, editingKeyTime = null;
let editingOpacityTime=null,editingOpacityClip=null;
let curveDraft=[];
let stabilizationJob=null,stabilizationPoll=null;
let recording=null,voiceBusy=false;
let audioContext = null;
let trackMixer=null;
let mediaLibrary=null;
const videos = new Map();
const audio = new Map();
const pitchPreviews=new Map();
function pitchPreviewUrl(mediaId,semitones,noiseReduction=0) {
  const key=mediaId+':'+(media(mediaId)?.sha256||'')+':'+semitones+':'+noiseReduction;
  if(!pitchPreviews.has(key)) {
    const item={url:null};pitchPreviews.set(key,item);
    status('Preparando la vista previa de audio…');
    api('/api/audio-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaId,semitones,noiseReduction})})
      .then(result=>{item.url=result.url;if($('status').textContent==='Preparando la vista previa de audio…')status('Vista previa de audio lista');if(project)syncMedia();})
      .catch(e=>{item.error=true;status('No se pudo preparar el audio: '+e.message);});
  }
  return pitchPreviews.get(key).url;
}
const waveforms = new Map();
const previewCache=new PreviewCache();
const processedFrames=new ProcessedFrameCache();
const playbackMetrics=new PlaybackMetrics();
const performancePanel=$('playback-settings');
function showFrameCache() {
  if(!performancePanel.open)return;
  const s=processedFrames.stats();
  $('frame-cache-status').textContent=s.entries+' fotogramas · '+(s.bytes/1048576).toFixed(1)+' / 48 MB · '+s.hits+' reutilizados · '+s.misses+' calculados';
  const p=playbackMetrics.stats();
  $('playback-metrics').textContent=p?'Interfaz · '+p.hz.toFixed(1)+' Hz · p95 '+p.p95Ms.toFixed(1)+' ms · '+p.longFrames+'/'+p.samples+
    ' intervalos > 33 ms · video '+p.dropped+' / '+p.videoFrames+' fotogramas descartados':'Reproduce el proyecto para medir el visor.';
}
performancePanel.addEventListener('toggle',showFrameCache);
$('frame-cache-clear').onclick=()=>{processedFrames.clear();showFrameCache();};
const benchmarkButton=$('preview-benchmark');
benchmarkButton.onclick=async()=>{
  benchmarkButton.disabled=true;$('preview-benchmark-result').textContent='Midiendo imágenes sintéticas…';
  try {
    const {benchmarkProcessedFrames}=await import('./preview-benchmark.js');
    const results=await benchmarkProcessedFrames();
    $('preview-benchmark-result').textContent=results.map(r=>r.width+' × '+r.height+' · '+r.coldMs.toFixed(1)+' ms / '+r.cachedMs.toFixed(1)+' ms en caché'+(r.identical?'':' · diferencia de píxeles')).join(' | ');
  } catch(e){$('preview-benchmark-result').textContent='No se pudo medir: '+e.message;}
  finally{benchmarkButton.disabled=false;}
};
setInterval(showFrameCache,1000);
const pendingPlayback=new WeakSet();
function setPlayback(element,shouldPlay) {
  if(!shouldPlay){if(!element.paused)element.pause();return;}
  if(element.paused&&!pendingPlayback.has(element)) {
    pendingPlayback.add(element);element.play().catch(()=>{}).finally(()=>pendingPlayback.delete(element));
  }
}
let indexOwner=undefined,timelineIndex=null,captionIndex=null,titleIndex=null,adjustmentIndex=null,
  mediaIndex=new Map(),trackIndex=new Map(),trackOrder=new Map(),trackClips=new Map(),trackAdjustments=new Map(),captionBottoms=new Map(),projectEnd=0;
function indexProject() {
  if(indexOwner===project)return;
  indexOwner=project;mediaIndex=new Map((project?.media||[]).map(m=>[m.id,m]));
  trackIndex=new Map((project?.tracks||[]).map(t=>[t.id,t]));trackOrder=new Map((project?.tracks||[]).map((t,i)=>[t.id,i]));
  trackClips=new Map();trackAdjustments=new Map();
  for(const c of project?.clips||[]){if(!trackClips.has(c.trackId))trackClips.set(c.trackId,[]);trackClips.get(c.trackId).push(c);}
  for(const a of project?.adjustments||[]){if(!trackAdjustments.has(a.trackId))trackAdjustments.set(a.trackId,[]);trackAdjustments.get(a.trackId).push(a);}
  timelineIndex=new TimelineIndex(project?.clips||[]);
  captionIndex=new IntervalIndex(project?.captions||[]);titleIndex=new IntervalIndex(project?.titles||[]);
  captionBottoms=captionOffsets(project?.captions||[]);
  adjustmentIndex=new IntervalIndex(project?.adjustments||[]);
  projectEnd=Math.max(timelineIndex.end,captionIndex.end,titleIndex.end,adjustmentIndex.end);
  for(const marker of project?.markers||[])projectEnd=Math.max(projectEnd,marker.timeMs);
}
const uid = () => crypto.randomUUID();
const status = message => { $('status').textContent = message; };
const seconds = ms => (ms / 1000).toFixed(3);
function clock(ms) {
  ms = Math.max(0, Math.round(ms));
  return String(Math.floor(ms / 60000)).padStart(2,'0') + ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2,'0') + '.' + String(ms % 1000).padStart(3,'0');
}
async function api(url, options = {}) {
  const headers = {'x-bloodcut-token':token, ...(options.headers || {})};
  let response = await fetch(url, {...options, headers});
  if(response.status===403&&url!=='/api/session') {
    token=(await (await fetch('/api/session')).json()).token;
    headers['x-bloodcut-token']=token;response=await fetch(url,{...options,headers});
  }
  const value = await response.json();
  if (!response.ok) throw Error(value.error || 'Error de conexión');
  return value;
}
const fail = e => status(e.message || String(e));
const total = () => {indexProject();return Math.max(projectEnd,adjustmentDraft?.endMs||0,recording?position:0);};
function snapTime(at,ignore,disabled=false) {
  if(disabled||!$('snap').checked)return Math.max(0,at);
  const points=[0,position,...(project.markers||[]).map(m=>m.timeMs),...project.clips.filter(c=>c.id!==ignore).flatMap(c=>[c.startMs,c.startMs+duration(c)]),
    ...[...(project.titles||[]),...(project.captions||[])].filter(c=>c.id!==ignore).flatMap(c=>[c.startMs,c.endMs]),
    ...(project.workRange&&ignore!=='work-range'?[project.workRange.startMs,project.workRange.endMs]:[])];
  const nearest=points.reduce((a,b)=>Math.abs(b-at)<Math.abs(a-at)?b:a);
  const ruler=$('ruler'),tolerance=Math.max(1,Math.min(100,Math.max(10000,total()*1.08)*8/Math.max(1,ruler.clientWidth)));
  return Math.max(0,Math.abs(nearest-at)<=tolerance?Math.round(nearest):snapFrame(at,project.frameRate??30));
}
function trimHandle(clip,c,lane,scale,side) {
  const handle=el('span','trim-handle trim-'+side);
  handle.title=(side==='left'?'Recortar inicio':'Recortar final')+' · Mayús para editar el corte · Ctrl+Mayús para desplazar';
  handle.addEventListener('click',e=>e.stopPropagation());
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();handle.setPointerCapture(e.pointerId);
    if(e.shiftKey&&e.ctrlKey){
      const edge=side==='left'?'head':'tail';
      let bounds;try{bounds=rippleTrimBounds(project,c.id,edge);}catch(err){status(err.message);return;}
      let offset=0;
      const blocks=new Map([...document.querySelectorAll('[data-clip-id]')].map(x=>[x.dataset.clipId,x]));
      const move=ev=>{
        const rect=lane.getBoundingClientRect(),at=snapTime(Math.round((ev.clientX-rect.left)/rect.width*scale),c.id,ev.altKey);
        const base=edge==='head'?c.startMs:c.startMs+duration(c),n=Math.max(bounds.min,Math.min(bounds.max,at-base));
        try{
          const plan=planRippleTrim(project,c.id,edge,n,'track');offset=n;
          for(const edit of plan.edits){
            const original=project.clips.find(x=>x.id===edit.clipId),block=blocks.get(edit.clipId);if(!block)continue;
            block.style.setProperty('--clip-start',edit.startMs/scale*100+'%');
            block.style.setProperty('--clip-width',duration({...original,...edit})/scale*100+'%');
          }
          for(const [id,delta] of plan.moved){
            const original=project.clips.find(x=>x.id===id),block=blocks.get(id);if(block)block.style.setProperty('--clip-start',(original.startMs+delta)/scale*100+'%');
          }
        }catch{}
      };
      const cleanup=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);};
      const finish=()=>{cleanup();if(offset)command('rippleTrim',{clipId:c.id,side:edge,offsetMs:offset,scope:'track'});else renderTracks();};
      const cancel=()=>{cleanup();renderTracks();};
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',cancel);return;
    }
    if(e.shiftKey) {
      const pair=rollCandidates(project,c.id).find(p=>side==='left'?p.rightId===c.id:p.leftId===c.id);
      if(!pair){status('No hay un corte contiguo editable en ese borde');return;}
      let offset=0;
      const move=ev=>{
        const rect=lane.getBoundingClientRect(),at=snapTime(Math.round((ev.clientX-rect.left)/rect.width*scale),c.id,ev.altKey);
        const delta=Math.max(pair.min,Math.min(pair.max,at-pair.boundary));
        try{
          const plan=planRoll(project,pair.leftId,pair.rightId,delta);offset=delta;
          for(const edit of plan.edits){
            const original=project.clips.find(x=>x.id===edit.clipId);
            const block=[...document.querySelectorAll('[data-clip-id]')].find(x=>x.dataset.clipId===edit.clipId);
            if(!block)continue;
            const speedCurve=sliceCurve(original,edit.inMs-original.inMs,edit.outMs-original.inMs);
            block.style.setProperty('--clip-start',edit.startMs/scale*100+'%');
            block.style.setProperty('--clip-width',duration({...original,...edit,speedCurve})/scale*100+'%');
          }
        }catch{}
      };
      const cleanup=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);};
      const finish=()=>{cleanup();if(offset)command('roll',{leftClipId:pair.leftId,rightClipId:pair.rightId,offsetMs:offset});else renderTracks();};
      const cancel=()=>{cleanup();renderTracks();};
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',cancel);
      return;
    }
    let edit=null;
    const move=ev=>{
      const rect=lane.getBoundingClientRect();
      const at=snapTime(Math.round((ev.clientX-rect.left)/rect.width*scale),c.id,ev.altKey);
      const max=media(c.mediaId).durationMs;
      if(side==='left') {
        const min=Math.max(0,c.inMs+Math.ceil(timeToSource(c,-c.startMs)));
        const inMs=Math.max(min,Math.min(c.outMs-1,c.inMs+Math.round(timeToSource(c,at-c.startMs))));
        const startMs=Math.max(0,c.startMs+Math.round(sourceToTime(c,inMs-c.inMs)));
        edit={inMs,outMs:c.outMs,startMs};
      } else {
        const outMs=Math.max(c.inMs+1,Math.min(max,c.inMs+Math.round(timeToSource(c,at-c.startMs))));
        edit={inMs:c.inMs,outMs,startMs:c.startMs};
      }
      clip.style.setProperty('--clip-start',edit.startMs/scale*100+'%');
      clip.style.setProperty('--clip-width',duration({...c,...edit,speedCurve:sliceCurve(c,edit.inMs-c.inMs,edit.outMs-c.inMs)})/scale*100+'%');
    };
    const finish=ev=>{
      handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);
      if(edit&&(edit.inMs!==c.inMs||edit.outMs!==c.outMs||edit.startMs!==c.startMs))
        command('trim',{clipId:c.id,...edit});
      else renderTracks();
    };
    const cancel=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);renderTracks();};
    handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',cancel);
  });
  return handle;
}
const media = id => {indexProject();return mediaIndex.get(id);};
function renderStickers() {
  const list=$('sticker-list');
  for(const sticker of stickers) {
    const button=el('button','sticker-item');
    const image=el('img');image.src='/assets/stickers/'+sticker.id+'.png';image.alt='';
    button.append(image,el('span','',sticker.name));button.title='Añadir '+sticker.name+' en el cursor';
    button.onclick=async()=>{
      const startMs=Math.round(position);
      const type=$('sticker-animation').value;
      if(await command('addSticker',{stickerId:sticker.id,startMs,durationMs:3000,...(type==='none'?{}:{loopMotion:defaultLoopMotion(type)})})) {
        selectOnly(project.clips.at(-1).id);position=startMs;render();
      }
    };
    list.append(button);
  }
}
renderStickers();
async function refresh() {
  project = await api('/api/state');
  if (selected && !project.clips.some(c => c.id === selected)) selected = null;
  position = Math.min(position, total());
  render();
}
async function command(type, args = {}) {
  try {
    project = await api('/api/command', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({type, expectedRevision:project.revision, ...args})});
    if (selected && !project.clips.some(c => c.id === selected)) selected = null;
    render(); status('Cambios guardados');
    return true;
  } catch (e) { fail(e); await refresh().catch(fail); return false; }
}
const openRelink=setupMediaRelink({getProject:()=>project,check:()=>command('checkMedia'),status,
  relink:async(id,file,confirmed)=>{
    project=await api('/api/relink?'+new URLSearchParams({id,name:file.name,unverified:confirmed?'1':'0'}),
      {method:'POST',headers:{'x-bloodcut-revision':String(project.revision)},body:file});
    waveforms.delete(id);render();
  }});
setupSceneEditor({getProject:()=>project,getSelected:()=>project?.clips.find(c=>c.id===selected),api,commit:command,prepare:()=>stop()});
setupBeatEditor({getSelected:()=>project?.clips.find(c=>c.id===selected),api,commit:command,seek,prepare:()=>stop()});
setupBeatMontageEditor({getProject:()=>project,getSelected:()=>project?.clips.find(c=>c.id===selected),api,commit:command,prepare:stop});
setupSplitLayoutEditor({getProject:()=>project,getSelection:()=>[...selection],commit:command,prepare:()=>stop()});
setupTextStyleEditor({getProject:()=>project,getSelectedText:()=>selectedText,commit:command});
setupTitleTemplates({getProject:()=>project,getPosition:()=>position,commit:command});
setupTransitionBatch({getProject:()=>project,getSelected:()=>selected,commit:command});
const compoundEditor=setupCompoundEditor({getProject:()=>project,getSelection:()=>[...selection],api,commit:command,refresh,
  select:id=>{selectOnly(id);render();},prepare:()=>stop(),status});
const multicamEditor=setupMulticam({getProject:()=>project,getSelection:()=>[...selection],commit:command,prepare:()=>stop(),status});
function renderMedia() {
  const list = $('media-list'); list.replaceChildren();
  mediaLibrary?.sync();const visible=mediaLibrary?.visible()||project.media.filter(m=>!m.derivedFrom);
  if (!visible.length) { list.append(el('div','empty',project.media.length?'No hay medios que coincidan.':'Tu biblioteca está vacía. Importa un archivo de video o audio.')); return; }
  const limit=mediaLibrary?.getLimit()??visible.length;
  for (const m of visible.slice(0,limit)) {
    const item = el('div','media-item'); item.draggable = !m.offline;
    item.addEventListener('dragstart', e => {dragContext={mediaId:m.id};e.dataTransfer.setData('application/bloodcut-media', m.id);});
    const icon = m.offline ? el('span','muted','⚠') : m.hasVideo ? el('img') : el('span','muted','♫');
    if(m.hasVideo&&!m.offline){icon.src='/api/thumbnail/'+encodeURIComponent(m.id);icon.alt='';icon.loading='lazy';}
    const info = el('div'); info.style.flex = '1';
    info.append(el('div','',m.name), el('small','muted',m.hasImage?'Imagen':clock(m.durationMs)));
    if(m.offline)info.append(el('small','muted','Sin conexión'));
    if(mediaLibrary?.isUsed(m.id))info.append(el('small','muted','En uso'));
    const proxy=proxyController.status(m.id);
    if(proxy?.status==='ready')info.append(el('div','proxy-badge','Proxy listo'));
    else if(['queued','running'].includes(proxy?.status))info.append(el('div','proxy-badge','Proxy en proceso'));
    const add = el('button','','＋'); add.title = 'Añadir a la línea de tiempo';
    add.addEventListener('click', () => addMedia(m.id).catch(fail));
    const inspect=el('button','','◉');inspect.title='Abrir visor de origen';inspect.onclick=()=>openSource(m);
    add.disabled=inspect.disabled=!!m.offline;
    const relink=el('button','','↻');relink.title='Reenlazar archivo';relink.onclick=()=>openRelink(m.id);
    const check=el('input');check.type='checkbox';check.checked=mediaLibrary?.selected.has(m.id)||false;check.setAttribute('aria-label','Seleccionar '+m.name);
    check.onchange=()=>mediaLibrary.select(m.id,check.checked);
    const favorite=el('button','',m.favorite?'★':'☆');favorite.title=m.favorite?'Quitar favorito':'Marcar favorito';favorite.setAttribute('aria-pressed',String(!!m.favorite));
    favorite.onclick=()=>command('setMediaInfo',{mediaIds:[m.id],settings:{favorite:!m.favorite}});
    const edit=el('button','','✎');edit.title='Editar información del medio';edit.onclick=()=>mediaLibrary.openInfo([m.id]);
    if(m.tags?.length)info.append(el('small','muted',m.tags.join(' · ')));
    const actions=el('div','library-item-actions');actions.append(add,inspect,relink,favorite,edit);
    item.append(check,icon,info,actions);list.append(item);
  }
  if(visible.length>limit){const more=el('button','','Mostrar más');more.onclick=()=>mediaLibrary.more();list.append(more);}
}
async function addMedia(id, trackId, startMs) {
  const m = media(id); if (!m) return;
  if(m.offline)throw Error('Reenlaza el medio antes de insertarlo');
  const track = project.tracks.find(t => t.id === trackId) ||
    project.tracks.find(t => t.kind === (m.hasVideo ? 'video' : 'audio'));
  if (!track) throw Error('No hay una pista compatible');
  if ((track.kind === 'video' && !m.hasVideo) || (track.kind === 'audio' && !m.hasAudio))
    throw Error('El medio no es compatible con esta pista');
  indexProject();let end=0;for(const c of trackClips.get(track.id)||[])end=Math.max(end,c.startMs+duration(c));
  const clip = {id:uid(), mediaId:id, trackId:track.id, startMs:startMs == null ? end : startMs, inMs:0, outMs:m.hasImage?5000:m.durationMs};
  if (await command('addClip',{clip})) { selectOnly(clip.id); position = project.clips.find(c=>c.id===clip.id)?.startMs??clip.startMs; render();return true; }
  return false;
}
function editCaption(cap) {
  editingCaption=cap.id;$('caption-text').value=cap.text;$('caption-style').value=cap.style||'classic';
  captionMotionEditor.set(cap);
  captionRevealEditor.set(cap);
  captionType.set(cap.typography||(cap.style==='highlight'?{...defaultTypography(),boxOpacity:80}:null));
  $('caption-start').value=seconds(cap.startMs);$('caption-end').value=seconds(cap.endMs);
  captionWordsEditor.set(cap);
  $('caption-submit').textContent='Guardar subtítulo';$('caption-reset').hidden=false;
}
function selectText(kind,id) {
  const item=project[kind==='title'?'titles':'captions']?.find(t=>t.id===id);if(!item)return;
  selectOnly(null);selectedText={kind,id};
  if(kind==='title')editTitle(item,false);else editCaption(item);
  seek(item.startMs);render();
}
function textBlock(item,kind,lane,scale) {
  const block=el('div','clip text-block '+(kind==='title'?'title-clip':'caption-clip')+
    (selectedText?.kind===kind&&selectedText.id===item.id?' selected':''));
  const label=el('span','text-block-label',item.text);block.append(label);
  block.tabIndex=0;block.setAttribute('role','button');block.setAttribute('aria-label',(kind==='title'?'Título':'Subtítulo')+' · '+item.text);
  block.setAttribute('aria-pressed',String(selectedText?.kind===kind&&selectedText.id===item.id));
  const place=timing=>{block.style.setProperty('--clip-start',timing.startMs/scale*100+'%');block.style.setProperty('--clip-width',(timing.endMs-timing.startMs)/scale*100+'%');};
  place(item);
  for(const side of ['left','right']){const grip=el('span','text-grip '+side);grip.dataset.side=side;grip.title=side==='left'?'Recortar inicio':'Recortar final';block.append(grip);}
  block.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectText(kind,item.id);}};
  block.onclick=e=>{if(e.detail===0)selectText(kind,item.id);};
  block.onpointerdown=e=>{
    if(e.button!==0)return;e.preventDefault();e.stopPropagation();
    const mode=e.target.dataset.side||'move',origin=e.clientX;let timing=item,moved=false;
    block.setPointerCapture(e.pointerId);
    const move=ev=>{
      if(!moved&&Math.abs(ev.clientX-origin)<3)return;
      moved=true;const delta=(ev.clientX-origin)/lane.getBoundingClientRect().width*scale;
      timing=textDragTiming(item,mode,delta,n=>snapTime(n,item.id,ev.altKey));place(timing);
    };
    const finish=async ev=>{
      block.removeEventListener('pointermove',move);block.removeEventListener('pointerup',finish);block.removeEventListener('pointercancel',cancel);
      if(block.hasPointerCapture(ev.pointerId))block.releasePointerCapture(ev.pointerId);
      if(moved&&(timing.startMs!==item.startMs||timing.endMs!==item.endMs)) {
        if(await command('textTiming',{kind,id:item.id,startMs:timing.startMs,endMs:timing.endMs}))selectText(kind,item.id);
        else place(item);
      } else selectText(kind,item.id);
    };
    const cancel=()=>{block.removeEventListener('pointermove',move);block.removeEventListener('pointerup',finish);block.removeEventListener('pointercancel',cancel);place(item);};
    block.addEventListener('pointermove',move);block.addEventListener('pointerup',finish);block.addEventListener('pointercancel',cancel);
  };
  return block;
}
function renderTextTracks(container,items,kind,scale) {
  container.replaceChildren();
  packTextLanes(items).forEach((items,i)=>{
    const row=el('div','track'),label=el('div','track-label',(kind==='title'?'Títulos':'Subtítulos')+(i?' '+(i+1):'')),lane=el('div','track-lane');
    lane.onclick=e=>{if(e.target===lane)seek(Math.round((e.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*scale));};
    for(const item of items)lane.append(textBlock(item,kind,lane,scale));
    row.append(label,lane);container.append(row);
  });
}
const timelineScale=()=>Math.max(10000,total()*1.08);
function timelineViewport() {
  const scroll=document.querySelector('.timeline-scroll'),r=scroll.getBoundingClientRect();
  const gutter=document.querySelector('.timeline-ruler-gutter').offsetWidth;
  const left=r.left+gutter,right=r.left+scroll.clientWidth,ruler=$('ruler').getBoundingClientRect(),scale=timelineScale();
  const time=x=>ruler.width?Math.max(0,Math.min(scale,(x-ruler.left)/ruler.width*scale)):0;
  return {left,right,gutter,width:scroll.clientWidth,top:Math.max(0,r.top),bottom:Math.min(innerHeight,r.bottom),
    startMs:time(left),endMs:time(right)};
}
function renderRulerTicks() {
  const ruler=$('ruler'),layer=ruler.querySelector('.ruler-ticks');
  if(!layer)return;
  const rect=ruler.getBoundingClientRect(),view=timelineViewport(),scale=timelineScale();
  if(!rect.width)return;
  const toTime=x=>Math.max(0,Math.min(scale,(x-rect.left)/rect.width*scale));
  layer.replaceChildren();
  for(const tick of rulerTicks(toTime(view.left),toTime(view.right),scale,rect.width)) {
    const node=el('span','ruler-tick'+(tick.ms>=scale?' at-end':''),tick.label);
    node.style.left=tick.ms/scale*100+'%';layer.append(node);
  }
}
function timelinePoint(ms) {
  const r=$('ruler').getBoundingClientRect();
  return r.left+Math.max(0,Math.min(timelineScale(),ms))/timelineScale()*r.width;
}
function revealTimelineTime(ms,playingFollow=false) {
  const view=timelineViewport(),x=timelinePoint(ms),scroll=document.querySelector('.timeline-scroll');
  if(x>=view.left&&x<=view.right-(playingFollow?24:0))return;
  const target=view.left+(view.right-view.left)*(playingFollow?.7:.5);
  scroll.scrollLeft+=x-target;
}
function setTimelineZoom(level) {
  level=Math.max(0,Math.min(maxZoomLevel,Math.round(level)));
  const scroll=document.querySelector('.timeline-scroll'),view=timelineViewport(),r=$('ruler').getBoundingClientRect();
  const head=timelinePoint(position),anchorX=head>=view.left&&head<=view.right?head:(view.left+view.right)/2;
  const anchorMs=r.width?Math.max(0,Math.min(timelineScale(),(anchorX-r.left)/r.width*timelineScale())):0;
  $('timeline-zoom').value=level;
  const width=timelineContentWidth(view.width,view.gutter,level);
  $('timeline-content').style.width=level?width+'px':'100%';
  scroll.scrollLeft+=timelinePoint(anchorMs)-anchorX;
  if(!level)scroll.scrollLeft=0;
  const factor=timelineZoomFactor($('timeline-content').getBoundingClientRect().width,view.width,view.gutter);
  $('timeline-zoom-value').textContent=(factor<10?factor.toFixed(1).replace(/\.0$/,''):Math.round(factor).toLocaleString('es'))+'×';
  $('timeline-zoom-out').disabled=level===0;
  $('timeline-zoom-in').disabled=level===maxZoomLevel||width>=8000000;
  renderRulerTicks();filmstrips.refresh();
}
function renderTracks() {
  filmstrips.reset();
  const container = $('tracks'); container.replaceChildren();
  const scale = Math.max(10000,total() * 1.08);
  const ruler=$('ruler');ruler.replaceChildren();
  ruler.append(el('div','ruler-ticks'));
  const rulerHead=el('div','playhead ruler-playhead');rulerHead.style.setProperty('--playhead',position/scale*100+'%');ruler.append(rulerHead);
  renderRulerTicks();
  for(const m of project.markers||[]) {
    const tick=el('button','ruler-marker','◆');tick.title=m.label+' · '+clock(m.timeMs);
    tick.style.left=m.timeMs/scale*100+'%';
    tick.onclick=e=>{e.stopPropagation();seek(m.timeMs);};ruler.append(tick);
  }
  if(project.workRange) {
    const range=project.workRange,bar=el('div','work-range');
    const place=r=>{bar.style.left=r.startMs/scale*100+'%';bar.style.width=(r.endMs-r.startMs)/scale*100+'%';};
    place(range);
    for(const side of ['in','out']) {
      const handle=el('span','work-range-handle '+side);handle.title=side==='in'?'Entrada del rango':'Salida del rango';
      handle.onclick=e=>e.stopPropagation();
      handle.onpointerdown=e=>{
        if(e.button!==0)return;e.preventDefault();e.stopPropagation();handle.setPointerCapture(e.pointerId);let draft=range;
        const move=ev=>{const r=ruler.getBoundingClientRect(),at=snapTime(Math.round((ev.clientX-r.left)/r.width*scale),'work-range',ev.altKey);
          draft=side==='in'?{...range,startMs:Math.max(0,Math.min(range.endMs-1,at))}:{...range,endMs:Math.max(range.startMs+1,Math.min(timelineExtent(project),at))};place(draft);};
        const finish=ev=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);
          if(handle.hasPointerCapture(ev.pointerId))handle.releasePointerCapture(ev.pointerId);
          if(draft.startMs!==range.startMs||draft.endMs!==range.endMs)command('setWorkRange',{range:draft});};
        const cancel=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);place(range);};
        handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',cancel);
      };
      bar.append(handle);
    }
    ruler.append(bar);
  }
  ruler.onclick=e=>seek(Math.round((e.clientX-ruler.getBoundingClientRect().left)/ruler.clientWidth*scale));
  for (const t of project.tracks) {
    const row = el('div','track'), label = el('div','track-label'), lane = el('div','track-lane');
    const controls=el('div','track-controls');
    const mute=el('button','track-toggle',t.muted?'M●':'M');
    mute.title=t.muted?'Activar audio de pista':'Silenciar pista';
    mute.setAttribute('aria-pressed',String(!!t.muted));
    mute.onclick=()=>command('setTrack',{trackId:t.id,muted:!t.muted,hidden:!!t.hidden});
    const hide=el('button','track-toggle',t.hidden?'○':'◉');
    hide.title=t.hidden?'Mostrar pista':'Ocultar pista';
    hide.setAttribute('aria-pressed',String(!!t.hidden));
    hide.onclick=()=>command('setTrack',{trackId:t.id,muted:!!t.muted,hidden:!t.hidden});
    const lock=el('button','track-toggle',t.locked?'▣':'□');
    lock.title=t.locked?'Desbloquear pista':'Bloquear pista';lock.setAttribute('aria-pressed',String(!!t.locked));
    lock.onclick=()=>command('setTrack',{trackId:t.id,muted:!!t.muted,hidden:!!t.hidden,locked:!t.locked});
    const ripple=el('button','track-toggle',t.ripple?'⇤●':'⇤');
    ripple.title=t.ripple?'Desactivar cierre automático al eliminar':'Cerrar huecos automáticamente al eliminar';
    ripple.setAttribute('aria-pressed',String(!!t.ripple));
    ripple.onclick=()=>command('setTrack',{trackId:t.id,muted:!!t.muted,hidden:!!t.hidden,ripple:!t.ripple});
    const magnetic=el('button','track-toggle',t.magnetic?'◆':'◇');
    magnetic.title=t.magnetic?'Desactivar pista magnética':'Activar pista magnética y cerrar huecos';
    magnetic.setAttribute('aria-pressed',String(!!t.magnetic));
    magnetic.onclick=()=>command('setTrack',{trackId:t.id,muted:!!t.muted,hidden:!!t.hidden,magnetic:!t.magnetic});
    const solo=el('button','track-toggle',trackAudio(t).solo?'S●':'S');
    solo.title=trackAudio(t).solo?'Quitar solo de pista':'Escuchar solo esta pista';solo.setAttribute('aria-pressed',String(trackAudio(t).solo));
    solo.onclick=()=>command('setTrackAudio',{tracks:[{trackId:t.id,audio:{solo:!trackAudio(t).solo}}]});
    controls.append(mute);if(t.role!=='adjustments')controls.append(solo);
    controls.append(hide,lock,ripple,magnetic);label.append(el('span','',t.name),controls);
    const head = el('div','playhead'); head.style.setProperty('--playhead',position / scale * 100 + '%'); lane.append(head);
    lane.addEventListener('click', e => {
      if (e.target !== lane) return;
      seek(Math.round((e.clientX - lane.getBoundingClientRect().left) / lane.clientWidth * scale));
    });
    lane.addEventListener('dragover', e => {
      e.preventDefault();clearDropGuide();
      if(!t.magnetic||t.locked)return;
      const raw=Math.round((e.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*scale);
      const at=snapTime(raw-(dragContext?.offset||0),dragContext?.clipId,e.altKey);
      const time=magneticDropTime(t,at);if(time==null)return;
      const guide=el('div','drop-guide');guide.style.left=time/scale*100+'%';guide.title=clock(time);lane.append(guide);
    });
    lane.addEventListener('dragleave',e=>{if(!lane.contains(e.relatedTarget))clearDropGuide();});
    lane.addEventListener('drop', e => {
      e.preventDefault();clearDropGuide();dragContext=null;
      const raw = Math.round((e.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*scale);
      const mid = e.dataTransfer.getData('application/bloodcut-media');
      const cid = e.dataTransfer.getData('application/bloodcut-clip');
      const aid = e.dataTransfer.getData('application/bloodcut-adjustment');
      const offset=Number(e.dataTransfer.getData('application/bloodcut-offset')||0);
      const at=snapTime(raw-offset,cid,e.altKey);
      if(aid) {
        const a=project.adjustments?.find(x=>x.id===aid);
        if(a)command('updateAdjustment',{id:aid,settings:{trackId:t.id,startMs:at,endMs:at+a.endMs-a.startMs}});
      }
      else if (mid) addMedia(mid,t.id,at).catch(fail);
      else if (cid) {
        const ids=JSON.parse(e.dataTransfer.getData('application/bloodcut-group')||'[]');
        if(ids.length>1)command('moveGroup',{clipIds:ids,anchorId:cid,trackId:t.id,startMs:at});
        else command('move',{clipId:cid,trackId:t.id,startMs:at});
      }
    });
    for (const c of trackClips.get(t.id)||[]) {
      const clip = el('div','clip' + (selection.has(c.id) ? ' selected' : ''));
      clip.dataset.clipId=c.id;
      const medium=media(c.mediaId);
      if(t.kind==='video'&&medium?.hasVideo&&!medium.offline) {
        const strip=el('canvas','clip-filmstrip');strip.setAttribute('aria-hidden','true');clip.append(strip);
        filmstrips.observe(strip,c,medium);
      }
      if(medium?.hasAudio&&!medium.offline&&!c.muted&&!t.muted) {
        const canvas=el('canvas','clip-wave');canvas.width=512;canvas.height=30;clip.append(canvas);
        if(!waveforms.has(medium.id))waveforms.set(medium.id,api('/api/waveform/'+medium.id).catch(()=>null));
        waveforms.get(medium.id).then(bins=>{
          if(!bins||!canvas.isConnected)return;
          const ctx=canvas.getContext('2d'),peak=Math.max(.001,...bins);
          ctx.clearRect(0,0,512,30);ctx.fillStyle='#ffffff70';
          for(let i=0;i<512;i++) {
            const at=c.inMs+(c.speedCurve?timeToSource(c,duration(c)*i/512):(c.outMs-c.inMs)*i/512);
            const value=bins[Math.min(bins.length-1,Math.floor(at/medium.durationMs*bins.length))]||0;
            const h=Math.max(1,value/peak*28);ctx.fillRect(i,(30-h)/2,1,h);
          }
        });
      }
      clip.append(el('span','clip-name',(c.linkId?'↔ ':'')+(c.label||medium?.name||'Clip')));
      if(c.linkId)clip.setAttribute('aria-label','Clip vinculado · '+(c.label||medium?.name||'Clip'));
      if(!t.locked)clip.append(trimHandle(clip,c,lane,scale,'left'),trimHandle(clip,c,lane,scale,'right'));
      clip.style.setProperty('--clip-start',c.startMs / scale * 100 + '%');
      clip.style.setProperty('--clip-width',duration(c) / scale * 100 + '%');
      if(c.speedCurve)clip.title='Curva de velocidad';
      else if(speed(c)!==1)clip.title='Velocidad '+(c.speedPct||100)+'%';
      clip.draggable = !t.locked; clip.tabIndex = 0; clip.setAttribute('role','button');clip.setAttribute('aria-pressed',String(selection.has(c.id)));
      clip.addEventListener('dragstart', e => {
        const ids=selection.has(c.id)?[...selection]:linkedIds(c.id);
        const offset=Math.round((e.clientX-clip.getBoundingClientRect().left)/lane.clientWidth*scale);
        dragContext={clipId:c.id,ids,offset};
        e.dataTransfer.setData('application/bloodcut-clip',c.id);
        e.dataTransfer.setData('application/bloodcut-group',JSON.stringify(ids));
        e.dataTransfer.setData('application/bloodcut-offset',String(offset));
      });
      const select = e => {
        e.stopPropagation();selectClip(c.id,e.ctrlKey||e.metaKey||e.shiftKey);
        const r=lane.getBoundingClientRect(),at=e.type==='click'&&e.detail>0&&r.width?
          Math.round((e.clientX-r.left)/r.width*scale):c.startMs;
        seek(Math.max(c.startMs,Math.min(c.startMs+duration(c)-1,at)));render();
      };
      clip.addEventListener('click',select);
      clip.addEventListener('keydown',e => {if (e.key === 'Enter') select(e);});
      lane.append(clip);
    }
    for(const a of trackAdjustments.get(t.id)||[]) {
      const block=el('div','clip adjustment-clip',a.name);
      block.style.setProperty('--clip-start',a.startMs/scale*100+'%');
      block.style.setProperty('--clip-width',(a.endMs-a.startMs)/scale*100+'%');
      block.title='Capa de ajuste · '+a.name+(a.enabled?'':' · Desactivada');
      block.tabIndex=t.locked?-1:0;block.draggable=!t.locked;
      const edit=()=>{if(!t.locked){seek(a.startMs);if(a.censor)censorEditor?.open(a);else {censorEditor?.close();openAdjustment?.(a);}}};
      block.onclick=edit;block.onkeydown=e=>{if(e.key==='Enter')edit();};
      block.ondragstart=e=>{
        const offset=Math.round((e.clientX-block.getBoundingClientRect().left)/lane.clientWidth*scale);
        dragContext={clipId:a.id,offset};
        e.dataTransfer.setData('application/bloodcut-adjustment',a.id);
        e.dataTransfer.setData('application/bloodcut-offset',String(offset));
      };
      lane.append(block);
    }
    row.append(label,lane); container.append(row);
  }
  renderTextTracks($('caption-track'),project.captions||[],'caption',scale);
  renderTextTracks($('title-track'),project.titles||[],'title',scale);
}
function editTitle(t,focus=true) {
  visualTitleId=t.id;
  editingTitle=t.id;$('title-details').open=true;
  for(const [id,value] of Object.entries({'title-text':t.text,'title-start':seconds(t.startMs),'title-end':seconds(t.endMs),
    'title-size':t.size,'title-x':t.x,'title-y':t.y,'title-color':Object.hasOwn(titlePalette,t.color)?t.color:'custom'}))$(id).value=value;
  if(!Object.hasOwn(titlePalette,t.color))$('title-custom-color').value=t.color;
  $('title-color').onchange();
  $('title-box').checked=t.box;$('title-submit').textContent='Guardar título';$('title-reset').hidden=false;
  titleType.set(t.typography);
  titleMotionEditor.set(t);
  titleRevealEditor.set(t);
  if(focus)$('title-text').focus();visualEditor?.update();
}
function fillKeyframe(k) {
  $('key-time').value=seconds(k.timeMs);$('key-scale').value=k.scale;$('key-x').value=k.x;$('key-y').value=k.y;
  $('key-rotation').value=k.rotation??project?.clips.find(c=>c.id===selected)?.rotation??0;
  $('key-easing').value=k.easing||'linear';
}
function renderCurveEditor() {
  const box=$('curve-points');box.replaceChildren();
  const enabled=$('curve-enabled').checked;
  $('speed-pct').disabled=enabled;$('curve-add').disabled=!enabled||curveDraft.length>=12;$('curve-pulse').disabled=!enabled;
  if(!enabled)return;
  curveDraft.forEach((p,i)=>{
    const row=el('div','curve-row');
    const field=(label,value,min,max,step,change,disabled=false)=>{
      const wrap=el('label','',label),input=el('input');input.type='number';input.min=min;input.max=max;input.step=step;
      input.value=value;input.required=true;input.disabled=disabled;input.oninput=()=>change(+input.value);wrap.append(input);return wrap;
    };
    row.append(field('Posición %',p.at/10,0,100,'any',v=>p.at=Math.round(v*10),i===0||i===curveDraft.length-1),
      field('Velocidad %',p.rate,25,400,'any',v=>p.rate=v));
    if(i>0&&i<curveDraft.length-1) {
      const del=el('button','','×');del.type='button';del.title='Eliminar punto';del.onclick=()=>{curveDraft.splice(i,1);renderCurveEditor();};row.append(del);
    }
    box.append(row);
  });
}
function renderInspector() {
  const c = project.clips.find(c => c.id === selected);
  if(editingOpacityClip!==c?.id){editingOpacityClip=c?.id||null;editingOpacityTime=null;}
  $('selection').hidden = !!c; $('trim-form').hidden = !c;
  $('transform-form').hidden = !c;
  $('key-graph-open').disabled=$('opacity-graph-open').disabled=!c||trackIndex.get(c.trackId)?.kind!=='video'||!!trackIndex.get(c.trackId)?.locked||!!c.subjectLink;
  $('volume-key-form').hidden=!c||!media(c.mediaId)?.hasAudio;
  $('opacity-key-form').hidden=!c||trackIndex.get(c.trackId)?.kind!=='video';
  $('opacity-field').hidden=!c||trackIndex.get(c.trackId)?.kind!=='video';
  $('normalize-panel').hidden=!c||!media(c.mediaId)?.hasAudio;
  $('normalize-start').disabled=!!stabilizationJob;
  const voices=c?project.clips.filter(x=>x.id!==c.id&&media(x.mediaId)?.hasAudio&&x.startMs<c.startMs+duration(c)&&x.startMs+duration(x)>c.startMs):[];
  $('duck-panel').hidden=!c||!media(c.mediaId)?.hasAudio||(!voices.length&&!c.duckKeyframes?.length);
  $('duck-start').disabled=!!stabilizationJob||!voices.length;
  $('duck-clear').hidden=!c?.duckKeyframes?.length;
  const voiceSelect=$('duck-voice'),previousVoice=voiceSelect.value;voiceSelect.replaceChildren();
  for(const v of voices){const option=el('option','',media(v.mediaId)?.name+' · '+clock(v.startMs));option.value=v.id;voiceSelect.append(option);}
  if(voices.some(v=>v.id===previousVoice))voiceSelect.value=previousVoice;
  $('processing-cancel').hidden=!stabilizationJob;
  $('effects-form').hidden = !c;
  $('canvas-background-fields').hidden=!c||trackIndex.get(c.trackId)?.kind!=='video';
  $('source-crop-open').disabled=!c||trackIndex.get(c.trackId)?.kind!=='video'||!!media(c.mediaId)?.offline||!!trackIndex.get(c.trackId)?.locked;
  $('transition-form').hidden = !c || project.tracks.find(t=>t.id===c.trackId)?.kind!=='video';
  $('transition-easing').value=c?.transitionEasing||'linear';
  $('transition-easing-apply').disabled=!c?.fadeInMs||!!trackIndex.get(c?.trackId)?.locked;
  $('clip-motion-form').hidden = !c || project.tracks.find(t=>t.id===c.trackId)?.kind!=='video';
  $('loop-open').hidden=$('clip-motion-form').hidden;
  fillClipMotion(c);
  $('audio-transition-form').hidden = !c || trackIndex.get(c.trackId)?.kind!=='audio';
  $('stabilize-panel').hidden=!c||!media(c.mediaId)?.hasVideo||media(c.mediaId)?.hasImage||project.tracks.find(t=>t.id===c.trackId)?.kind!=='video';
  $('scene-panel').hidden=$('stabilize-panel').hidden;
  $('beat-open').disabled=!c||!media(c.mediaId)?.hasAudio||!!media(c.mediaId)?.offline;
  $('montage-open').disabled=!c||!media(c.mediaId)?.hasAudio||!!media(c.mediaId)?.offline;
  $('scene-open').disabled=!!media(c?.mediaId)?.offline||!!media(c?.stabilizedId)?.offline||!!trackIndex.get(c?.trackId)?.locked;
  $('background-panel').hidden=!c||!media(c.mediaId)?.hasVideo||trackIndex.get(c.trackId)?.kind!=='video';
  $('background-start').hidden=!!c?.backgroundSource;
  $('background-start').disabled=!!stabilizationJob||!!trackIndex.get(c?.trackId)?.locked||!!media(c?.mediaId)?.hasAlpha||!!c?.stabilizedId||!!c?.reverseSource;
  $('background-clear').hidden=!c?.backgroundSource;
  $('background-clear').disabled=!!stabilizationJob||!!c?.reverseSource||!!c?.stabilizedId;
  $('audio-mix-open').hidden=!c||!media(c.mediaId)?.hasAudio;
  $('audio-detach').hidden=!c||trackIndex.get(c.trackId)?.kind!=='video'||!media(c.mediaId)?.hasAudio;
  $('audio-detach').disabled=!!c?.muted||!!trackIndex.get(c?.trackId)?.locked||!!trackIndex.get(c?.trackId)?.hidden;
  $('reframe-panel').hidden=$('stabilize-panel').hidden;
  $('reframe-start').disabled=!!stabilizationJob;$('reframe-clear').hidden=!c?.cropFrames?.length&&!c?.trackingFrames?.length;
  $('subject-open').disabled=!!stabilizationJob;
  $('subject-link-panel').hidden=!c?.trackingFrames?.length;
  $('subject-linked-panel').hidden=!c?.subjectLink;
  const overlays=c?project.clips.filter(x=>x.id!==c.id&&project.tracks.findIndex(t=>t.id===x.trackId)>project.tracks.findIndex(t=>t.id===c.trackId)&&
    project.tracks.find(t=>t.id===x.trackId)?.kind==='video'&&!project.tracks.find(t=>t.id===x.trackId)?.locked&&x.startMs>=c.startMs&&x.startMs+duration(x)<=c.startMs+duration(c)):[];
  const overlaySelect=$('subject-overlay'),oldOverlay=overlaySelect.value;overlaySelect.replaceChildren();
  for(const x of overlays){const o=el('option','',media(x.mediaId)?.name+' · '+clock(x.startMs));o.value=x.id;overlaySelect.append(o);}
  if(overlays.some(x=>x.id===oldOverlay))overlaySelect.value=oldOverlay;
  $('subject-link').disabled=!overlays.length;
  $('freeze-form').hidden=$('stabilize-panel').hidden;
  $('slip-form').hidden=!c;$('slip-offset').value='0';
  $('stabilize-clear').hidden=!c?.stabilizedId;
  $('match-open').disabled=!c||trackIndex.get(c.trackId)?.kind!=='video'||!!trackIndex.get(c.trackId)?.locked||
    !media(c.mediaId)?.hasVideo||!!media(c.mediaId)?.hasAlpha||!!media(c.mediaId)?.offline;
  $('smooth-panel').hidden=$('stabilize-panel').hidden;
  $('smooth-start').disabled=!!stabilizationJob||!!trackIndex.get(c?.trackId)?.locked||!!media(c?.mediaId)?.hasAlpha||
    !!media(c?.mediaId)?.offline||!!c?.speedCurve||(c?.speedPct??100)>=100||!c||c.outMs-c.inMs<500;
  $('smooth-clear').hidden=!c?.smoothMotion;
  $('smooth-status').textContent=c?.smoothMotion?(smoothMediaForClip(c,id=>media(id))?'Interpolación activa':'Reprocesa para estos ajustes'):'Ajusta primero la velocidad por debajo de 100 %.';
  $('stabilize-start').disabled=!!stabilizationJob||!!c?.reverseSource||!!media(c?.mediaId)?.hasAlpha;
  $('reverse-start').hidden=!!c?.reverseSource;$('reverse-start').disabled=!!stabilizationJob||!!media(c?.mediaId)?.hasAlpha;
  $('reverse-clear').hidden=!c?.reverseSource;
  $('stabilize-cancel').hidden=!stabilizationJob;
  $('split').disabled = !c&&!selectedText; $('delete').disabled = !c&&!selectedText;
  $('duplicate').disabled = !c&&!selectedText;
  $('clips-copy').disabled=$('clips-cut').disabled=!selection.size;
  $('clips-paste').disabled=!timelineClipboard;
  $('clips-paste-options').disabled=!timelineClipboard;
  $('attributes-copy').disabled=!c;
  $('attributes-paste').disabled=!attributeClipboard||!selection.size;
  $('ripple-delete').disabled = !c;
  $('layer-effects-open').hidden=!c||trackIndex.get(c.trackId)?.kind!=='video';
  $('surface-open').hidden=!c||trackIndex.get(c.trackId)?.kind!=='video';
  if (c) {
    $('in-ms').value = seconds(c.inMs); $('out-ms').value = seconds(c.outMs); $('start-ms').value = seconds(c.startMs);
    const s=clipDefaults(c);
    $('speed-pct').value=s.speedPct;$('volume-pct').value=s.volumePct;$('clip-muted').checked=s.muted;
    $('gain-db').value=s.gainDb;$('pitch-semitones').value=s.pitchSemitones;
    $('noise-reduction').value=s.noiseReduction;
    $('audio-echo-fields').hidden=!media(c.mediaId)?.hasAudio;
    const echo=s.audioEcho;
    for(const [id,key] of Object.entries({delay:'delayMs',repeats:'repeats',decay:'decay',wet:'wet'}))$('echo-'+id).value=echo[key];
    $('echo-preset').value=Object.keys(echoPresets).find(k=>['delayMs','repeats','decay','wet'].every(f=>echoPresets[k][f]===echo[f]))||'custom';
    $('clip-look').value=s.look;$('fade-in').value=seconds(s.fadeInMs);$('fade-out').value=seconds(s.fadeOutMs);
    $('audio-tail').value=seconds(s.audioTailMs);
    $('key-color').value=s.keyColor;$('key-similarity').value=s.keySimilarity;$('key-blend').value=s.keyBlend;
    $('key-custom-color').value=s.keyCustomColor;$('key-spill').value=s.keySpill;updateKeyControls();
    $('clip-fit').value=s.fit;
    $('canvas-bg-mode').value=s.canvasBackground.mode;$('canvas-bg-color').value=s.canvasBackground.color;$('canvas-bg-blur').value=s.canvasBackground.blur;
    updateCanvasBackgroundControls();
    $('blend-mode').value=s.blendMode;
    $('opacity-pct').value=s.opacityPct;
    $('color-brightness').value=s.brightness;$('color-contrast').value=s.contrast;$('color-saturation').value=s.saturation;
    for(const id of ['color-brightness','color-contrast','color-saturation'])$(id).disabled=!!s.colorKeys.length;
    $('color-automation-open').hidden=trackIndex.get(c.trackId)?.kind!=='video';
    $('flip-x').checked=s.flipX;$('flip-y').checked=s.flipY;$('rotation').value=s.rotation;
    $('crop-x').value=s.cropX;$('crop-y').value=s.cropY;
    for(const [id,value] of Object.entries({'mask-type':s.maskType,'mask-x':s.maskX,'mask-y':s.maskY,
      'mask-width':s.maskWidth,'mask-height':s.maskHeight,'mask-feather':s.maskFeather}))$(id).value=value;
    $('mask-inverted').checked=s.maskInverted;
    $('multi-mask-open').disabled=s.maskType==='none';
    $('multi-mask-open').textContent='Máscaras adicionales ('+s.extraMasks.length+')';
    updateMaskControls();
    $('curve-enabled').checked=!!s.speedCurve;
    curveDraft=s.speedCurve?s.speedCurve.map(p=>({...p})):[{at:0,rate:s.speedPct},{at:1000,rate:s.speedPct}];
    renderCurveEditor();
  }
  if(editingKeyClip!==c?.id){editingKeyClip=c?.id||null;editingKeyTime=null;$('key-rotation').value=c?.rotation||0;}
  const keyList=$('keyframe-list');keyList.replaceChildren();
  for(const k of [...(c?.keyframes||[])].sort((a,b)=>a.timeMs-b.timeMs)) {
    const row=el('div','media-item'),label=el('span','',seconds(k.timeMs)+' s · '+k.scale.toFixed(2)+'×'+(k.rotation!=null?' · '+k.rotation.toFixed(1)+'°':''));
    const edit=el('button','','✎');edit.type='button';edit.title='Editar fotograma';
    edit.onclick=()=>{editingKeyTime=k.timeMs;fillKeyframe(k);};
    const del=el('button','','×');del.type='button';del.title='Eliminar fotograma';
    del.onclick=()=>{editingKeyTime=null;command('setTransform',{clipId:c.id,keyframes:c.keyframes.filter(x=>x.timeMs!==k.timeMs)});};
    row.append(label,edit,del);keyList.append(row);
  }
  const volumeList=$('volume-key-list');volumeList.replaceChildren();
  for(const k of c?.volumeKeyframes||[]) {
    const row=el('div','media-item'),label=el('span','',seconds(k.timeMs)+' s · '+k.volumePct+'%');
    const edit=el('button','','✎');edit.type='button';edit.title='Editar volumen';
    edit.onclick=()=>{$('volume-key-time').value=seconds(k.timeMs);$('volume-key-pct').value=k.volumePct;};
    const del=el('button','','×');del.type='button';del.title='Eliminar volumen';
    del.onclick=()=>command('setVolumeKeyframes',{clipId:c.id,keyframes:c.volumeKeyframes.filter(x=>x.timeMs!==k.timeMs)});
    row.append(label,edit,del);volumeList.append(row);
  }
  const opacityList=$('opacity-key-list');opacityList.replaceChildren();
  $('opacity-key-clear').hidden=!c?.opacityKeyframes?.length;
  for(const k of c?.opacityKeyframes||[]) {
    const row=el('div','media-item'),label=el('span','',seconds(k.timeMs)+' s · '+Math.round(k.opacityPct)+'%');
    const edit=el('button','','✎');edit.type='button';edit.title='Editar opacidad';
    edit.onclick=()=>{editingOpacityTime=k.timeMs;$('opacity-key-time').value=seconds(k.timeMs);$('opacity-key-pct').value=k.opacityPct;$('opacity-key-easing').value=k.easing||'linear';};
    const del=el('button','','×');del.type='button';del.title='Eliminar opacidad';
    del.onclick=()=>command('setClipSettings',{clipId:c.id,settings:{opacityKeyframes:c.opacityKeyframes.filter(x=>x.timeMs!==k.timeMs)}});
    row.append(label,edit,del);opacityList.append(row);
  }
  const box = $('captions'); box.replaceChildren();
  const titleList=$('title-list');titleList.replaceChildren();
  for(const t of project.titles||[]) {
    const row=el('div','media-item'),label=el('div','',clock(t.startMs)+' · '+t.text);
    const edit=el('button','','✎');edit.title='Editar título';edit.onclick=()=>editTitle(t);
    const del=el('button','','×');del.title='Eliminar título';del.onclick=()=>command('deleteTitle',{id:t.id});
    row.append(label,edit,del);titleList.append(row);
  }
  const markerList=$('marker-list');markerList.replaceChildren();
  for(const m of project.markers||[]) {
    const row=el('div','media-item'),label=el('button','',clock(m.timeMs)+' · '+m.label);
    label.onclick=()=>seek(m.timeMs);
    const edit=el('button','','✎');edit.title='Editar marcador';edit.onclick=()=>{
      editingMarker=m.id;$('marker-label').value=m.label;$('marker-time').value=seconds(m.timeMs);
      $('marker-submit').textContent='Guardar marcador';$('marker-reset').hidden=false;
    };
    const del=el('button','','×');del.title='Eliminar marcador';del.onclick=()=>command('deleteMarker',{id:m.id});
    row.append(label,edit,del);markerList.append(row);
  }
  for (const cap of project.captions || []) {
    const row = el('div','media-item'); const label = el('div','',clock(cap.startMs) + ' · ' + cap.text);
    const del = el('button','','×'); del.title = 'Eliminar subtítulo';
    del.addEventListener('click',() => command('deleteCaption',{id:cap.id}));
    const edit = el('button','','✎'); edit.title = 'Editar subtítulo';
    edit.addEventListener('click',()=>editCaption(cap));
    row.append(label,edit,del); box.append(row);
  }
}
function syncMedia() {
  if (!project) return;
  volumeGraphUpdate?.();
  indexProject();
  const track = c => trackIndex.get(c.trackId);
  const audioTracks=trackMixer?.tracksForPreview(project.tracks)||project.tracks;
  const audioTrackIndex=audioTracks===project.tracks?trackIndex:new Map(audioTracks.map(t=>[t.id,t]));
  const solo=hasTrackSolo(audioTracks);
  const active = timelineIndex.active(position).filter(c=>!track(c)?.hidden);
  const visible = active.filter(c => track(c)?.kind === 'video' && media(c.mediaId)?.hasVideo&&!media(c.mediaId)?.offline&&!media(c.stabilizedId)?.offline)
    .sort((a,b)=>trackOrder.get(a.trackId)-trackOrder.get(b.trackId)||a.startMs-b.startMs);
  const order=new Map(trackOrder);order.set('__adjustment',project.tracks.length);
  const layers=adjustmentIndex.activeInOrder(position).filter(a=>a.id!==adjustmentDraft?.id);
  if(adjustmentDraft&&position>=adjustmentDraft.startMs&&position<adjustmentDraft.endMs)
    layers.push({...adjustmentDraft,trackId:adjustmentDraft.trackId||'__adjustment'});
  const activeAdjustments=layers.filter(a=>a.enabled&&!track(a)?.hidden&&position>=a.startMs&&position<a.endMs);
  const visualOrder=[...visible,...activeAdjustments].sort((a,b)=>visualCompare(order,a,b));
  const z=new Map(visualOrder.map((c,i)=>[c.id,i*4+4]));
  const upcoming=timelineIndex.upcoming(position,2000).filter(c=>!track(c)?.hidden&&track(c)?.kind==='video'&&media(c.mediaId)?.hasVideo&&!media(c.mediaId)?.offline&&!media(c.stabilizedId)?.offline&&!media(c.mediaId)?.hasImage);
  proxyController.ensure([...visible,...upcoming.slice(0,3)].map(c=>smoothMediaForClip(c,id=>media(id))?.id||c.stabilizedId||c.mediaId));
  const wantedVideos=new Set();
  for(const original of visible) {
    const c=visualDraft?.type==='clip'&&visualDraft.value.id===original.id?visualDraft.value:original;
    wantedVideos.add(c.id);
    const smooth=smoothMediaForClip(c,id=>media(id));
    const previewId=smooth?.id||(media(c.stabilizedId)?.derivedFrom===c.mediaId?c.stabilizedId:c.mediaId);
    const previewOffset=smooth?c.smoothMotion.offsetMs:0;
    const previewUrl=mediaPreviewUrl(previewId);
    if(!videos.has(c.id)) {
      const layer=el('div','preview-layer'),video=media(c.mediaId)?.hasImage?el('img'):(previewCache.take(c.id,previewUrl)||el('video'));
      if(video.tagName==='VIDEO'){video.playsInline=true;video.muted=true;video.preload='auto';}
      if(!video.getAttribute('src'))video.src=previewUrl;
      const root=el('div','preview-surface');
      const entry={root,layer,video,mediaId:previewId,url:previewUrl,canvas:null};
      const repaint=()=>{entry.keyedSignature='';const clip=project?.clips.find(x=>x.id===c.id);if(entry.canvas&&clip)drawProcessed(entry.canvas,video,clip.keyColor,clip.keySimilarity??20,clip.keyBlend??10,clip.fit,cropAt(clip,position-clip.startMs),clipHsl(clip),processedFrames,{custom:clip.keyCustomColor,spill:clip.keySpill,sourceCrop:clip.sourceCrop,...lutOptions(clip)});};
      video.addEventListener('loadeddata',repaint);video.addEventListener('seeked',repaint);video.addEventListener('load',repaint);
      layer.append(video);root.append(layer);$('preview-layers').append(root);videos.set(c.id,entry);
    }
    const entry=videos.get(c.id),{layer,video}=entry;
    if(entry.url!==previewUrl){entry.mediaId=previewId;entry.url=previewUrl;video.src=previewUrl;}
    entry.root.style.zIndex=String(z.get(c.id));
    const elapsed=position-c.startMs;
    const motion=transitionMotion(c,elapsed),animation=clipMotionAt(c.clipMotion,elapsed,duration(c));
    const loop=loopAt(loopPreview?.id===c.id?loopPreview.motion:c.loopMotion,elapsed);
    const bg=c.canvasBackground||defaultCanvasBackground();
    if(bg.mode!=='none') {
      if(!entry.bgLayer){entry.bgLayer=el('div','preview-canvas-background');$('preview-layers').append(entry.bgLayer);}
      entry.bgLayer.style.zIndex=String(z.get(c.id)-1);
      entry.bgLayer.style.opacity=String(fadeLevel(c,elapsed));
      entry.bgLayer.style.backgroundColor=bg.mode==='color'?bg.color:'transparent';
      if(bg.mode==='blur') {
        if(!entry.bgMedia) {
          entry.bgMedia=media(c.mediaId)?.hasImage?el('img'):el('video');
          if(entry.bgMedia.tagName==='VIDEO'){entry.bgMedia.muted=true;entry.bgMedia.playsInline=true;entry.bgMedia.preload='auto';}
          entry.bgLayer.append(entry.bgMedia);
        }
        const b=entry.bgMedia;
        if(b.getAttribute('src')!==previewUrl)b.src=previewUrl;
        b.style.filter=bg.blur?'blur('+canvasBlurSigma(bg,layer.clientWidth,layer.clientHeight)+'px)':'none';
        b.style.transform='scale('+canvasBlurScale(bg)+')';
        if(b.tagName==='VIDEO') {
          const source=timeToSource(c,elapsed),target=(source+c.inMs-previewOffset)/1000,rate=rateAtSource(c,source);
          if(Math.abs(b.playbackRate-rate)>.001)b.playbackRate=rate;
          if(Math.abs(b.currentTime-target)>(playing ? .14 : .001)){try{b.currentTime=target;}catch{}}
          setPlayback(b,playing);
        }
      } else if(entry.bgMedia){if(entry.bgMedia.tagName==='VIDEO')entry.bgMedia.pause();entry.bgMedia.remove();entry.bgMedia=null;}
    } else if(entry.bgLayer) {
      if(entry.bgMedia?.tagName==='VIDEO')entry.bgMedia.pause();
      entry.bgLayer.remove();entry.bgLayer=null;entry.bgMedia=null;
    }
    const transform=sampleTransform(c.keyframes,elapsed,c.rotation||0);
    layer.style.transform='translate('+((transform.x+motion.x+animation.x+loop.x)*100)+'%, '+((transform.y+motion.y+animation.y+loop.y)*100)+'%) rotate('+motion.rotation+'deg) scale('+(transform.scale*motion.scale*animation.scale*loop.scale)+')';
    layer.style.opacity=String(fadeLevel(c,elapsed)*motion.enter*animation.opacity*opacityAt(c,elapsed)/100);
    if(motion.dip) {
      if(!entry.dip){entry.dip=el('div','transition-dip');$('preview-layers').append(entry.dip);}
      entry.dip.style.zIndex=String(z.get(c.id)-2);entry.dip.style.background=motion.dip.color;entry.dip.style.opacity=String(motion.dip.opacity);
    } else if(entry.dip){entry.dip.remove();entry.dip=null;}
    entry.root.style.mixBlendMode=c.blendMode||'normal';
    const surface=surfacePreview?.id===c.id?surfacePreview.surface:c.surface;
    if(hasClipSurface(surface)) {
      if(!entry.surfaceFilter)entry.surfaceFilter=createSurfaceFilter();
      entry.root.style.filter=entry.surfaceFilter.update(surface,entry.root.clientWidth,entry.root.clientHeight);
    } else {entry.root.style.filter='';entry.surfaceFilter?.destroy();entry.surfaceFilter=null;}
    const effects=layerEffectsAt(layerPreview?.id===c.id?{...c,...layerPreview.settings}:c,elapsed);
    let effectCss='';
    if(effects.blur||effects.sharpen||effects.vignette||effects.grain) {
      if(!entry.effectFilter)entry.effectFilter=createLayerEffectFilter();
      effectCss=entry.effectFilter.update(effects,layer.clientWidth,layer.clientHeight,elapsed);
    }
    const grade=layerPreview?.id===c.id?{...c,...layerPreview.settings}:c;
    const curveSettings=curvesPreview?.id===c.id?curvesPreview.settings:c;
    const curveTime=curvesPreview?.id===c.id?curvesPreview.time:playing?Math.floor(elapsed/100)*100:elapsed;
    const curveCss=curveSettings.curveKeys?.length?colorLutCss(curveOutputLuts(curveSettings,curveTime)):colorCurveCss(curveSettings.colorCurves);
    const match=matchPreview?.id===c.id?matchPreview.match:c.colorMatch;
    const look=[colorFilters({...grade,...gradeAt(grade,elapsed)}).css,colorCurveCss(colorMatchCurves(match??null)),curveCss,effectCss].filter(v=>v&&v!=='none').join(' ')||'none';
    const mask=c.extraMasks?.length?multiMaskStyle(c,elapsed):maskStyle(c,elapsed),shape=shapePreview(c,elapsed),wipe=shape||(elapsed<(c.fadeInMs||0)?previewWipe(c,elapsed):null);
    layer.style.maskImage=wipe&&mask.image!=='none'?[wipe,mask.image].join(','):wipe||mask.image;
    layer.style.maskComposite=wipe&&mask.image!=='none'?'intersect, '+mask.composite:wipe?'add':mask.composite;
    layer.style.maskSize=shape||c.extraMasks?.length||['polygon','bezier'].includes(c.maskType)?'100% 100%':'auto';
    video.style.objectFit=c.fit||'contain';
    const dimensions=media(c.mediaId),boxAspect=layer.clientWidth/Math.max(1,layer.clientHeight);
    if(bg.mode!=='none'&&(c.fit||'contain')==='contain'&&dimensions?.width&&dimensions?.height&&boxAspect>0) {
      const aspect=dimensions.width/dimensions.height;
      video.style.position='absolute';video.style.inset='0';video.style.margin='auto';
      video.style.width=Math.min(1,aspect/boxAspect)*100+'%';
      video.style.height=Math.min(1,boxAspect/aspect)*100+'%';
    } else {
      for(const key of ['position','inset','margin','width','height'])video.style[key]='';
    }
    const crop=cropAt(c,elapsed);video.style.objectPosition=c.fit==='cover'?crop.x+'% '+crop.y+'%':'center';
    const orientation='rotate('+(sampleTransform(c.keyframes,elapsed,c.rotation||0).rotation+loop.rotation)+'deg) scale('+(c.flipX?-1:1)+','+(c.flipY?-1:1)+')';
    video.style.transform=orientation;if(entry.canvas)entry.canvas.style.transform=orientation;
    const hsl=clipHsl(c),lut=lutOptions(c);
    if((c.keyColor&&c.keyColor!=='none')||hasHsl(hsl)||c.sourceCrop||(lut.lut&&lut.lutStrength)) {
      if(!entry.canvas){entry.canvas=el('canvas','keyed-preview');layer.append(entry.canvas);}
      entry.canvas.style.transform=orientation;
      video.style.visibility='hidden';entry.canvas.style.filter=look;
      const mediaTime=video.tagName==='VIDEO'?Math.floor(video.currentTime*(media(previewId)?.fps||30)):0;
      const keyedSignature=[mediaTime,c.keyColor,c.keyCustomColor,c.keySpill,c.keySimilarity,c.keyBlend,JSON.stringify(hsl),JSON.stringify(c.sourceCrop),c.lutId,lut.lutStrength,c.fit,crop.x.toFixed(2),crop.y.toFixed(2),layer.clientWidth,layer.clientHeight].join('|');
      if(entry.keyedSignature!==keyedSignature&&(video.videoWidth||video.naturalWidth)) {
        drawProcessed(entry.canvas,video,c.keyColor,c.keySimilarity??20,c.keyBlend??10,c.fit,crop,hsl,processedFrames,{custom:c.keyCustomColor,spill:c.keySpill,sourceCrop:c.sourceCrop,...lut});entry.keyedSignature=keyedSignature;
      }
    } else {
      entry.canvas?.remove();entry.canvas=null;entry.keyedSignature='';video.style.visibility='';video.style.filter=look;
    }
    if(video.tagName==='VIDEO') {
      const source=timeToSource(c,elapsed);
      const rate=rateAtSource(c,source);if(Math.abs(video.playbackRate-rate)>.001)video.playbackRate=rate;
      const target = (source + c.inMs - previewOffset) / 1000;
      if (Math.abs(video.currentTime-target) > (playing ? .14 : .001)) {try {video.currentTime=target;} catch {}}
      setPlayback(video,playing);
    }
  }
  for(const [id,{layer,video,dip,effectFilter,bgLayer,bgMedia}] of videos)if(!wantedVideos.has(id)){
    if(video.tagName==='VIDEO')previewCache.release(video);if(bgMedia?.tagName==='VIDEO')bgMedia.pause();
    videos.get(id)?.surfaceFilter?.destroy();videos.get(id)?.root.remove();dip?.remove();bgLayer?.remove();effectFilter?.destroy();videos.delete(id);
  }
  const wantedAdjustments=new Set();
  for(const a of activeAdjustments) {
    wantedAdjustments.add(a.id);
    let overlay=adjustmentOverlays.get(a.id);
    if(!overlay){overlay=el('div','preview-adjustment');$('preview-layers').append(overlay);adjustmentOverlays.set(a.id,overlay);}
    overlay.style.zIndex=String(z.get(a.id));
    const w=$('preview-layers').clientWidth,h=$('preview-layers').clientHeight;
    if(a.videoEffect) {
      if(!overlay.effectPreview)overlay.effectPreview=createVideoEffectPreview();
      Object.assign(overlay.style,overlay.effectPreview.style(a.videoEffect,position-a.startMs,w,h));
    } else {
      overlay.effectPreview?.destroy();overlay.effectPreview=null;overlay.style.opacity='1';overlay.style.backgroundImage='none';
      if(a.censor)Object.assign(overlay.style,censorOverlayStyle(a,position-a.startMs,w,h));
      else Object.assign(overlay.style,{backdropFilter:adjustmentCss(a,w,h),maskImage:'none',maskComposite:'add',backgroundColor:'transparent'});
    }
  }
  for(const [id,overlay] of adjustmentOverlays)if(!wantedAdjustments.has(id)){overlay.effectPreview?.destroy();overlay.remove();adjustmentOverlays.delete(id);}
  previewCache.update(upcoming.slice(0,3).map(c=>({id:c.id,url:mediaPreviewUrl(smoothMediaForClip(c,id=>media(id))?.id||c.stabilizedId||c.mediaId),time:(c.inMs-(smoothMediaForClip(c,id=>media(id))?c.smoothMotion.offsetMs:0))/1000})));
  $('preview-empty').hidden=!!visible.length;
  $('preview-empty').textContent=active.some(c=>track(c)?.kind==='video'&&(media(c.mediaId)?.offline||media(c.stabilizedId)?.offline))?'Medio sin conexión. Reenlázalo desde la biblioteca.':'Importa un video para comenzar';
  const wanted = new Set();
  for (const c of active) {
    const audioTrack=audioTrackIndex.get(c.trackId);
    const volume=volumePreview?.id===c.id?{...c,...volumePreview.settings}:c;
    if (!media(c.mediaId)?.hasAudio || media(c.mediaId)?.offline || c.muted || !trackAudible(audioTrack,solo) || (!volume.volumeKeyframes?.length&&volume.volumePct===0)) continue;
    wanted.add(c.id);
    const pitch=c.pitchSemitones??0;
    const noise=c.noiseReduction??0;
    const audioUrl=pitch||noise?pitchPreviewUrl(c.mediaId,pitch,noise):mediaPreviewUrl(c.mediaId);
    if (!audio.has(c.id)) {
      const element=new Audio();
      element.preservesPitch=true;
      if(audioUrl)element.src=audioUrl;
      let chain=null;
      if(audioContext){try {chain=createAudioMixChain(audioContext,element);} catch {}}
      audio.set(c.id,{element,chain,gain:chain?.gain,url:audioUrl});
    }
    const entry=audio.get(c.id),{element:a,gain}=entry,elapsed=position-c.startMs;
    const mix=audioMixPreview?.id===c.id?audioMixPreview.settings:null;
    entry.chain?.update(mix?.audioMix||c.audioMix,mix?.audioMixKeys??c.audioMixKeys,elapsed,c.audioEcho);
    entry.chain?.updateTrack(trackAudio(audioTrack).pan);
    if(!audioUrl){a.pause();continue;}
    if(entry.url!==audioUrl){entry.url=audioUrl;a.src=audioUrl;}
    const source=timeToSource(c,elapsed),target=(source+c.inMs)/1000;
    const level=volumeAt(volume,elapsed)/100*duckAt(c,elapsed)*Math.pow(10,(c.gainDb||0)/20)*trackGain(audioTrack)*fadeLevel(c,elapsed,true);
    if(gain)gain.gain.value=level;else a.volume=Math.min(1,level);
    const rate=rateAtSource(c,source);if(Math.abs(a.playbackRate-rate)>.001)a.playbackRate=rate;
    if (Math.abs(a.currentTime-target) > (playing ? .15 : .002)) {try {a.currentTime=target;} catch {}}
    setPlayback(a,playing);
  }
  for (const [id,{element:a,chain}] of audio) if (!wanted.has(id)) {a.pause();chain?.disconnect();audio.delete(id);}
  const caps=captionIndex.activeInOrder(position);
  const titleDraft=visualDraft?.type==='title'?visualDraft.value:null;
  const titles=titleIndex.activeInOrder(position).filter(t=>t.id!==titleDraft?.id);
  if(titleDraft&&position>=titleDraft.startMs&&position<titleDraft.endMs)titles.push(titleDraft);
  if(titleDraft)titles.sort((a,b)=>(titleIndex.order.get(a.id)??Infinity)-(titleIndex.order.get(b.id)??Infinity));
  const signature=JSON.stringify([titles,project.canvas]);
  if(signature!==titleSignature) {
    titleSignature=signature;$('preview-titles').replaceChildren();
    for(const t of titles) {
      const node=el('div','preview-title',t.reveal?'':t.text);
      if(t.reveal)for(const p of revealParts(t.text,t.reveal.unit)){
        const span=el('span',null,p.text);span.dataset.reveal=String(p.index);node.append(span);
      }
      node.dataset.titleId=t.id;
      node.style.left=t.x*100+'%';node.style.top=t.y*100+'%';
      node.style.fontSize=t.size/10.8+'cqw';
      node.style.color=titleCssColor(t.color);typographyCss(node,t.typography);
      if(t.box)node.classList.add('title-box');
      $('preview-titles').append(node);
    }
  }
  [...$('preview-titles').children].forEach((node,i)=>{
    const t=titles[i];if(!t)return;
    const motion=titleMotion(t,position);
    if(t.reveal){const count=revealCount(t,position);for(const span of node.querySelectorAll('[data-reveal]'))span.style.visibility=+span.dataset.reveal<count?'visible':'hidden';}
    node.style.opacity=String(motion.opacity);node.style.left=(t.x+motion.x)*100+'%';node.style.top=(t.y+motion.y)*100+'%';
    node.style.transform='translate(-50%, -50%) scale('+(motion.scale??1)+')';
  });
  const captionNode=$('preview-caption'),capSignature=JSON.stringify(caps);
  if(capSignature!==captionSignature) {
    captionSignature=capSignature;captionNode.replaceChildren();
    for(const cap of caps) {
      const node=el('div','preview-caption-line'),type=cap.typography||{...defaultTypography(),boxOpacity:cap.style==='highlight'?80:65};
      if(cap.reveal)for(const p of revealParts(cap.text,cap.reveal.unit)){
        const span=el('span',null,p.text);span.dataset.reveal=String(p.index);
        if(cap.wordHighlight&&p.wordIndex>=0)span.dataset.word=String(p.wordIndex);node.append(span);
      } else if(cap.wordHighlight)for(const p of captionWordParts(cap.text)) {
        const span=el('span',null,p.text);if(p.index!=null)span.dataset.word=String(p.index);node.append(span);
      } else node.textContent=cap.text;
      typographyCss(node,type);
      Object.assign(node.style,{fontSize:(cap.style==='bold'?76:60)/10.8+'cqw',color:cap.style==='highlight'?'yellow':'white',
        background:'rgba(0,0,0,'+type.boxOpacity/100+')',padding:'0 1cqw'});
      captionNode.append(node);
    }
  }
  [...captionNode.children].forEach((node,i)=>{
    const m=titleMotion(caps[i],position);
    const cap=caps[i];if(cap.wordHighlight)for(const span of node.querySelectorAll('[data-word]'))
      span.style.color=wordColorAt(cap.wordHighlight,+span.dataset.word,position-cap.startMs);
    if(cap.reveal){const count=revealCount(cap,position);for(const span of node.querySelectorAll('[data-reveal]'))span.style.visibility=+span.dataset.reveal<count?'visible':'hidden';}
    node.style.opacity=String(m.opacity);node.style.left='calc(50% + '+m.x*100+'cqw)';
    node.style.bottom='calc('+((captionBottoms.get(caps[i].id)||150)/10.8)+'cqw + '+(-m.y*100)+'%)';
    node.style.transformOrigin='center bottom';node.style.transform='translateX(-50%) scale('+(m.scale??1)+')';
  });
  captionNode.hidden=!caps.length;
  $('seek').max = Math.max(1,total()); $('seek').value = position; $('time').textContent = clock(position);
  $('timecode-display').textContent=formatTimecode(position,project?.frameRate??30,project?.timecodeMode??'nonDrop');
  const scale = Math.max(10000,total()*1.08);
  document.querySelectorAll('.playhead').forEach(h => h.style.setProperty('--playhead',position/scale*100+'%'));
  visualEditor?.update();
  censorEditor?.sync();
}
function seek(ms) {position = Math.max(0,Math.min(total(),ms)); syncMedia();revealTimelineTime(position);}
function stop() {if(recording)finishVoice();playing=false; cancelAnimationFrame(frame); $('play').textContent='▶';
  $('track-mixer-play').textContent='Reproducir';
  $('audio-mix-play').textContent='Reproducir vista previa';syncMedia();}
function tick(now) {
  if (!playing) return;
  playbackMetrics.frame(now-lastTick);
  if(now-playbackMetrics.lastQuality>=500)playbackMetrics.sampleVideos([...videos.values()].map(e=>e.video),now);
  position += Math.min(100,now-lastTick); lastTick=now;
  const mixClip=($('audio-mix-dialog').open||$('volume-graph-dialog').open)&&project?.clips.find(c=>c.id===selected);
  if(mixClip&&!recording&&position>=mixClip.startMs+duration(mixClip)){position=mixClip.startMs;stop();return;}
  if (!recording&&position >= total()) {position=total(); stop(); return;}
  syncMedia();
  if($('timeline-follow').checked&&now-lastTimelineFollow>100){lastTimelineFollow=now;revealTimelineTime(position,true);}
  frame=requestAnimationFrame(tick);
}
let lastTimelineFollow=0;
function render() {
  if (!project) return;
  if(selectedText&&!project[selectedText.kind==='title'?'titles':'captions']?.some(t=>t.id===selectedText.id))selectedText=null;
  if(editingTitle&&!project.titles?.some(t=>t.id===editingTitle))$('title-reset').click();
  if(editingCaption&&!project.captions?.some(t=>t.id===editingCaption))$('caption-reset').click();
  if(selectedText){
    const title=selectedText.kind==='title',item=project[title?'titles':'captions'].find(t=>t.id===selectedText.id),prefix=title?'title':'caption';
    if(!$(prefix+'-form').contains(document.activeElement)){$(prefix+'-start').value=seconds(item.startMs);$(prefix+'-end').value=seconds(item.endMs);}
  }
  for(const id of selection)if(!project.clips.some(c=>c.id===id))selection.delete(id);
  for(const id of [...selection])for(const key of linkedIds(id))selection.add(key);
  if(!selected||!selection.has(selected))selected=[...selection].at(-1)||null;
  $('selection-count').textContent=selection.size>1?selection.size+' clips seleccionados':'';
  updateRollEditor();
  updateSlideEditor();
  updateRippleTrimEditor();
  $('link-clips').disabled=selection.size<2||[...selection].some(id=>project.clips.find(c=>c.id===id)?.linkId);
  const layoutClips=[...selection].map(id=>project.clips.find(c=>c.id===id)).filter(c=>project.tracks.find(t=>t.id===c?.trackId)?.kind==='video');
  $('layout-open').disabled=layoutClips.length<2||layoutClips.length>4||new Set(layoutClips.map(c=>c.trackId)).size!==layoutClips.length;
  $('unlink-clips').disabled=![...selection].some(id=>project.clips.find(c=>c.id===id)?.linkId);
  compoundEditor.update();
  multicamEditor.update();
  const canvas=resolveCanvas(project);
  canvasGuidesEditor.update();
  videoScopes.update();
  timebaseEditor.update();
  $('canvas-select').value=project.canvas||'vertical';
  $('canvas-custom-open').hidden=project.canvas!=='custom';
  $('export-canvas-size').textContent='Dimensiones del lienzo · '+canvas.width+' × '+canvas.height;
  document.querySelector('.preview-frame').style.aspectRatio=canvas.width+' / '+canvas.height;
  $('revision').textContent = 'Proyecto local · r' + project.revision;
  $('export').disabled = !(project.clips.length||project.titles?.length||project.captions?.length) || !!job;
  renderMedia();renderTracks();renderInspector();syncMedia();
}
$('import').onclick = () => $('files').click();
$('files').onchange = async e => {
  try {
    for (const file of e.target.files) {
      status('Importando ' + file.name + '…');
      const binId=mediaLibrary?.getImportBin();
      await api('/api/import?name='+encodeURIComponent(file.name)+(binId?'&binId='+encodeURIComponent(binId):''),{method:'POST',body:file});
    }
    await refresh(); status('Medios importados');
  } catch(e) {fail(e); await refresh().catch(fail);}
  $('files').value='';
};
$('play').onclick = () => {
  if (playing) return stop();
  if (!total()) return;
  if(!audioContext && window.AudioContext) {
    try {
      audioContext=new AudioContext();
      for(const {element,chain} of audio.values()){element.pause();chain?.disconnect();}
      audio.clear();
    } catch {}
  }
  audioContext?.resume().catch(()=>{});
  if (position >= total()) position=0;
  playbackMetrics.reset();playing=true; lastTick=performance.now(); $('play').textContent='Ⅱ'; syncMedia(); frame=requestAnimationFrame(tick);
};
function finishVoice() {
  if(!recording)return;
  const r=recording;recording=null;voiceBusy=true;
  $('record-voice').textContent='● Voz';$('record-voice').disabled=true;$('seek').disabled=false;
  if(r.recorder.state!=='inactive')r.recorder.stop();
  r.stream.getTracks().forEach(t=>t.stop());
}
$('record-voice').onclick=async()=>{
  if(recording)return stop();
  if(voiceBusy)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return status('La grabación de micrófono no está disponible');
  let stream;
  try {
    voiceBusy=true;$('record-voice').disabled=true;
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const recorder=new MediaRecorder(stream),chunks=[],startMs=Math.round(position);
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorder.onstop=async()=>{
      try {
        const context=audioContext||new AudioContext();
        const decoded=await context.decodeAudioData(await new Blob(chunks,{type:recorder.mimeType}).arrayBuffer());
        const wav=wavFromAudio(decoded);
        if(!audioContext)await context.close();
        const m=await api('/api/import?name='+encodeURIComponent('Voz-'+Date.now()+'.wav'),{method:'POST',body:wav});
        await refresh();
        if(await command('addTrack',{kind:'audio',name:'Voz en off'})) {
          const track=project.tracks.at(-1);
          await addMedia(m.id,track.id,startMs);
        }
        status('Voz en off añadida');
      } catch(e){fail(e);}
      finally {voiceBusy=false;$('record-voice').disabled=false;}
    };
    recorder.onerror=()=>{if(recording)stop();};
    recording={recorder,stream};recorder.start();
    $('record-voice').textContent='■ Detener voz';$('record-voice').disabled=false;$('seek').disabled=true;
    voiceBusy=false;
    if(!playing){playbackMetrics.reset();playing=true;lastTick=performance.now();$('play').textContent='Ⅱ';frame=requestAnimationFrame(tick);}
    status('Grabando voz…');
  } catch(e){stream?.getTracks().forEach(t=>t.stop());recording=null;voiceBusy=false;$('record-voice').disabled=false;fail(e);}
};
$('seek').oninput = e => seek(+e.target.value);
$('undo').onclick = () => command('undo');
$('redo').onclick = () => command('redo');
function openCanvasDialog() {
  const size=project.canvasSize||resolveCanvas(project);
  $('canvas-width').value=size.width;$('canvas-height').value=size.height;
  $('canvas-status').textContent='Dimensiones pares entre 160 y 7680 px. Proporción entre 1:4 y 4:1.';
  $('canvas-dialog').showModal();
}
$('canvas-select').onchange=e=>{
  if(e.target.value==='custom')openCanvasDialog();
  else command('setCanvas',{canvas:e.target.value});
};
$('canvas-custom-open').onclick=openCanvasDialog;
$('canvas-swap').onclick=()=>{const w=$('canvas-width').value;$('canvas-width').value=$('canvas-height').value;$('canvas-height').value=w;};
$('canvas-close').onclick=()=>$('canvas-dialog').close();
$('canvas-dialog').addEventListener('close',()=>{$('canvas-select').value=project.canvas||'vertical';});
$('canvas-form').onsubmit=async e=>{
  e.preventDefault();const canvasSize={width:+$('canvas-width').value,height:+$('canvas-height').value};
  if(!validCanvasSize(canvasSize)){$('canvas-status').textContent='Usa dimensiones pares con una proporción entre 1:4 y 4:1.';return;}
  if(await command('setCanvas',{canvas:'custom',canvasSize}))$('canvas-dialog').close();
};
function updateKeyControls() {
  $('key-custom-row').hidden=$('key-color').value!=='custom';
}
$('key-color').onchange=updateKeyControls;
setupChromaSampler({getClip:()=>project?.clips.find(c=>c.id===selected),getMedia:media,getPosition:()=>position,stop});
function updateMaskControls() {
  const polygon=$('mask-type').value==='polygon',bezier=$('mask-type').value==='bezier';
  $('polygon-open').hidden=!polygon;$('bezier-open').hidden=!bezier;$('mask-bounds').hidden=polygon||bezier;$('mask-feather-label').hidden=bezier;
  $('mask-bounds-open').hidden=!['rectangle','ellipse'].includes($('mask-type').value);
  $('multi-mask-open').disabled=$('mask-type').value==='none'||!project?.clips.find(c=>c.id===selected)?.maskType||project?.clips.find(c=>c.id===selected)?.maskType==='none';
}
$('mask-type').onchange=updateMaskControls;
setupMultiMaskEditor({getClip:()=>project?.clips.find(c=>c.id===selected),
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},
  save:extraMasks=>command('setClipSettings',{clipId:selected,settings:{extraMasks}})});
setupPolygonEditor({
  getClip:()=>project?.clips.find(c=>c.id===selected),
  getCanvas:()=>resolveCanvas(project),
  prepare:c=>{stop();seek(c.startMs);},
  getSource:c=>videos.get(c.id)?.video,
  save:points=>command('setClipSettings',{clipId:selected,settings:{maskType:'polygon',maskPoints:points}})
});
setupBezierEditor({getClip:()=>project?.clips.find(c=>c.id===selected),getCanvas:()=>resolveCanvas(project),
  getSource:c=>videos.get(c.id)?.video,getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},
  save:(id,settings)=>command('setClipSettings',{clipId:id,settings})});
setupMaskBoundsEditor({getClip:()=>project?.clips.find(c=>c.id===selected),getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},
  getType:()=>$('mask-type').value,getBounds:()=>({x:+$('mask-x').value,y:+$('mask-y').value,width:+$('mask-width').value,
    height:+$('mask-height').value,feather:+$('mask-feather').value}),
  save:(id,settings)=>command('setClipSettings',{clipId:id,settings})});
const openCurves=setupColorCurves({getClip:()=>{const c=project?.clips.find(c=>c.id===selected);return c&&{...c,timelineDuration:duration(c)};},
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},preview:(id,settings,time)=>{curvesPreview=id?{id,settings,time}:null;syncMedia();},
  save:(colorCurves,curveKeys,id)=>command('setClipSettings',{clipId:id,settings:{colorCurves,curveKeys}})});
setupColorMatch({getProject:()=>project,getClip:()=>project?.clips.find(c=>c.id===selected),getPosition:()=>position,
  seekTo:ms=>{stop();seek(ms);},api,commit:command,prepare:stop,
  preview:(id,match)=>{matchPreview=id&&match?{id,match}:null;if(project)syncMedia();}});
setupSpeedRamp({getClip:()=>project?.clips.find(c=>c.id===selected),
  save:(clipId,speedCurve)=>command('setClipSettings',{clipId,settings:{speedCurve}})});
setupSourceCrop({getClip:()=>project?.clips.find(c=>c.id===selected),
  getMedia:c=>{const derived=media(c.stabilizedId);return derived?.derivedFrom===c.mediaId?derived:media(c.mediaId);},
  save:(clipId,sourceCrop)=>command('setClipSettings',{clipId,settings:{sourceCrop}})});
setupColorLuts({getProject:()=>project,getClip:()=>{const c=project?.clips.find(c=>c.id===selected);return c&&{...c,timelineDuration:duration(c)};},getPosition:()=>position,
  getMedia:c=>media(c.mediaId),commit:command});
openAdjustment=setupAdjustmentEditor({getProject:()=>project,getPosition:()=>position,command,openCurves,
  seekTo:ms=>{stop();seek(ms);},preview:draft=>{adjustmentDraft=draft;if(project){position=Math.min(position,total());syncMedia();}}});
censorEditor=setupCensorEditor({getProject:()=>project,getPosition:()=>position,
  getSelected:()=>project?.clips.find(c=>c.id===selected&&project.tracks.find(t=>t.id===c.trackId)?.kind==='video'),
  getCanvas:()=>resolveCanvas(project),seekTo:ms=>{stop();seek(ms);},command,
  preview:draft=>{adjustmentDraft=draft;if(project)syncMedia();}});
$('add-adjustment').addEventListener('click',()=>censorEditor.close(),{capture:true});
$('add-video-effect').addEventListener('click',()=>censorEditor.close(),{capture:true});
setupLayerEffectEditor({getClip:()=>{const c=project?.clips.find(c=>c.id===selected);return c&&{...c,timelineDuration:duration(c)};},
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},preview:(id,settings)=>{layerPreview=id?{id,settings}:null;syncMedia();},
  save:(id,settings)=>command('setClipSettings',{clipId:id,settings})});
setupClipSurfaceEditor({getClip:()=>{const c=project?.clips.find(c=>c.id===selected);return c&&{...c,timelineDuration:duration(c)};},
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},preview:(id,settings)=>{surfacePreview=id?{id,...settings}:null;if(project)syncMedia();},
  save:(clipId,settings)=>command('setClipSettings',{clipId,settings})});
setupLoopMotionEditor({getClip:()=>{const c=project?.clips.find(c=>c.id===selected);return c&&{...c,timelineDuration:duration(c)};},
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},preview:(id,motion)=>{loopPreview=id?{id,motion}:null;if(project)syncMedia();},
  save:(clipId,settings)=>command('setClipSettings',{clipId,settings})});
setupColorAutomationEditor({getClip:()=>{const c=project?.clips.find(c=>c.id===selected);return c&&{...c,timelineDuration:duration(c)};},
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},preview:(id,settings)=>{layerPreview=id?{id,settings}:null;syncMedia();},
  save:(id,settings)=>command('setClipSettings',{clipId:id,settings})});
function visualTarget(type,id) {
  if(!project||!id)return null;
  const original=(type==='title'?project.titles:project.clips)?.find(x=>x.id===id);
  if(!original)return null;
  const value=visualDraft?.type===type&&visualDraft.value.id===id?visualDraft.value:original;
  if(type==='title')return position>=value.startMs&&position<value.endMs?{type,value}:null;
  const track=project.tracks.find(t=>t.id===value.trackId);
  if(track?.kind!=='video'||track.hidden||track.locked||position<value.startMs||position>=value.startMs+duration(value))return null;
  return {type,value,timeMs:Math.round(position-value.startMs)};
}
function getVisualBounds(target) {
  const frame=document.querySelector('.preview-frame').getBoundingClientRect();
  if(target.type==='title') {
    const node=[...$('preview-titles').children].find(n=>n.dataset.titleId===target.value.id);
    if(!node)return null;const r=node.getBoundingClientRect();
    return {cx:r.left-frame.left+r.width/2,cy:r.top-frame.top+r.height/2,width:r.width,height:r.height,angle:0};
  }
  const c=target.value,m=media(c.mediaId),elapsed=position-c.startMs;
  const transform=sampleTransform(c.keyframes,elapsed,c.rotation||0);
  const roi=m?.width&&m?.height?sourceCropPixels(c.sourceCrop,m.width,m.height):null;
  return visualBounds({width:frame.width,height:frame.height,mediaWidth:roi?.width,mediaHeight:roi?.height,fit:c.fit,
    crop:cropAt(c,elapsed),transform,rotation:transform.rotation,motion:transitionMotion(c,elapsed)});
}
const canvasGuidesEditor=setupCanvasGuides({getProject:()=>project,save:guides=>command('setCanvasGuides',{guides})});
const videoScopes=setupVideoScopes({getPosition:()=>position,getDuration:total,getRevision:()=>project?.revision,
  analyze:body=>{stop();return api('/api/video-scopes/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}});
visualEditor=setupVisualTransform({
  getGuides:()=>project?.canvasGuides,showSnap:lines=>canvasGuidesEditor.showSnap(lines),
  getTarget:()=>visualTitleId?visualTarget('title',visualTitleId):visualTarget('clip',selected),
  getBounds:getVisualBounds,
  pickTarget:point=>{
    const titles=[...(project?.titles||[])].reverse();
    for(const t of titles){const target=visualTarget('title',t.id);if(target&&insideVisualBounds(point,getVisualBounds(target)))return target;}
    const order=new Map((project?.tracks||[]).map((t,i)=>[t.id,i]));
    const clips=[...(project?.clips||[])].sort((a,b)=>order.get(b.trackId)-order.get(a.trackId)||b.startMs-a.startMs);
    for(const c of clips){const target=visualTarget('clip',c.id);if(target&&insideVisualBounds(point,getVisualBounds(target)))return target;}
    return null;
  },
  selectTarget:target=>{if(target.type==='title')editTitle(target.value,false);else{selectOnly(target.value.id);render();}},
  preview:draft=>{visualDraft=draft;syncMedia();},
  save:async(target,draft)=>{
    const v=draft.value;
    if(target.type==='title'){
      const ok=await command('updateTitle',v);
      if(ok&&editingTitle===v.id){$('title-x').value=v.x.toFixed(4);$('title-y').value=v.y.toFixed(4);$('title-size').value=v.size;}
      return ok;
    }
    return command('setTransform',{clipId:v.id,keyframes:v.keyframes||[],rotation:v.rotation||0});
  },stop
});
const keyframeGraph=setupKeyframeGraph({getClip:()=>project?.clips.find(c=>c.id===selected),getPosition:()=>position,
  seekTo:ms=>{stop();seek(ms);},preview:value=>{visualDraft=value?{type:'clip',value}:null;syncMedia();},
  save:(clipId,settings)=>command('setKeyframeGraph',{clipId,...settings})});
$('key-graph-open').onclick=()=>{stop();keyframeGraph.open('x');};
$('opacity-graph-open').onclick=()=>{stop();keyframeGraph.open('opacityPct');};
setupAudioMixEditor({getClip:()=>project?.clips.find(c=>c.id===selected),getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},
  preview:(id,settings)=>{audioMixPreview=id?{id,settings}:null;syncMedia();},
  play:()=>{if(playing){stop();return false;}const c=project?.clips.find(x=>x.id===selected);if(!c)return false;
    seek(c.startMs);$('play').click();return playing;},
  stop,save:(id,settings)=>command('setClipSettings',{clipId:id,settings})});
volumeGraphUpdate=setupVolumeEnvelope({getClip:()=>project?.clips.find(c=>c.id===selected),getMedia:c=>media(c.mediaId),
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},isPlaying:()=>playing,
  preview:(id,settings)=>{volumePreview=id?{id,settings}:null;syncMedia();},
  loadWave:m=>{
    if(!m?.hasAudio||m.offline)return null;
    if(!waveforms.has(m.id))waveforms.set(m.id,api('/api/waveform/'+m.id).catch(()=>null));
    return waveforms.get(m.id);
  },
  play:()=>{if(playing){stop();return false;}const c=project?.clips.find(x=>x.id===selected);if(!c)return false;
    seek(c.startMs);$('play').click();return playing;},
  stop,save:(clipId,keyframes)=>command('setVolumeKeyframes',{clipId,keyframes})});
const updateRollEditor=setupRollEditor({getProject:()=>project,getSelected:()=>selected,save:args=>command('roll',args)});
const updateSlideEditor=setupSlideEditor({getProject:()=>project,getSelected:()=>selected,save:args=>command('slide',args)});
const updateRippleTrimEditor=setupRippleTrimEditor({getProject:()=>project,getSelected:()=>selected,save:args=>command('rippleTrim',args)});
setupHslEditor({getClip:()=>{const c=project?.clips.find(c=>c.id===selected);return c&&{...c,timelineDuration:duration(c)};},
  getPosition:()=>position,seekTo:ms=>{stop();seek(ms);},preview:(id,settings)=>{hslPreview=id?{id,settings}:null;syncMedia();},
  save:(id,settings)=>command('setClipSettings',{clipId:id,settings})});
const proxyController=setupProxies({api,report:status,onChange:()=>{if(project){renderMedia();syncMedia();}}});
const openSource=setupSourceEditor({getProject:()=>project,getSelected:()=>project?.clips.find(c=>c.id===selected),getPosition:()=>position,prepare:()=>stop(),
  saveRange:(mediaId,range)=>command('setSourceRange',{mediaId,range}),
  insert:async args=>{const clipId=uid();if(!await command('insertMedia',{...args,clipId,rememberSourceRange:true}))return false;selectOnly(clipId);position=project.clips.find(c=>c.id===clipId)?.startMs??args.startMs;render();return true;}});
$('slip-form').onsubmit=async e=>{e.preventDefault();if(selected)await command('slip',{clipId:selected,offsetMs:Math.round(+$('slip-offset').value*1000)});};
function afterProjectSwitch() {
  timelineClipboard=null;attributeClipboard=null;mediaLibrary?.reset();selectOnly(null);position=0;render();status('Proyecto abierto');
}
const localProjects=setupProjectLibrary({api,command,getProject:()=>project,getPosition:()=>position,prepare:stop,afterSwitch:afterProjectSwitch});
const timebaseEditor=setupTimebaseEditor({getProject:()=>project,getDuration:total,save:settings=>command('setTimebase',settings),seek:ms=>{stop();seek(ms);}});
$('new-project').onclick = async () => {if(confirm('¿Crear un proyecto vacío? El actual se conservará en Proyectos.')&&await command('newProject')){stop();afterProjectSwitch();}};
$('open-project').onclick = () => $('project-file').click();
$('project-file').onchange = async e => {
  const file=e.target.files[0];
  try {
    if(!file||!confirm('¿Abrir este proyecto local?'))return;
    const signature=new Uint8Array(await file.slice(0,4).arrayBuffer());
    stop();
    if(signature[0]===0x50&&signature[1]===0x4b&&signature[2]===3&&signature[3]===4) {
      status('Abriendo paquete y copiando medios…');
      project=await api('/api/project/import',{method:'POST',headers:{'x-bloodcut-revision':String(project.revision)},body:file});
    } else {
      if(!await command('openProject',{project:JSON.parse(await file.text())}))return;
    }
    timelineClipboard=null;mediaLibrary?.reset();selectOnly(null);position=0;render();status('Proyecto abierto');
  } catch(err){fail(err);await refresh().catch(fail);}
  finally{e.target.value='';}
};
$('save-project').onclick = () => {
  if(!project)return;
  const a=el('a');a.href='/api/project/bundle?key='+encodeURIComponent(token);
  a.download='BloodCut.bloodcut';a.click();status('Preparando descarga del proyecto con sus medios…');
};
$('split').onclick = async () => {
  const fps=project.frameRate??30,at=$('snap').checked?frameToMs(frameAtMs(position,fps),fps):Math.round(position);
  if(selectedText){
    const {kind,id}=selectedText,item=project[kind==='title'?'titles':'captions'].find(t=>t.id===id),newId=uid();
    if(!item||at<=item.startMs||at>=item.endMs)return status('Coloca el cursor dentro del texto seleccionado.');
    if(await command('splitText',{kind,id,atMs:at,newId}))selectText(kind,newId);return;
  }
  const c=project.clips.find(c => c.id===selected); if (!c) return;
  if (at<=c.startMs || at>=c.startMs+duration(c)) return status('Coloca el cursor dentro del clip seleccionado.');
  command('split',{clipId:c.id,atMs:at,newId:uid()});
};
$('delete').onclick = async () => {
  if(selectedText){const {kind,id}=selectedText;if(await command(kind==='title'?'deleteTitle':'deleteCaption',{id}))$(kind==='title'?'title-reset':'caption-reset').click();return;}
  return selection.size>1?command('deleteGroup',{clipIds:[...selection]}):selected&&command('delete',{clipId:selected});
};
$('attributes-copy').onclick=()=>{
  const c=project.clips.find(x=>x.id===selected);if(!c)return;
  const kinds=clipKinds(c,trackIndex.get(c.trackId),media(c.mediaId));
  if(!kinds.length)return status('El clip no tiene atributos compatibles.');
  attributeClipboard=copyAttributes(c,kinds);attributeSourceName=media(c.mediaId)?.name||'Clip';
  render();status('Atributos copiados de '+attributeSourceName);
};
$('attributes-paste').onclick=()=>{
  if(!attributeClipboard||!selection.size)return;
  $('attributes-description').textContent='Origen · '+attributeSourceName+'  |  '+selection.size+' clips seleccionados. Se aplicarán las categorías compatibles con cada clip.';
  $('attributes-status').textContent='';
  const box=$('attributes-groups');box.replaceChildren();
  for(const name of availableGroups(attributeClipboard.kinds)){
    const label=el('label','check-label'),input=el('input');input.type='checkbox';input.value=name;input.checked=true;
    label.append(input,document.createTextNode(attributeGroups[name].label));box.append(label);
  }
  $('attributes-dialog').showModal();
};
$('attributes-close').onclick=()=>$('attributes-dialog').close();
$('attributes-form').onsubmit=async e=>{
  e.preventDefault();const groups=[...$('attributes-groups').querySelectorAll('input:checked')].map(x=>x.value);
  if(!groups.length){$('attributes-status').textContent='Selecciona al menos una categoría.';return;}
  const ok=await command('pasteAttributes',{clipIds:[...selection],clipboard:attributeClipboard,groups});
  if(ok){$('attributes-dialog').close();status('Atributos aplicados');}
  else $('attributes-status').textContent=$('status').textContent;
};
$('link-clips').onclick=async()=>{
  if(await command('linkClips',{clipIds:[...selection]})){selectOnly(selected);render();status('Clips vinculados');}
};
$('unlink-clips').onclick=async()=>{
  if(await command('unlinkClips',{clipIds:[...selection]})){selectOnly(selected);render();status('Clips desvinculados');}
};
$('select-all').onclick=()=>{
  selectedText=null;visualTitleId=null;selection.clear();
  for(const c of project.clips)if(!project.tracks.find(t=>t.id===c.trackId)?.locked)selection.add(c.id);
  selected=[...selection].at(-1)||null;render();
};
async function captureSelection() {
  if(!selected||!selection.size)return null;
  try{return await api('/api/clipboard',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({clipIds:[...selection],anchorId:selected,expectedRevision:project.revision})});}
  catch(e){fail(e);return null;}
}
async function pasteSelection(clipboard,startMs,trackId) {
  if(!clipboard)return false;
  const newIds=clipboard.clipIds.map(()=>uid());
  if(!await command('pasteClips',{clipboardId:clipboard.id,startMs,newIds,...(trackId?{trackId}:{})}))return false;
  selectedText=null;visualTitleId=null;selection.clear();for(const id of newIds)selection.add(id);
  selected=newIds[clipboard.clipIds.indexOf(clipboard.anchorId)];render();return true;
}
$('clips-copy').onclick=async()=>{
  const copied=await captureSelection();if(!copied)return;
  timelineClipboard=copied;render();status(copied.clipIds.length+' clips copiados');
};
$('clips-cut').onclick=async()=>{
  const copied=await captureSelection();if(!copied)return;
  if(await command('deleteGroup',{clipIds:copied.clipIds})){
    timelineClipboard=copied;render();status(copied.clipIds.length+' clips cortados');
  }
};
$('clips-paste').onclick=async()=>{
  if(await pasteSelection(timelineClipboard,Math.round(position)))status('Clips pegados en el cursor');
};
$('clips-paste-options').onclick=()=>{
  if(!timelineClipboard)return;
  const list=$('clips-paste-track');list.replaceChildren();
  for(const t of project.tracks.filter(t=>t.kind===timelineClipboard.anchorKind&&!t.locked)){
    const option=el('option','',t.name);option.value=t.id;list.append(option);
  }
  if([...list.options].some(o=>o.value===timelineClipboard.anchorTrackId))list.value=timelineClipboard.anchorTrackId;
  $('clips-paste-time').value=seconds(Math.round(position));$('clips-paste-status').textContent='';$('clips-paste-dialog').showModal();
};
$('clips-paste-close').onclick=()=>$('clips-paste-dialog').close();
$('clips-paste-form').onsubmit=async e=>{
  e.preventDefault();const time=Math.round(+$('clips-paste-time').value*1000),track=$('clips-paste-track').value;
  if(!track||!Number.isSafeInteger(time)||time<0)return;
  if(await pasteSelection(timelineClipboard,time,track)){$('clips-paste-dialog').close();status('Clips pegados en el destino');}
  else $('clips-paste-status').textContent=$('status').textContent;
};
$('ripple-delete').onclick = () => selected && command('rippleDelete',{clipId:selected});
$('marker-add').onclick=()=>{$('marker-reset').click();$('marker-details').open=true;$('marker-time').value=seconds(Math.round(position));$('marker-label').focus();};
$('marker-form').onsubmit=async e=>{
  e.preventDefault();
  if(await command(editingMarker?'updateMarker':'marker',{...(editingMarker?{id:editingMarker}:{}),label:$('marker-label').value,timeMs:Math.round(+$('marker-time').value*1000)}))$('marker-reset').click();
};
$('marker-reset').onclick=()=>{editingMarker=null;$('marker-submit').textContent='Añadir marcador';$('marker-reset').hidden=true;};
function markWorkRange(side) {
  const end=timelineExtent(project),at=Math.round(position),range=project.workRange||{startMs:0,endMs:end};
  const next=side==='in'?{...range,startMs:at}:{...range,endMs:at};
  if(!validWorkRange(next,end))return status('La entrada debe ser anterior a la salida y estar dentro del montaje.');
  command('setWorkRange',{range:next});
}
$('range-open').onclick=()=>{
  const range=project.workRange||{startMs:0,endMs:timelineExtent(project)};
  $('range-start').value=seconds(range.startMs);$('range-end').value=seconds(range.endMs);
  $('range-status').textContent='';$('range-clear').disabled=!project.workRange;$('range-dialog').showModal();
  $('range-edit-open').disabled=!project.workRange;
};
$('range-in').onclick=()=>$('range-start').value=seconds(Math.round(position));
$('range-out').onclick=()=>$('range-end').value=seconds(Math.round(position));
$('range-close').onclick=()=>$('range-dialog').close();
$('range-clear').onclick=async()=>{if(await command('setWorkRange',{range:null}))$('range-dialog').close();};
$('range-edit-open').onclick=()=>{
  const r=project.workRange;if(!r)return;
  $('range-dialog').close();$('range-edit-description').textContent='Rango guardado · '+seconds(r.startMs)+' s a '+seconds(r.endMs)+' s';
  $('range-edit-status').textContent='';$('range-edit-mode').value='lift';$('range-edit-mode').onchange();$('range-edit-dialog').showModal();
};
$('range-edit-mode').onchange=()=>{
  $('range-edit-help').textContent=$('range-edit-mode').value==='extract'?
    'Retira el tramo de todas las pistas y desplaza lo posterior. Los marcadores del tramo se eliminan.':
    'Retira el tramo de clips, textos y ajustes. El resto del montaje y los marcadores conservan sus tiempos.';
};
$('range-edit-close').onclick=()=>$('range-edit-dialog').close();
$('range-edit-apply').onclick=async()=>{
  if(await command('removeTimelineRange',{mode:$('range-edit-mode').value,range:project.workRange}))$('range-edit-dialog').close();
  else $('range-edit-status').textContent=$('status').textContent;
};
$('range-form').onsubmit=async e=>{
  e.preventDefault();const range={startMs:Math.round(+$('range-start').value*1000),endMs:Math.round(+$('range-end').value*1000)};
  if(!validWorkRange(range,timelineExtent(project))){$('range-status').textContent='El rango debe estar dentro del montaje y tener una duración positiva.';return;}
  if(await command('setWorkRange',{range}))$('range-dialog').close();else $('range-status').textContent=$('status').textContent;
};
let timelinePaintFrame=0,filmstripLayoutTimer;
const refreshTimelineView=()=>{
  if(!timelinePaintFrame)timelinePaintFrame=requestAnimationFrame(()=>{timelinePaintFrame=0;if(project)renderRulerTicks();});
  clearTimeout(filmstripLayoutTimer);
  filmstripLayoutTimer=setTimeout(()=>{if(project)filmstrips.refresh();},100);
};
window.addEventListener('scroll',refreshTimelineView,{passive:true,capture:true});
window.addEventListener('resize',()=>{setTimelineZoom(+$('timeline-zoom').value);refreshTimelineView();});
$('timeline-zoom').oninput=e=>setTimelineZoom(+e.target.value);
$('timeline-zoom-in').onclick=()=>setTimelineZoom(+$('timeline-zoom').value+10);
$('timeline-zoom-out').onclick=()=>setTimelineZoom(+$('timeline-zoom').value-10);
$('timeline-fit').onclick=()=>setTimelineZoom(0);
$('timeline-time').oninput=()=>$('timeline-time').setCustomValidity('');
$('timeline-go').onsubmit=e=>{
  e.preventDefault();const input=$('timeline-time'),ms=parseTimelineTime(input.value);
  if(ms==null||ms>total()){input.setCustomValidity('Introduce un tiempo válido dentro del montaje.');input.reportValidity();return;}
  input.setCustomValidity('');seek(ms);input.blur();
};
$('duplicate').onclick = async () => {
  if(selectedText){const {kind,id}=selectedText,newId=uid();if(await command('duplicateText',{kind,id,newId}))selectText(kind,newId);return;}
  if(!selected)return;
  if(selection.size>1){
    const copied=await captureSelection();if(!copied)return;
    const clips=project.clips.filter(c=>copied.clipIds.includes(c.id)),anchor=project.clips.find(c=>c.id===selected);
    const span=Math.max(...clips.map(c=>c.startMs+duration(c)))-Math.min(...clips.map(c=>c.startMs));
    if(await pasteSelection(copied,anchor.startMs+span))status('Selección duplicada');return;
  }
  const newId=uid();
  if(await command('duplicate',{clipId:selected,newId})){selectOnly(newId);render();}
};
$('audio-detach').onclick=async()=>{
  if(!selected)return;
  const audioClipId=uid();
  if(await command('detachAudio',{clipId:selected,audioClipId,link:true})){selectOnly(audioClipId);render();status('Audio separado y vinculado al video');}
};
function updateCanvasBackgroundControls() {
  const mode=$('canvas-bg-mode').value;
  $('canvas-bg-color-field').hidden=mode!=='color';$('canvas-bg-blur-field').hidden=mode!=='blur';
}
$('canvas-bg-mode').onchange=updateCanvasBackgroundControls;
$('echo-preset').onchange=()=>{
  const p=echoPresets[$('echo-preset').value];if(!p)return;
  for(const [id,key] of Object.entries({delay:'delayMs',repeats:'repeats',decay:'decay',wet:'wet'}))$('echo-'+id).value=p[key];
};
for(const id of ['delay','repeats','decay','wet'])$('echo-'+id).oninput=()=>{$('echo-preset').value='custom';};
$('effects-form').onsubmit = async e => {
  e.preventDefault();if(!selected)return;
  await command('setClipSettings',{clipId:selected,settings:{
    speedPct:+$('speed-pct').value,volumePct:+$('volume-pct').value,gainDb:+$('gain-db').value,pitchSemitones:+$('pitch-semitones').value,noiseReduction:+$('noise-reduction').value,muted:$('clip-muted').checked,blendMode:$('blend-mode').value,opacityPct:+$('opacity-pct').value,
    audioEcho:{delayMs:+$('echo-delay').value,repeats:+$('echo-repeats').value,decay:+$('echo-decay').value,wet:+$('echo-wet').value},
    look:$('clip-look').value,fadeInMs:Math.round(+$('fade-in').value*1000),fadeOutMs:Math.round(+$('fade-out').value*1000),
    audioTailMs:Math.round(+$('audio-tail').value*1000),keyColor:$('key-color').value,
    keySimilarity:+$('key-similarity').value,keyBlend:+$('key-blend').value,keyCustomColor:$('key-custom-color').value,keySpill:+$('key-spill').value,fit:$('clip-fit').value,
    canvasBackground:{mode:$('canvas-bg-mode').value,color:$('canvas-bg-color').value,blur:+$('canvas-bg-blur').value},
    maskType:$('mask-type').value,maskX:+$('mask-x').value,maskY:+$('mask-y').value,
    maskWidth:+$('mask-width').value,maskHeight:+$('mask-height').value,maskFeather:+$('mask-feather').value,maskInverted:$('mask-inverted').checked,
    ...($('mask-type').value==='none'?{extraMasks:[]}:{}),
    maskPoints:project.clips.find(c=>c.id===selected)?.maskPoints||clipDefaults({}).maskPoints,
    speedCurve:$('curve-enabled').checked?curveDraft:null,
    brightness:+$('color-brightness').value,contrast:+$('color-contrast').value,saturation:+$('color-saturation').value,
    flipX:$('flip-x').checked,flipY:$('flip-y').checked,rotation:+$('rotation').value,cropX:+$('crop-x').value,cropY:+$('crop-y').value
  }});
};
$('curve-enabled').onchange=renderCurveEditor;
$('curve-add').onclick=()=>{
  const sorted=[...curveDraft].sort((a,b)=>a.at-b.at);
  let i=1;for(let j=2;j<sorted.length;j++)if(sorted[j].at-sorted[j-1].at>sorted[i].at-sorted[i-1].at)i=j;
  const a=sorted[i-1],b=sorted[i],at=Math.round((a.at+b.at)/2);
  if(at===a.at||at===b.at)return;
  sorted.splice(i,0,{at,rate:Math.round((a.rate+b.rate)/2)});curveDraft=sorted;renderCurveEditor();
};
$('curve-pulse').onclick=()=>{curveDraft=[{at:0,rate:100},{at:350,rate:50},{at:650,rate:50},{at:1000,rate:100}];renderCurveEditor();};
$('transition-form').onsubmit = e => {
  e.preventDefault();if(selected)command('crossfade',{clipId:selected,durationMs:Math.round(+$('transition-ms').value*1000),transitionType:$('transition-type').value,transitionEasing:$('transition-easing').value});
};
$('transition-easing-apply').onclick=()=>selected&&command('setClipSettings',{clipId:selected,settings:{transitionEasing:$('transition-easing').value}});
$('audio-transition-form').onsubmit = e => {
  e.preventDefault();if(selected)command('audioCrossfade',{clipId:selected,durationMs:Math.round(+$('audio-transition-ms').value*1000),curve:$('audio-transition-curve').value});
};
async function startProcessing(route,options,label,onComplete=null) {
  if(!selected||stabilizationJob)return;
  try {
    const result=await api(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clipId:selected,...options})});
    stabilizationJob=result.id;render();$('processing-status').textContent=label+'…';
    clearInterval(stabilizationPoll);
    stabilizationPoll=setInterval(async()=>{
      try {
        const j=await api('/api/jobs/'+stabilizationJob);
        $('processing-status').textContent=label+' · '+Math.round(j.progress*100)+'%';
        if(j.status!=='running') {
          clearInterval(stabilizationPoll);stabilizationJob=null;await refresh();
          $('processing-status').textContent=j.status==='complete'?(j.quality?
            'Aplicado · '+(j.quality.reacquired||0)+' recuperados · '+(j.quality.occluded||0)+' con oclusión'+
            (j.quality.lowConfidence?' · Añade referencias donde falle el seguimiento.':''):'Procesamiento aplicado'):j.error||'Procesamiento cancelado';
          if(j.status==='complete'&&onComplete)onComplete(j);
        }
      } catch(e){clearInterval(stabilizationPoll);stabilizationJob=null;render();$('processing-status').textContent=e.message;}
    },700);
    return true;
  } catch(e){$('processing-status').textContent=e.message;return false;}
}
setupSubjectEditor({getClip:()=>project?.clips.find(c=>c.id===selected),getMedia:c=>media(c.stabilizedId)||media(c.mediaId),prepare:()=>stop(),
  run:(anchors,mode,censor)=>startProcessing('/api/track-subject',{anchors,mode,...(censor?{censor}:{})},'Seguimiento de sujeto',
    mode==='censor'?j=>{censorEditor.openPlan(j.result);$('processing-status').textContent='Censura preparada para revisión';}:null)});
$('subject-link').onclick=()=>selected&&command('attachSubject',{sourceClipId:selected,overlayClipId:$('subject-overlay').value,
  offsetX:+$('subject-offset-x').value,offsetY:+$('subject-offset-y').value});
$('subject-refresh').onclick=()=>{
  const link=project.clips.find(c=>c.id===selected)?.subjectLink;
  if(link)command('attachSubject',{sourceClipId:link.sourceClipId,overlayClipId:selected,offsetX:link.offsetX,offsetY:link.offsetY});
};
$('subject-detach').onclick=()=>selected&&command('detachSubject',{clipId:selected});
$('stabilize-start').onclick=()=>startProcessing('/api/stabilize',{strength:$('stabilize-strength').value},'Estabilización');
$('smooth-start').onclick=()=>startProcessing('/api/smooth-motion',{fps:+$('smooth-fps').value},'Interpolación');
$('smooth-clear').onclick=()=>selected&&command('clearSmoothMotion',{clipId:selected});
$('background-start').onclick=()=>startProcessing('/api/remove-background',{},'Eliminación de fondo');
$('background-clear').onclick=()=>selected&&command('clearBackground',{clipId:selected});
$('reverse-start').onclick=()=>startProcessing('/api/reverse',{},'Inversión');
$('normalize-start').onclick=()=>startProcessing('/api/normalize',{target:+$('normalize-target').value},'Sonoridad');
$('reframe-start').onclick=()=>startProcessing('/api/reframe',{},'Reencuadre');
$('reframe-clear').onclick=()=>selected&&command('clearReframe',{clipId:selected});
$('duck-start').onclick=()=>startProcessing('/api/duck',{voiceId:$('duck-voice').value,depth:+$('duck-depth').value},'Atenuación');
$('duck-clear').onclick=()=>selected&&command('clearDucking',{clipId:selected});
$('reverse-clear').onclick=()=>selected&&command('clearReverse',{clipId:selected});
$('stabilize-clear').onclick=()=>selected&&command('clearStabilization',{clipId:selected});
$('stabilize-cancel').onclick=()=>stabilizationJob&&api('/api/cancel/'+stabilizationJob,{method:'POST'}).catch(fail);
$('processing-cancel').onclick=$('stabilize-cancel').onclick;
$('freeze-form').onsubmit=async e=>{
  e.preventDefault();if(!selected)return;
  status('Creando fotograma…');
  await command('freeze',{clipId:selected,atMs:Math.round(position),durationMs:Math.round(+$('freeze-duration').value*1000)});
};
$('trim-form').onsubmit = async e => {
  e.preventDefault(); const c=project.clips.find(c => c.id===selected); if (!c) return;
  const inMs=Math.round(+$('in-ms').value*1000),outMs=Math.round(+$('out-ms').value*1000),startMs=Math.round(+$('start-ms').value*1000);
  await command('trim',{clipId:c.id,inMs,outMs,startMs});
};
$('caption-form').onsubmit = async e => {
  e.preventDefault();
  const wordHighlight=captionWordsEditor.read();
  if(wordHighlight===undefined){status('Revisa el resaltado por palabras.');return;}
  if (await command(editingCaption ? 'updateCaption' : 'caption',{...(editingCaption ? {id:editingCaption} : {}),text:$('caption-text').value,style:$('caption-style').value,typography:captionType.read(),motion:captionMotionEditor.read().motion,reveal:captionRevealEditor.read(),wordHighlight,startMs:Math.round(+$('caption-start').value*1000),endMs:Math.round(+$('caption-end').value*1000)})) $('caption-reset').click();
};
$('caption-reset').onclick = () => {
  editingCaption=null; $('caption-text').value=''; $('caption-style').value='classic'; $('caption-submit').textContent='Añadir subtítulo'; $('caption-reset').hidden=true;
  captionType.set();
  captionMotionEditor.set();
  captionRevealEditor.set();
  captionWordsEditor.set();
};
$('title-form').onsubmit = async e => {
  e.preventDefault();
  const value={text:$('title-text').value,startMs:Math.round(+$('title-start').value*1000),
    endMs:Math.round(+$('title-end').value*1000),size:+$('title-size').value,x:+$('title-x').value,
    y:+$('title-y').value,color:$('title-color').value==='custom'?$('title-custom-color').value:$('title-color').value,box:$('title-box').checked,typography:titleType.read(),
    ...titleMotionEditor.read(),reveal:titleRevealEditor.read()};
  if(await command(editingTitle?'updateTitle':'title',{...value,...(editingTitle?{id:editingTitle}:{})}))$('title-reset').click();
};
$('title-reset').onclick = () => {
  editingTitle=null;$('title-text').value='';$('title-submit').textContent='Añadir título';$('title-reset').hidden=true;
  visualTitleId=null;visualEditor?.update();
  titleMotionEditor.set();
  titleRevealEditor.set();
  $('title-color').value='white';$('title-color').onchange();titleType.set();
};
$('srt-import').onclick = () => $('srt-file').click();
$('srt-file').onchange = async e => {
  try {const f=e.target.files[0]; if(f) await command(/\.vtt$/i.test(f.name)?'importVtt':'importSrt',{text:await f.text()});} catch(err) {fail(err);}
  e.target.value='';
};
function srtTime(ms) {
  const pad=(n,k=2)=>String(n).padStart(k,'0');
  return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+','+pad(ms%1000,3);
}
$('srt-export').onclick = () => {
  const text=(project.captions||[]).slice().sort((a,b)=>a.startMs-b.startMs)
    .map((c,i)=>(i+1)+'\n'+srtTime(c.startMs)+' --> '+srtTime(c.endMs)+'\n'+c.text+'\n').join('\n');
  const url=URL.createObjectURL(new Blob([text],{type:'application/x-subrip'}));
  const a=el('a');a.href=url;a.download='BloodCut.srt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('vtt-export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([formatWebVtt(project.captions||[],project.webvttBlocks)],{type:'text/vtt'}));
  const a=el('a');a.href=url;a.download='BloodCut.vtt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('add-video-track').onclick = () => command('addTrack',{kind:'video',name:'Video '+(project.tracks.filter(t=>t.kind==='video').length+1)});
$('add-audio-track').onclick = () => command('addTrack',{kind:'audio',name:'Audio '+(project.tracks.filter(t=>t.kind==='audio').length+1)});
$('transform-form').onsubmit = async e => {
  e.preventDefault(); const c=project.clips.find(c=>c.id===selected); if(!c) return;
  const timeMs=Math.round(+$('key-time').value*1000);
  if(timeMs>duration(c)) return status('El fotograma está fuera del clip.');
  const keyframes=(c.keyframes||[]).filter(k=>k.timeMs!==timeMs&&k.timeMs!==editingKeyTime);
  const old=(c.keyframes||[]).find(k=>k.timeMs===editingKeyTime),easing=$('key-easing').value;
  keyframes.push({timeMs,scale:+$('key-scale').value,x:+$('key-x').value,y:+$('key-y').value,rotation:+$('key-rotation').value,easing,
    ...(easing==='bezier'?{bezier:old?.bezier||[.25,.75]}:{}),
    ...(old?.easing===easing&&old.easeFrom!=null?{easeFrom:old.easeFrom,easeTo:old.easeTo}:{}),
    ...((old?.easing||'linear')===easing&&old?.channelEasings?{channelEasings:old.channelEasings}:{})});
  if(await command('setTransform',{clipId:c.id,keyframes:keyframes.sort((a,b)=>a.timeMs-b.timeMs)}))editingKeyTime=null;
};
$('key-playhead').onclick = () => {
  const c=project.clips.find(x=>x.id===selected);if(!c)return;
  const timeMs=Math.max(0,Math.min(duration(c),Math.round(position-c.startMs)));
  editingKeyTime=null;fillKeyframe(sampleTransform(c.keyframes,timeMs,c.rotation||0));
};
$('volume-key-playhead').onclick=()=>{
  const c=project.clips.find(x=>x.id===selected);if(!c)return;
  const t=Math.max(0,Math.min(duration(c),Math.round(position-c.startMs)));
  $('volume-key-time').value=seconds(t);$('volume-key-pct').value=Math.round(volumeAt(c,t));
};
$('volume-key-form').onsubmit=async e=>{
  e.preventDefault();const c=project.clips.find(x=>x.id===selected);if(!c)return;
  const timeMs=Math.round(+$('volume-key-time').value*1000),volumePct=+$('volume-key-pct').value;
  if(timeMs>duration(c))return status('El fotograma está fuera del clip.');
  const existing=c.volumeKeyframes?.find(k=>k.timeMs===timeMs);
  const keyframes=[...(c.volumeKeyframes||[]).filter(k=>k.timeMs!==timeMs),{...existing,timeMs,volumePct}];
  await command('setVolumeKeyframes',{clipId:c.id,keyframes});
};
$('opacity-key-playhead').onclick=()=>{
  const c=project.clips.find(x=>x.id===selected);if(!c)return;
  editingOpacityTime=null;
  const t=Math.max(0,Math.min(duration(c),Math.round(position-c.startMs)));
  $('opacity-key-time').value=seconds(t);$('opacity-key-pct').value=Math.round(opacityAt(c,t));
};
$('opacity-key-form').onsubmit=async e=>{
  e.preventDefault();const c=project.clips.find(x=>x.id===selected);if(!c)return;
  const timeMs=Math.round(+$('opacity-key-time').value*1000),opacityPct=+$('opacity-key-pct').value,easing=$('opacity-key-easing').value;
  if(timeMs>duration(c))return status('El fotograma está fuera del clip.');
  const old=(c.opacityKeyframes||[]).find(k=>k.timeMs===editingOpacityTime);
  const opacityKeyframes=[...(c.opacityKeyframes||[]).filter(k=>k.timeMs!==timeMs&&k.timeMs!==editingOpacityTime),{timeMs,opacityPct,easing,
    ...(easing==='bezier'?{bezier:old?.bezier||[.25,.75]}:{}),...(old?.easing===easing&&old.easeFrom!=null?{easeFrom:old.easeFrom,easeTo:old.easeTo}:{})}].sort((a,b)=>a.timeMs-b.timeMs);
  if(await command('setClipSettings',{clipId:c.id,settings:{opacityKeyframes}}))editingOpacityTime=null;
};
$('opacity-key-clear').onclick=()=>selected&&command('setClipSettings',{clipId:selected,settings:{opacityKeyframes:[]}});
let exportEncoders=null,alphaEncoders=null,exportPresetEditor=null;
const hardwareEncoderChecks=new Map();
const exportQueueEditor=setupExportQueue({api,fail});
$('export').onclick = () => {
  const option=$('export-range').querySelector('[value="work"]');option.disabled=!project.workRange;
  $('export-range').value=project.workRange?'work':'full';
  if(project.workRange)option.textContent='Rango de trabajo · '+clock(project.workRange.startMs)+' – '+clock(project.workRange.endMs);
  $('export-frame-time').max=seconds(Math.max(0,total()-1));
  $('export-frame-time').value=seconds(Math.max(0,Math.min(total()-1,Math.round(position))));
  if($('export-format').value!=='gif')$('export-fps').value=String(project.frameRate??30);
  updateExportControls();
  $('export-dialog').showModal();
  api('/api/encoders').then(encoders=>{exportEncoders=encoders;updateExportControls();}).catch(()=>{
    $('export-encoder-status').textContent='No se pudieron consultar los codificadores de FFmpeg.';
  });
  api('/api/alpha-encoders').then(encoders=>{alphaEncoders=encoders;updateExportControls();}).catch(()=>{});
};
$('export-close').onclick = () => $('export-dialog').close();
function updateExportControls() {
  const format=$('export-format').value,audioOnly=['wav','mp3'].includes(format),gif=format==='gif',png=format==='png';
  const alphaAllowed=['mov','webm','png'].includes(format);
  if(!alphaAllowed)$('export-alpha').checked=false;
  if(format==='webm')$('export-alpha').checked=true;
  const alpha=$('export-alpha').checked;
  $('export-alpha-row').hidden=!alphaAllowed;$('export-alpha').disabled=!alphaAllowed||format==='webm';
  $('export-alpha-info').hidden=!alpha;
  $('export-alpha-info').textContent=alpha&&alphaEncoders&&format!=='png'&&!alphaEncoders[format]?
    'FFmpeg no dispone del codificador de transparencia para este formato.':
    'La salida transparente utiliza ProRes 4444 en MOV, VP9 en WebM o RGBA en PNG.';
  const encoded=['mp4','mov'].includes(format)&&!alpha;
  $('export-resolution').disabled=audioOnly;$('export-fps').disabled=audioOnly;
  $('export-range').disabled=png;$('export-quality').disabled=png;
  $('export-quality').disabled=png||(encoded&&Number($('export-video-rate').value)>0);
  $('export-codec-row').hidden=!encoded;$('export-codec').disabled=!encoded;
  $('export-encoder-mode-row').hidden=!encoded;$('export-encoder-mode').disabled=!encoded;
  $('export-video-rate-row').hidden=!encoded;$('export-video-rate').disabled=!encoded;
  $('export-audio-rate-row').hidden=gif||png||format==='wav';$('export-audio-rate').disabled=gif||png||format==='wav';
  $('export-encoder-status').hidden=!encoded;
  const codec=$('export-codec');
  const mode=$('export-encoder-mode').value;
  for(const o of codec.options)o.disabled=(format==='mov'&&o.value==='av1')||(mode==='software'&&exportEncoders&&!exportEncoders[o.value]);
  if(codec.selectedOptions[0]?.disabled)codec.value=[...codec.options].find(o=>!o.disabled)?.value||'h264';
  const encoderStatus=$('export-encoder-status');
  encoderStatus.textContent=exportEncoders?
    (Object.values(exportEncoders).some(Boolean)?'Codificadores disponibles según FFmpeg.':'No hay codificadores de video compatibles.'):'';
  if(encoded&&mode!=='software') {
    const key=codec.value;
    if(!hardwareEncoderChecks.has(key)) {
      const check=api('/api/hardware-encoders?codec='+key).then(r=>r.encoders).catch(()=>{hardwareEncoderChecks.delete(key);return null;});
      hardwareEncoderChecks.set(key,check);
    }
    encoderStatus.textContent='Comprobando hardware…';
    hardwareEncoderChecks.get(key).then(list=>{
      if($('export-codec').value!==key||$('export-encoder-mode').value!==mode)return;
      encoderStatus.textContent=list===null?'No se pudo comprobar el hardware.':list.length?'Hardware disponible · '+list.join(', '):
        mode==='auto'?'Sin hardware operativo. Se usará software.':'Sin hardware operativo para este códec.';
    });
  }
  $('export-loop-row').hidden=!gif;$('export-frame-row').hidden=!png;$('export-frame-time').disabled=!png;
  for(const option of $('export-fps').options){const allowed=gif?gifRates.includes(+option.value):![10,15].includes(+option.value);option.disabled=!allowed;option.hidden=!allowed;}
  if($('export-fps').selectedOptions[0]?.disabled)$('export-fps').value=gif?'15':'30';
  updateExportEstimate();
  exportPresetEditor?.refresh();
}
function updateExportEstimate() {
  const out=$('export-size-estimate'),format=$('export-format').value;
  out.hidden=!project||!['mp4','mov'].includes(format)||$('export-alpha').checked;if(out.hidden)return;
  const resolution=$('export-resolution').value,d=exportDimensions(project,resolution==='canvas'?'canvas':+resolution);
  const range=$('export-range').value==='work'?project.workRange:null,ms=range?range.endMs-range.startMs:total();
  const audioIds=new Set(project.media.filter(m=>m.hasAudio).map(m=>m.id));
  const hasAudio=project.clips.some(c=>!c.muted&&audioIds.has(c.mediaId));
  const audio=+$('export-audio-rate').value,estimate=estimatedMegabytes(ms,+$('export-video-rate').value,hasAudio?(audio||null):0);
  out.textContent=d.width+' × '+d.height+' px · '+(estimate==null?'Tamaño variable': 'Aprox. '+estimate.toFixed(1)+' MB'+(hasAudio&&!audio?' con audio estimado a 192 kb/s':''));
}
exportPresetEditor=setupExportPresets({getEncoders:()=>exportEncoders,update:updateExportControls});
for(const k of ['export-resolution','export-range','export-audio-rate'])$(k).addEventListener('change',updateExportEstimate);
$('export-video-rate').oninput=()=>{
  const input=$('export-video-rate'),n=Number(input.value);
  input.setCustomValidity(n>0&&n<100?'Usa 0 o al menos 100 kb/s.':'');
  updateExportControls();
};
$('export-format').onchange=()=>{
  if($('export-format').value==='gif')$('export-fps').value='15';
  else if([10,15].includes(+$('export-fps').value))$('export-fps').value=String(project.frameRate??30);
  updateExportControls();
};
 $('export-alpha').onchange=updateExportControls;
for(const id of ['export-codec','export-encoder-mode'])$(id).onchange=updateExportControls;
function exportOptions() {
  return {
      resolution:$('export-resolution').value==='canvas'?'canvas':+$('export-resolution').value,fps:+$('export-fps').value,quality:$('export-quality').value,format:$('export-format').value,
      ...($('export-alpha').checked?{alpha:true}:{}),
      ...(['mp4','mov'].includes($('export-format').value)&&!$('export-alpha').checked?{codec:$('export-codec').value,encoderMode:$('export-encoder-mode').value,videoKbps:+$('export-video-rate').value}:{}),
      ...(['mp4','mov','webm','mp3'].includes($('export-format').value)?{audioKbps:+$('export-audio-rate').value}:{}),
      ...($('export-format').value==='png'?{frameMs:Math.round(+$('export-frame-time').value*1000)}:
        $('export-range').value==='work'?{range:'work'}:{}),
      ...($('export-format').value==='gif'?{gifLoop:$('export-loop').checked}:{})
  };
}
$('export-enqueue').onclick=async()=>{
  const form=$('export-form');if(!form.reportValidity())return;
  try {
    await exportQueueEditor.add($('export-queue-name').value,exportOptions());
    $('export-dialog').close();exportQueueEditor.open();status('Salida añadida a la cola');
  }catch(e){fail(e);}
};
$('export-form').onsubmit = async e => {
  e.preventDefault();$('export-dialog').close();
  try {
    job=await api('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(exportOptions())}); $('cancel').hidden=false; render(); status('Exportando…');
    clearInterval(poll);
    poll=setInterval(async () => {
      try {
        const j=await api('/api/jobs/'+job.id);
        status('Exportación: '+Math.round((j.progress||0)*100)+'%');
        if (j.status !== 'running') {
          clearInterval(poll);job=null;$('cancel').hidden=true;render();
          if (j.status==='complete' && j.download) {status('Exportación completada'); const a=el('a');a.href=j.download;a.download='BloodCut.'+(j.format||'mp4');a.click();}
          else status(j.error || 'Exportación cancelada o fallida');
        }
      } catch(e) {clearInterval(poll);job=null;$('cancel').hidden=true;render();fail(e);}
    },700);
  } catch(e) {job=null;render();fail(e);}
};
$('cancel').hidden=true;
$('cancel').onclick = () => job && api('/api/cancel/'+job.id,{method:'POST'}).catch(fail);
trackMixer=setupTrackMixer({getProject:()=>project,preview:()=>syncMedia(),
  commit:tracks=>command('setTrackAudio',{tracks}),isPlaying:()=>playing,togglePlay:()=>$('play').click(),stop});
setupSpeechEditor({api,getProject:()=>project,getPosition:()=>position,
  getText:()=>selectedText&&project?.[selectedText.kind==='title'?'titles':'captions']?.find(t=>t.id===selectedText.id)?.text,
  prepare:stop,refresh,command,addMedia,report:status});
setupTrackOrderEditor({getProject:()=>project,commit:(trackIds,expectedRevision)=>command('setTrackOrder',{trackIds,expectedRevision})});
mediaLibrary=setupMediaLibrary({getProject:()=>project,refresh:()=>{if(project)renderMedia();},commit:command,status});
const recoveryEditor=setupProjectRecovery({getProject:()=>project,api,command,afterRestore:()=>{
  stop();censorEditor?.close();timelineClipboard=null;mediaLibrary?.reset();selectOnly(null);position=0;render();status('Versión restaurada');
}});
const welcome=setupWelcome();
setupShortcuts({run:action=>{
  if(!project)return;
  if(action==='range-mark-in'||action==='range-mark-out'){markWorkRange(action==='range-mark-in'?'in':'out');return;}
  if(action==='deselect'){selectOnly(null);render();return;}
  if(action==='previous-frame'||action==='next-frame'){
    seek(stepFrame(position,action==='next-frame'?1:-1,project.frameRate??30));return;
  }
  if(action==='start'||action==='end'){seek(action==='start'?0:total());return;}
  $(action==='redo-alt'?'redo':action)?.click();
}});
try {
  token=(await api('/api/session')).token; await refresh();proxyController.start();status('BloodCut listo');recoveryEditor.notify();welcome.showFirst();
  setInterval(async () => {
    if (playing || document.activeElement?.matches('input,textarea,select')) return;
    try {const next=await api('/api/state');if (next.revision!==project.revision) {project=next;render();status('Proyecto actualizado desde otra conexión');}} catch {}
  },2500);
} catch(e) {fail(e);}
