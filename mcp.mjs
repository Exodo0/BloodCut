import readline from 'node:readline';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {hslBands} from './public/hsl.js';
import {transitionTypes,transitionEasings} from './public/transitions.js';
import {clipMotionTypes} from './public/clip-motion.js';
import {canvases} from './public/canvas-formats.js';
import {attributeGroups} from './public/clip-attributes.js';
import {compoundAttributes} from './public/compound-clips.js';
import {surfaceLimits} from './public/clip-surface.js';
import {loopTypes} from './public/loop-motion.js';
import {videoRates,gifRates,videoCodecs,encoderModes,audioBitrates} from './public/export-settings.js';
import {formatTimecode,parseTimecode,frameAtMs} from './public/project-timebase.js';
import {rampPresets,presetRamp,setRampEasing} from './public/speed-ramp.js';
import {envelopePreset} from './public/volume-envelope.js';
import {duration} from './public/editing.js';
import {transitionCuts,planTransitionBatch} from './public/transition-batch.js';
import {formatWebVtt} from './public/webvtt.js';
import {videoEffects} from './public/video-effects.js';
const root=path.dirname(fileURLToPath(import.meta.url));
const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
const base='http://127.0.0.1:'+(process.env.BLOODCUT_PORT||4317);
let token;
async function connect() {
  if(token)return token;
  const session=()=>fetch(base+'/api/session',{signal:AbortSignal.timeout(1500)}).then(r=>{if(!r.ok)throw Error('Sesión no disponible');return r.json();});
  let s;try{s=await session();}catch{
    const p=spawn(process.execPath,[path.join(root,'server.mjs')],{detached:true,windowsHide:true,stdio:'ignore'});p.unref();
    for(let i=0;i<30&&!s;i++){await new Promise(r=>setTimeout(r,200));try{s=await session();}catch{}}
  }
  if(!s?.token)throw Error('No se pudo iniciar BloodCut');return token=s.token;
}
async function api(route,method='GET',payload) {
  const t=await connect(); const headers={'x-bloodcut-token':t};
  if(payload!==undefined)headers['content-type']='application/json';
  const options={method,headers,body:payload===undefined?undefined:JSON.stringify(payload)};
  let r=await fetch(base+route,options);
  if(r.status===403){token=null;headers['x-bloodcut-token']=await connect();r=await fetch(base+route,options);}
  const result=await r.json();if(!r.ok)throw Error(result.error||'Error de BloodCut');return result;
}
const schema=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const str={type:'string'},num={type:'integer',minimum:0};
const trackingAnchors={type:'array',minItems:1,maxItems:16,items:schema({sourceMs:num,
  x:{type:'integer',minimum:0,maximum:1000},y:{type:'integer',minimum:0,maximum:1000},
  width:{type:'integer',minimum:30,maximum:1000},height:{type:'integer',minimum:30,maximum:1000}},
  ['sourceMs','x','y','width','height'])};
const trackedCensorOptions=schema({mode:{type:'string',enum:['solid','blur']},shape:{type:'string',enum:['rectangle','ellipse']},
  strength:{type:'integer',minimum:1,maximum:100},padding:{type:'integer',minimum:0,maximum:100}},['mode','shape','strength','padding']);
const montageFields={audioClipId:str,mediaIds:{type:'array',minItems:1,maxItems:100,items:str},
  every:{type:'integer',enum:[1,2,4,8]},minShotMs:{type:'integer',minimum:250,maximum:10000}};
const montageConfig=schema({...montageFields,beatTimes:{type:'array',minItems:1,maxItems:1000,items:num}},
  ['audioClipId','mediaIds','every','minShotMs','beatTimes']);
const loopMotionSchema={anyOf:[{type:'null'},schema({type:{type:'string',enum:loopTypes},
  periodMs:{type:'integer',minimum:400,maximum:5000},strength:{type:'integer',minimum:1,maximum:100},phaseMs:num},
  ['type','periodMs','strength','phaseMs'])]};
const compoundFields=Object.fromEntries(Object.entries(compoundAttributes).map(([key,s])=>[key,
  s.type==='boolean'?{type:'boolean'}:s.values?{type:'string',enum:s.values}:
    {type:s.step?'number':'integer',minimum:s.min,maximum:s.max}]));
const timeRange=schema({startMs:num,endMs:num},['startMs','endMs']);
const style={type:'string',enum:['classic','bold','highlight']};
const interpolationFields={easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut','bezier']},
  bezier:{anyOf:[{type:'array',minItems:2,maxItems:2,items:{type:'number',minimum:0,maximum:1}},
    {type:'array',minItems:4,maxItems:4,items:{type:'number',minimum:-2,maximum:2}}]},
  easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}};
const channelCurve=schema(interpolationFields);
const frame={type:'object',properties:{timeMs:num,scale:{type:'number',minimum:0.1,maximum:4},x:{type:'number',minimum:-2,maximum:2},y:{type:'number',minimum:-2,maximum:2},rotation:{type:'number',minimum:-3600,maximum:3600},...interpolationFields,
  channelEasings:schema({scale:channelCurve,x:channelCurve,y:channelCurve,rotation:channelCurve})},required:['timeMs','scale','x','y'],additionalProperties:false};
const opacityFrame=schema({timeMs:num,opacityPct:{type:'number',minimum:0,maximum:100},...interpolationFields},['timeMs','opacityPct']);
const rev={expectedRevision:num};
const titleTemplateSettings=schema({headline:str,subtitle:str,accent:str,durationMs:{type:'integer',minimum:1000,maximum:30000}},
  ['headline','subtitle','accent','durationMs']);
const exportOptionsSchema=schema({
  resolution:{anyOf:[{type:'integer',enum:[480,720,1080,2160]},{type:'string',enum:['canvas']}]},
  fps:{type:'number',enum:[...new Set([...gifRates,...videoRates])]},quality:{type:'string',enum:['small','balanced','high']},
  codec:{type:'string',enum:videoCodecs},encoderMode:{type:'string',enum:encoderModes},videoKbps:{type:'integer',minimum:0,maximum:200000},
  audioKbps:{type:'integer',enum:[0,...audioBitrates]},format:{type:'string',enum:['mp4','mov','webm','wav','mp3','gif','png']},alpha:{type:'boolean'},
  frameMs:num,gifLoop:{type:'boolean'},range:{anyOf:[timeRange,{type:'string',enum:['work']}]}
});
const hslBand=schema({hue:{type:'integer',minimum:-180,maximum:180},saturation:{type:'integer',minimum:-100,maximum:100},
  luminance:{type:'integer',minimum:-100,maximum:100}});
const hslFields=Object.fromEntries(hslBands.map(b=>[b.id,hslBand]));
const coordinate={type:'integer',minimum:0,maximum:1000};
const bezierPoint=schema(Object.fromEntries(['x','y','inX','inY','outX','outY'].map(k=>[k,coordinate])),['x','y','inX','inY','outX','outY']);
const bezierPoints={type:'array',minItems:3,maxItems:16,items:bezierPoint};
const maskKey=schema({timeMs:num,points:bezierPoints,feather:{type:'integer',minimum:0,maximum:100},
  easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','points','feather']);
const effectAmount={type:'integer',minimum:0,maximum:100};
const effectFields={blur:effectAmount,sharpen:effectAmount,vignette:effectAmount,grain:effectAmount};
const effectKey=schema({timeMs:num,...effectFields,easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},
  easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','blur','sharpen']);
const gradeKey=schema({timeMs:num,brightness:{type:'integer',minimum:-100,maximum:100},contrast:{type:'integer',minimum:0,maximum:200},
  saturation:{type:'integer',minimum:0,maximum:200},easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},
  easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','brightness','contrast','saturation']);
const audioMix=schema({eq:{type:'array',minItems:5,maxItems:5,items:{type:'integer',minimum:-18,maximum:18}},
  pan:{type:'integer',minimum:-100,maximum:100},compressor:schema({thresholdDb:{type:'integer',minimum:-36,maximum:0},
    ratio:{type:'integer',minimum:1,maximum:12},attackMs:{type:'integer',minimum:1,maximum:100},releaseMs:{type:'integer',minimum:20,maximum:1000}},
    ['thresholdDb','ratio','attackMs','releaseMs'])},['eq','pan','compressor']);
const colorCurvePoints={type:'array',minItems:2,maxItems:8,items:{type:'object',properties:{x:{type:'integer',minimum:0,maximum:255},y:{type:'integer',minimum:0,maximum:255}},required:['x','y'],additionalProperties:false}};
const colorCurveSet=schema({master:colorCurvePoints,r:colorCurvePoints,g:colorCurvePoints,b:colorCurvePoints},['master','r','g','b']);
const curveKey={type:'array',maxItems:16,items:schema({timeMs:num,curves:colorCurveSet,
  easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},
  easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','curves'])};
const percent={type:'number',minimum:0,maximum:100};
const censorKey=schema({timeMs:num,x:percent,y:percent,width:{type:'number',minimum:1,maximum:100},
  height:{type:'number',minimum:1,maximum:100},feather:percent,
  easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},
  easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','x','y','width','height','feather']);
const censor={anyOf:[{type:'null'},schema({mode:{type:'string',enum:['solid','blur']},
  shape:{type:'string',enum:['rectangle','ellipse']},strength:{type:'integer',minimum:1,maximum:100},
  keys:{type:'array',minItems:1,maxItems:40,items:censorKey}},['mode','shape','strength','keys'])]};
const videoEffect={anyOf:[{type:'null'},schema({type:{type:'string',enum:Object.keys(videoEffects)},
  intensity:{type:'integer',minimum:0,maximum:100},frequency:{type:'number',minimum:.25,maximum:12},phaseMs:num,
  keys:{type:'array',maxItems:32,items:schema({timeMs:num,value:{type:'integer',minimum:0,maximum:100},
    easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},
    easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','value'])}},['type','intensity','frequency','keys'])]};
const adjustmentFields={name:str,trackId:str,enabled:{type:'boolean'},startMs:num,endMs:num,
  look:{type:'string',enum:['normal','mono','vivid','bright','soft']},brightness:{type:'integer',minimum:-100,maximum:100},
  contrast:{type:'integer',minimum:0,maximum:200},saturation:{type:'integer',minimum:0,maximum:200},blur:{type:'integer',minimum:0,maximum:100},
  censor,videoEffect,colorCurves:{anyOf:[{type:'null'},schema({master:colorCurvePoints,r:colorCurvePoints,g:colorCurvePoints,b:colorCurvePoints},['master','r','g','b'])]}};
const typographyFields={font:{type:'string',enum:['sans','serif','mono']},weight:{type:'string',enum:['regular','bold']},
  align:{type:'string',enum:['left','center','right']},outline:{type:'integer',minimum:0,maximum:12},outlineColor:str,
  shadow:{type:'integer',minimum:0,maximum:20},shadowColor:str,boxOpacity:{type:'integer',minimum:0,maximum:100},spacing:{type:'integer',minimum:0,maximum:24}};
const typography=schema(typographyFields,Object.keys(typographyFields));
const titleFields={text:str,startMs:num,endMs:num,size:{type:'integer',minimum:24,maximum:160},x:{type:'number',minimum:0,maximum:1},y:{type:'number',minimum:0,maximum:1},color:str,box:{type:'boolean'}};
const titlePhase=schema({type:{type:'string',enum:['none','fade','up','down','left','right','pop','zoom','bounce']},
  durationMs:{type:'integer',minimum:100,maximum:5000},easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']}},['type','durationMs','easing']);
const titleMotionFields={animation:{type:'string',enum:['none','fade','rise','slide']},animationMs:{type:'integer',minimum:100,maximum:5000},
  motion:{anyOf:[{type:'null'},schema({enter:titlePhase,exit:titlePhase},['enter','exit'])]}};
const textReveal={anyOf:[{type:'null'},schema({unit:{type:'string',enum:['character','word']},
  enterMs:{type:'integer',minimum:100,maximum:10000},exitMs:{type:'integer',minimum:0,maximum:10000},
  easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']}},['unit','enterMs','exitMs','easing'])]};
const tools=[
  ['transition_batch_preview','Consultar cortes y desplazamientos de una transición en lote',schema({
    trackId:str,durationMs:{type:'integer',minimum:100,maximum:10000},transitionType:{type:'string',enum:transitionTypes},transitionEasing:{type:'string',enum:transitionEasings},
    clipIds:{type:'array',maxItems:200,items:str}
  },['trackId','durationMs'])],
  ['transition_batch_apply','Aplicar transiciones a los cortes indicados en una operación',schema({
    trackId:str,durationMs:{type:'integer',minimum:100,maximum:10000},transitionType:{type:'string',enum:transitionTypes},transitionEasing:{type:'string',enum:transitionEasings},
    clipIds:{type:'array',maxItems:200,items:str},...rev
  },['trackId','durationMs','clipIds'])],
  ['title_template_list','Consultar diseños de títulos animados',schema()],
  ['title_template_apply','Añadir un diseño como títulos editables',schema({templateId:str,startMs:num,settings:titleTemplateSettings,...rev},['templateId','startMs'])],
  ['title_template_save','Guardar un diseño personalizado en el proyecto',schema({templateId:str,name:str,settings:titleTemplateSettings,...rev},['templateId','name','settings'])],
  ['title_template_delete','Eliminar un diseño personal guardado',schema({id:str,...rev},['id'])],
  ['volume_envelope_apply','Aplicar un preajuste de volumen animado al clip',schema({
    clipId:str,preset:{type:'string',enum:['in','out','both','dip']},
    fadeMs:{type:'integer',minimum:1,maximum:600000},depth:{type:'integer',minimum:0,maximum:100},...rev
  },['clipId','preset'])],
  ['color_lut_list','Listar looks de color y su uso en el proyecto',schema()],
  ['color_lut_import','Importar un archivo RGB 3D .cube autorizado al proyecto',schema({file:str,name:str,...rev},['file'])],
  ['color_lut_apply','Aplicar o quitar un look de color de un clip',schema({
    clipId:str,lutId:{anyOf:[str,{type:'null'}]},strength:{type:'integer',minimum:0,maximum:100},...rev
  },['clipId','lutId'])],
  ['color_lut_delete','Eliminar un look importado que no esté en uso',schema({id:str,...rev},['id'])],
  ['speed_ramp_list','Consultar preajustes de curvas de velocidad',schema()],
  ['speed_ramp_apply','Aplicar una curva de velocidad al clip y sus vínculos',schema({
    clipId:str,preset:{type:'string',enum:rampPresets.map(p=>p.id)},strength:{type:'integer',minimum:0,maximum:100},
    easing:{type:'string',enum:['linear','smooth']},...rev
  },['clipId','preset'])],
  ['project_inspect','Consultar el proyecto activo',schema()],
  ['timebase_set','Cambiar la frecuencia y el código de tiempo del proyecto',schema({frameRate:{type:'number',enum:videoRates},timecodeMode:{type:'string',enum:['nonDrop','drop']},...rev},['frameRate','timecodeMode'])],
  ['timecode_convert','Convertir milisegundos o código de tiempo con la base del proyecto',schema({ms:num,timecode:str})],
  ['project_library_list','Listar proyectos locales',schema()],
  ['project_library_create','Crear un proyecto local y conservar el actual',schema({name:str,...rev},['name','expectedRevision'])],
  ['project_library_open','Abrir un proyecto local',schema({id:str,...rev},['id','expectedRevision'])],
  ['project_library_rename','Renombrar un proyecto local',schema({id:str,name:str,...rev},['id','name','expectedRevision'])],
  ['project_library_duplicate','Duplicar un proyecto local sin copiar sus medios',schema({id:str,name:str,...rev},['id','name','expectedRevision'])],
  ['project_library_delete','Eliminar un proyecto inactivo de la biblioteca. Conserva los medios.',schema({id:str,...rev},['id','expectedRevision'])],
  ['project_timeline_import','Importar el montaje de un proyecto local como pistas editables en el proyecto activo',schema({id:str,startMs:num,allowCanvasMismatch:{type:'boolean'},...rev},['id','startMs','expectedRevision'])],
  ['recovery_list','Listar puntos locales de recuperación',schema()],
  ['recovery_checkpoint','Crear un punto de recuperación protegido',schema({label:str,...rev},['label','expectedRevision'])],
  ['recovery_restore','Restaurar un punto de recuperación',schema({id:str,...rev},['id','expectedRevision'])],
  ['recovery_delete','Eliminar un punto de recuperación',schema({id:str,...rev},['id','expectedRevision'])],
  ['adjustment_add','Añadir una capa de ajuste o censura regional animada sobre las pistas inferiores',schema({settings:schema(adjustmentFields,['startMs','endMs']),id:str,...rev},['settings'])],
  ['adjustment_update','Editar una capa de ajuste',schema({id:str,settings:schema(adjustmentFields),...rev},['id','settings'])],
  ['adjustment_delete','Eliminar una capa de ajuste',schema({id:str,...rev},['id'])],
  ['proxy_list','Consultar proxies locales del proyecto',schema({profile:{type:'integer',enum:[540,720]}})],
  ['proxy_generate','Preparar proxies locales de medios de video',schema({mediaIds:{type:'array',minItems:1,maxItems:200,items:str},profile:{type:'integer',enum:[540,720]}},['mediaIds'])],
  ['proxy_cancel','Cancelar la cola de proxies',schema()],
  ['sticker_list','Consultar los gráficos originales incluidos',schema()],
  ['sticker_add','Añadir un gráfico original a la línea de tiempo',schema({stickerId:str,startMs:num,durationMs:num,scale:{type:'number',minimum:.1,maximum:4},x:{type:'number',minimum:-2,maximum:2},y:{type:'number',minimum:-2,maximum:2},loopMotion:loopMotionSchema,...rev},['stickerId','startMs'])],
  ['clip_split','Dividir un clip en una posición de la línea de tiempo en ms',schema({clipId:str,atMs:num,newId:str,...rev},['clipId','atMs'])],
  ['layout_apply','Distribuir clips de video superpuestos en pantalla. El orden de clipIds define las celdas. Reemplaza encuadre, máscaras, opacidad y fondo.',schema({
    layout:{type:'string',enum:['columns','rows','three','grid']},clipIds:{type:'array',minItems:2,maxItems:4,items:str},
    gap:{type:'integer',minimum:0,maximum:5},replace:{type:'boolean'},...rev
  },['layout','clipIds','replace','expectedRevision'])],
  ['scene_detect','Analizar cortes de escena de un clip de video. Consultar el resultado con job_status.',schema({clipId:str,threshold:{type:'number',minimum:.05,maximum:.95},minGapMs:{type:'integer',minimum:100,maximum:60000}},['clipId'])],
  ['scene_split','Dividir un clip en los tiempos de escena revisados y conservar sus vínculos',schema({clipId:str,times:{type:'array',minItems:1,maxItems:200,items:num},...rev},['clipId','times','expectedRevision'])],
  ['clip_move','Mover un clip a una pista y posición en ms',schema({clipId:str,trackId:str,startMs:num,...rev},['clipId','trackId','startMs'])],
  ['clip_group_move','Mover clips juntos conservando sus distancias',schema({clipIds:{type:'array',items:str,minItems:1,maxItems:200},anchorId:str,trackId:str,startMs:num,...rev},['clipIds','anchorId','trackId','startMs'])],
  ['clip_group_delete','Eliminar juntos varios clips',schema({clipIds:{type:'array',items:str,minItems:1,maxItems:200},...rev},['clipIds'])],
  ['compound_create','Renderizar y crear un compuesto conservando sus clips originales. Consultar el progreso con job_status.',schema({
    clipIds:{type:'array',items:str,minItems:1,maxItems:200},name:str,...rev},['clipIds','name'])],
  ['compound_unpack','Restaurar los clips originales de un compuesto sin ajustes externos',schema({clipId:str,...rev},['clipId'])],
  ['multicam_cut','Montar ángulos sincronizados con cortes absolutos en ms. El primer clip determina la pista de video de destino.',schema({
    clipIds:{type:'array',items:str,minItems:2,maxItems:4},
    cuts:{type:'array',minItems:1,maxItems:64,items:schema({timeMs:num,clipId:str},['timeMs','clipId'])},
    audioClipId:str,...rev},['clipIds','cuts'])],
  ['clips_sync_audio','Alinear videos por su audio de origen. El primer clip es la referencia. Busca desfases de hasta 10 segundos en los primeros 30 segundos.',schema({
    clipIds:{type:'array',items:str,minItems:2,maxItems:4},...rev},['clipIds'])],
  ['compound_edit','Editar tiempos, color, orientación, audio u opacidad de clips internos. Actualiza todas las instancias y compuestos superiores.',schema({
    mediaId:str,changes:{type:'array',minItems:1,maxItems:200,items:schema({id:str,settings:schema({startMs:num,inMs:num,outMs:num,
      volumePct:{type:'integer',minimum:0,maximum:200},opacityPct:{type:'integer',minimum:0,maximum:100},...compoundFields})},['id','settings'])},...rev},['mediaId','changes'])],
  ['clip_link','Vincular clips alineados de pistas distintas',schema({clipIds:{type:'array',items:str,minItems:2,maxItems:200},...rev},['clipIds'])],
  ['clip_unlink','Desvincular los grupos de los clips indicados',schema({clipIds:{type:'array',items:str,minItems:1,maxItems:200},...rev},['clipIds'])],
  ['clip_trim','Cambiar los límites de origen y, opcionalmente, la posición en ms',schema({clipId:str,inMs:num,outMs:num,startMs:num,...rev},['clipId','inMs','outMs'])],
  ['clip_slip','Desplazar el contenido de origen sin mover el clip',schema({clipId:str,offsetMs:{type:'integer'},...rev},['clipId','offsetMs'])],
  ['clip_roll','Desplazar un corte entre clips contiguos conservando la duración total',schema({
    leftClipId:str,rightClipId:str,offsetMs:{type:'integer'},...rev
  },['leftClipId','rightClipId','offsetMs'])],
  ['clip_ripple_trim','Recortar un borde y desplazar los clips posteriores',schema({
    clipId:str,side:{type:'string',enum:['head','tail']},offsetMs:{type:'integer'},scope:{type:'string',enum:['track','all']},...rev
  },['clipId','side','offsetMs','scope'])],
  ['clip_slide','Deslizar un clip entre sus vecinos conservando su contenido y la duración total',schema({
    leftClipId:str,clipId:str,rightClipId:str,offsetMs:{type:'integer'},...rev
  },['leftClipId','clipId','rightClipId','offsetMs'])],
  ['media_insert','Insertar o sobrescribir un tramo de origen, con audio vinculado opcional',schema({mediaId:str,trackId:str,audioTrackId:str,startMs:num,inMs:num,outMs:num,mode:{type:'string',enum:['insert','overwrite']},clipId:str,...rev},['mediaId','trackId','startMs','inMs','outMs','mode'])],
  ['source_range_set','Guardar o borrar el rango reutilizable de un medio del proyecto',schema({mediaId:str,range:{anyOf:[{type:'null'},schema({inMs:num,outMs:num},['inMs','outMs'])]},...rev},['mediaId','range'])],
  ['clip_delete','Eliminar un clip del proyecto',schema({clipId:str,...rev},['clipId'])],
  ['clip_ripple_delete','Eliminar un clip y cerrar el hueco en su pista',schema({clipId:str,...rev},['clipId'])],
  ['clip_add','Añadir un medio importado a una pista',schema({mediaId:str,trackId:str,startMs:num,inMs:num,outMs:num,...rev},['mediaId','trackId','startMs','inMs','outMs'])],
  ['media_import','Importar un archivo autorizado, opcionalmente a una carpeta de medios',schema({file:str,binId:str},['file'])],
  ['media_check','Comprobar qué archivos del proyecto están disponibles',schema({...rev})],
  ['media_relink','Reenlazar un medio con un archivo autorizado y verificar su huella',schema({mediaId:str,file:str,allowUnverified:{type:'boolean'},...rev},['mediaId','file'])],
  ['media_bin_add','Crear una carpeta de medios',schema({id:str,name:str,parentId:{anyOf:[str,{type:'null'}]},...rev},['name'])],
  ['media_bin_update','Renombrar o mover una carpeta de medios',schema({id:str,settings:schema({name:str,parentId:{anyOf:[str,{type:'null'}]}}),...rev},['id','settings'])],
  ['media_bin_delete','Eliminar una carpeta vacía',schema({id:str,...rev},['id'])],
  ['media_info_set','Renombrar, mover, etiquetar o marcar medios como favoritos',schema({mediaIds:{type:'array',items:str,maxItems:500,minItems:1},
    settings:schema({name:str,binId:{anyOf:[str,{type:'null'}]},favorite:{type:'boolean'},tags:{type:'array',items:str,maxItems:12}}),...rev},['mediaIds','settings'])],
  ['media_remove','Retirar medios sin uso y sus derivados de la biblioteca, conservando los archivos locales',schema({mediaIds:{type:'array',items:str,minItems:1,maxItems:10000},...rev},['mediaIds'])],
  ['caption_add','Añadir un subtítulo manual',schema({startMs:num,endMs:num,text:str,style,typography,motion:titleMotionFields.motion,reveal:textReveal,...rev},['startMs','endMs','text'])],
  ['caption_update','Editar un subtítulo',schema({id:str,startMs:num,endMs:num,text:str,style,typography,motion:titleMotionFields.motion,reveal:textReveal,...rev},['id','startMs','endMs','text'])],
  ['caption_word_highlight','Configurar el resaltado por palabras de un subtítulo existente. Omitir words para distribuir los tiempos; settings null para quitarlo.',schema({
    id:str,settings:{anyOf:[{type:'null'},schema({mode:{type:'string',enum:['active','progressive']},color:str,baseColor:str,
      words:{type:'array',maxItems:120,items:schema({startMs:num,endMs:num},['startMs','endMs'])}})]},...rev},['id','settings'])],
  ['caption_delete','Eliminar un subtítulo',schema({id:str,...rev},['id'])],
  ['track_add','Añadir una pista de video o audio',schema({kind:str,name:str,...rev},['kind'])],
  ['clip_transform','Definir posición, escala y rotación',schema({clipId:str,keyframes:{type:'array',items:frame,maxItems:100},rotation:{type:'integer',minimum:0,maximum:359},...rev},['clipId'])],
  ['clip_keyframe_graph','Guardar curvas independientes de transformación y opacidad en una operación',schema({clipId:str,
    keyframes:{type:'array',items:frame,maxItems:100},opacityKeyframes:{type:'array',items:opacityFrame,maxItems:100},...rev},['clipId'])],
  ['clip_volume_keyframes','Animar el volumen de un clip',schema({clipId:str,keyframes:{type:'array',maxItems:100,items:{
    type:'object',properties:{timeMs:num,volumePct:{type:'number',minimum:0,maximum:200},...interpolationFields},required:['timeMs','volumePct'],additionalProperties:false
  }},...rev},['clipId','keyframes'])],
  ['clip_attributes_paste','Copiar categorías de atributos a varios clips, adaptando las claves a su duración',schema({
    sourceClipId:str,clipIds:{type:'array',maxItems:500,items:str},
    groups:{type:'array',maxItems:Object.keys(attributeGroups).length,items:{type:'string',enum:Object.keys(attributeGroups)}},...rev
  },['sourceClipId','clipIds','groups'])],
  ['text_timing','Mover o recortar un título o subtítulo',schema({kind:{type:'string',enum:['title','caption']},id:str,startMs:num,endMs:num,...rev},['kind','id','startMs','endMs'])],
  ['text_split','Dividir un título o subtítulo en un tiempo del proyecto',schema({kind:{type:'string',enum:['title','caption']},id:str,atMs:num,...rev},['kind','id','atMs'])],
  ['text_duplicate','Duplicar un título o subtítulo',schema({kind:{type:'string',enum:['title','caption']},id:str,startMs:num,...rev},['kind','id'])],
  ['clip_settings','Ajustar velocidad, volumen, color y fundidos',schema({clipId:str,settings:{type:'object',properties:{
    speedPct:{type:'integer',minimum:25,maximum:400},volumePct:{type:'integer',minimum:0,maximum:200},pitchSemitones:{type:'integer',minimum:-12,maximum:12},noiseReduction:{type:'integer',minimum:0,maximum:100},
    audioEcho:schema({delayMs:{type:'integer',minimum:40,maximum:800},repeats:{type:'integer',minimum:1,maximum:4},
      decay:{type:'integer',minimum:0,maximum:85},wet:{type:'integer',minimum:0,maximum:100}},['delayMs','repeats','decay','wet']),
    muted:{type:'boolean'},look:{type:'string',enum:['normal','mono','vivid','bright','soft']},fadeInMs:num,fadeOutMs:num,audioTailMs:num,
    transitionType:{type:'string',enum:transitionTypes},transitionEasing:{type:'string',enum:transitionEasings},
    audioFadeInCurve:{type:'string',enum:['linear','equalPower']},audioFadeOutCurve:{type:'string',enum:['linear','equalPower']},
    blendMode:{type:'string',enum:['normal','multiply','screen','overlay','darken','lighten','difference']},
    opacityPct:{type:'number',minimum:0,maximum:100},
    loopMotion:loopMotionSchema,
    clipMotion:{anyOf:[{type:'null'},schema({
      enter:{type:'object',properties:{type:{type:'string',enum:clipMotionTypes},durationMs:{type:'integer',minimum:100,maximum:5000},
        easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']}},required:['type','durationMs','easing'],additionalProperties:false},
      exit:{type:'object',properties:{type:{type:'string',enum:clipMotionTypes},durationMs:{type:'integer',minimum:100,maximum:5000},
        easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']}},required:['type','durationMs','easing'],additionalProperties:false},
      window:{type:'object',properties:{offsetMs:num,totalMs:num},required:['offsetMs','totalMs'],additionalProperties:false}
    },['enter','exit'])]},
    opacityKeyframes:{type:'array',maxItems:100,items:opacityFrame},
    colorCurves:{anyOf:[{type:'null'},schema({master:colorCurvePoints,r:colorCurvePoints,g:colorCurvePoints,b:colorCurvePoints},['master','r','g','b'])]},
    colorMatch:{anyOf:[{type:'null'},schema({curves:colorCurveSet,strength:{type:'integer',minimum:0,maximum:100}},['curves','strength'])]},
    curveKeys:curveKey,
    lutStrengthKeys:{type:'array',maxItems:32,items:schema({timeMs:num,strength:{type:'integer',minimum:0,maximum:100},
      easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},
      easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','strength'])},
    layerEffects:{anyOf:[{type:'null'},schema(effectFields,['blur','sharpen'])]},
    surface:schema({...Object.fromEntries(Object.entries(surfaceLimits).map(([k,[minimum,maximum]])=>[k,{type:'number',minimum,maximum}])),
      strokeColor:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},shadowColor:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'}},
      [...Object.keys(surfaceLimits),'strokeColor','shadowColor']),
    layerEffectKeys:{type:'array',maxItems:32,items:effectKey},
    colorKeys:{type:'array',maxItems:32,items:gradeKey},
    audioMix,audioMixKeys:{type:'array',maxItems:100,items:schema({timeMs:num,pan:{type:'number',minimum:-100,maximum:100},
      eq:{type:'array',minItems:5,maxItems:5,items:{type:'number',minimum:-18,maximum:18}},
      easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','pan','eq'])},
    hsl:{anyOf:[{type:'null'},schema(hslFields)]},
    hslKeys:{type:'array',maxItems:16,items:schema({timeMs:num,hsl:schema(Object.fromEntries(hslBands.map(b=>[b.id,
      schema(hslBand.properties,['hue','saturation','luminance'])])),Object.keys(hslFields)),
      easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},['timeMs','hsl'])},
    keyColor:{type:'string',enum:['none','green','blue','custom']},keyCustomColor:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},
    keySimilarity:{type:'integer',minimum:1,maximum:100},keyBlend:{type:'integer',minimum:0,maximum:100},keySpill:{type:'integer',minimum:0,maximum:100},
    fit:{type:'string',enum:['contain','cover']},
    canvasBackground:schema({mode:{type:'string',enum:['none','color','blur']},color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},
      blur:{type:'integer',minimum:0,maximum:100}},['mode','color','blur']),
    maskType:{type:'string',enum:['none','rectangle','ellipse','polygon','bezier']},
    maskBezier:bezierPoints,maskKeyframes:{type:'array',maxItems:100,items:maskKey},
    maskBoundsKeys:{type:'array',maxItems:100,items:schema({timeMs:num,x:{type:'number',minimum:0,maximum:100},y:{type:'number',minimum:0,maximum:100},
      width:{type:'number',minimum:1,maximum:100},height:{type:'number',minimum:1,maximum:100},feather:{type:'number',minimum:0,maximum:100},
      easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},
      ['timeMs','x','y','width','height','feather'])},
    maskPoints:{type:'array',minItems:3,maxItems:16,items:{type:'object',properties:{x:{type:'integer',minimum:0,maximum:1000},y:{type:'integer',minimum:0,maximum:1000}},required:['x','y'],additionalProperties:false}},
    maskX:{type:'integer',minimum:0,maximum:100},maskY:{type:'integer',minimum:0,maximum:100},
    maskWidth:{type:'integer',minimum:1,maximum:100},maskHeight:{type:'integer',minimum:1,maximum:100},
    maskFeather:{type:'integer',minimum:0,maximum:100},maskInverted:{type:'boolean'},
    extraMasks:{type:'array',maxItems:3,items:schema({type:{type:'string',enum:['rectangle','ellipse']},
      operation:{type:'string',enum:['intersect','subtract','add']},x:{type:'integer',minimum:0,maximum:100},y:{type:'integer',minimum:0,maximum:100},
      width:{type:'integer',minimum:1,maximum:100},height:{type:'integer',minimum:1,maximum:100},feather:{type:'integer',minimum:0,maximum:100},
      inverted:{type:'boolean'},keys:{type:'array',maxItems:100,items:schema({timeMs:num,
        x:{type:'number',minimum:0,maximum:100},y:{type:'number',minimum:0,maximum:100},
        width:{type:'number',minimum:1,maximum:100},height:{type:'number',minimum:1,maximum:100},feather:{type:'number',minimum:0,maximum:100},
        easing:{type:'string',enum:['linear','easeIn','easeOut','easeInOut']},easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},
        ['timeMs','x','y','width','height','feather'])}},['type','operation','x','y','width','height','feather','inverted'])},
    brightness:{type:'integer',minimum:-100,maximum:100},contrast:{type:'integer',minimum:0,maximum:200},
    saturation:{type:'integer',minimum:0,maximum:200},
    flipX:{type:'boolean'},flipY:{type:'boolean'},rotation:{type:'integer',minimum:0,maximum:359},
    cropX:{type:'integer',minimum:0,maximum:100},cropY:{type:'integer',minimum:0,maximum:100},
    sourceCrop:{anyOf:[{type:'null'},schema({
      x:{type:'integer',minimum:0,maximum:980},y:{type:'integer',minimum:0,maximum:980},
      width:{type:'integer',minimum:20,maximum:1000},height:{type:'integer',minimum:20,maximum:1000}
    },['x','y','width','height'])]},
    gainDb:{type:'number',minimum:-24,maximum:24},
    speedCurve:{anyOf:[{type:'null'},{type:'array',minItems:2,maxItems:12,items:{
      type:'object',properties:{at:{type:'number',minimum:0,maximum:1000},rate:{type:'number',minimum:25,maximum:400},
        easing:{type:'string',enum:['smooth']},easeFrom:{type:'number',minimum:0,maximum:1},easeTo:{type:'number',minimum:0,maximum:1}},
      required:['at','rate'],additionalProperties:false
    }}]}
  },additionalProperties:false},...rev},['clipId','settings'])],
  ['clip_duplicate','Duplicar un clip al final de su posición actual',schema({clipId:str,startMs:num,...rev},['clipId'])],
  ['clips_copy','Copiar una selección de clips y sus vínculos al portapapeles temporal',schema({clipIds:{type:'array',items:str,minItems:1,maxItems:100},anchorId:str,...rev},['clipIds','anchorId'])],
  ['clips_paste','Pegar la selección copiada en el tiempo indicado, con pistas de origen o desplazadas desde el ancla',schema({clipboardId:str,startMs:num,trackId:str,...rev},['clipboardId','startMs'])],
  ['clip_freeze','Insertar un fotograma congelado y desplazar la pista',schema({clipId:str,atMs:num,durationMs:num,...rev},['clipId','atMs','durationMs'])],
  ['clip_stabilize','Analizar y estabilizar un video localmente',schema({clipId:str,strength:{type:'string',enum:['low','medium','high']}},['clipId'])],
  ['color_match_analyze','Comparar fotogramas originales y devolver curvas de color para clip_settings con expectedRevision',schema({clipId:str,referenceMediaId:str,referenceMs:num,sourceMs:num},['clipId','referenceMediaId'])],
  ['video_scopes_analyze','Medir el fotograma compuesto del proyecto. includeBins devuelve los histogramas y mapas de intensidad.',schema({
    frameMs:num,kind:{type:'string',enum:['all','histogram','waveform','parade','vectorscope']},includeBins:{type:'boolean'}},['frameMs'])],
  ['clip_smooth_motion','Interpolar fotogramas de un clip con velocidad fija inferior al 100 %. Devuelve un trabajo consultable.',schema({clipId:str,fps:{type:'integer',enum:[30,60]}},['clipId','fps'])],
  ['smooth_motion_clear','Quitar la interpolación de un clip',schema({clipId:str,...rev},['clipId'])],
  ['background_remove','Quitar el fondo de una imagen o video localmente. Devuelve un trabajo consultable con job_status.',schema({clipId:str},['clipId'])],
  ['background_clear','Restaurar el medio original tras quitar el fondo',schema({clipId:str,...rev},['clipId'])],
  ['job_status','Consultar el progreso de un trabajo local',schema({id:str},['id'])],
  ['job_cancel','Cancelar un trabajo local',schema({id:str},['id'])],
  ['clip_reverse','Invertir un clip de video y su audio',schema({clipId:str},['clipId'])],
  ['audio_normalize','Medir sonoridad y ajustar la ganancia del clip',schema({clipId:str,target:{type:'integer',enum:[-14,-16,-23]}},['clipId','target'])],
  ['audio_detach','Separar el audio de un video en una pista libre',schema({clipId:str,trackId:str,audioClipId:str,link:{type:'boolean'},...rev},['clipId'])],
  ['speech_voices','Listar voces de Windows instaladas para síntesis local',schema()],
  ['speech_generate','Generar voz local e importar el WAV a la biblioteca. Usar clip_add para insertarlo.',schema({
    text:{type:'string',minLength:1,maxLength:2000},voice:{type:'string',minLength:1,maxLength:200},
    rate:{type:'integer',minimum:-10,maximum:10},volume:{type:'integer',minimum:0,maximum:100}
  },['text','voice','rate','volume'])],
  ['audio_duck','Atenuar música según la voz de otro clip',schema({clipId:str,voiceId:str,depth:{type:'integer',enum:[12,18,24]}},['clipId','voiceId','depth'])],
  ['clip_reframe','Reencuadrar siguiendo movimiento en el video',schema({clipId:str},['clipId'])],
  ['subject_track','Seguir un sujeto definido por referencias de origen',schema({clipId:str,mode:{type:'string',enum:['reframe','track']},anchors:{type:'array',minItems:1,maxItems:16,items:{type:'object',properties:{sourceMs:num,x:{type:'integer',minimum:0,maximum:1000},y:{type:'integer',minimum:0,maximum:1000},width:{type:'integer',minimum:30,maximum:1000},height:{type:'integer',minimum:30,maximum:1000}},required:['sourceMs','x','y','width','height'],additionalProperties:false}}},['clipId','anchors'])],
  ['censor_track_analyze','Preparar una censura seguida sin modificar el proyecto. Consultar job_status y revisar settings antes de usar adjustment_add con expectedRevision.',schema({clipId:str,anchors:trackingAnchors,censor:trackedCensorOptions},['clipId','anchors','censor'])],
  ['subject_attach','Vincular un clip superpuesto a una trayectoria guardada',schema({sourceClipId:str,overlayClipId:str,offsetX:{type:'number',minimum:-1,maximum:1},offsetY:{type:'number',minimum:-1,maximum:1},...rev},['sourceClipId','overlayClipId'])],
  ['subject_detach','Desvincular un gráfico conservando sus fotogramas clave',schema({clipId:str,...rev},['clipId'])],
  ['reframe_clear','Quitar el seguimiento de reencuadre',schema({clipId:str,...rev},['clipId'])],
  ['ducking_clear','Quitar la atenuación automática',schema({clipId:str,...rev},['clipId'])],
  ['reverse_clear','Restaurar la dirección original del clip',schema({clipId:str,...rev},['clipId'])],
  ['stabilization_clear','Quitar la estabilización de un clip',schema({clipId:str,...rev},['clipId'])],
  ['transition_dissolve','Aplicar una transición desde el clip anterior y desplazar los clips siguientes',schema({clipId:str,durationMs:num,transitionType:{type:'string',enum:transitionTypes},transitionEasing:{type:'string',enum:transitionEasings},...rev},['clipId','durationMs'])],
  ['audio_crossfade','Cruzar dos clips de audio consecutivos y desplazar los siguientes',schema({clipId:str,durationMs:num,curve:{type:'string',enum:['linear','equalPower']},...rev},['clipId','durationMs'])],
  ['canvas_set','Cambiar el formato del lienzo. Para custom indica dimensiones pares.',schema({
    canvas:{type:'string',enum:[...Object.keys(canvases),'custom']},
    canvasSize:schema({width:{type:'integer',minimum:160,maximum:7680,multipleOf:2},height:{type:'integer',minimum:160,maximum:7680,multipleOf:2}},['width','height']),...rev
  },['canvas'])],
  ['canvas_guides_set','Configurar guías de composición y ajuste del visor. Las guías no se exportan.',schema({guides:schema({
    visible:{type:'boolean'},layout:{type:'string',enum:['thirds','center','grid']},
    safe:{type:'string',enum:['none','action','title','both']},snap:{type:'boolean'}}),...rev},['guides'])],
  ['work_range_set','Definir o quitar el rango de trabajo de la línea de tiempo',schema({range:{anyOf:[timeRange,{type:'null'}]},...rev},['range'])],
  ['timeline_range_remove','Levantar o extraer un rango global. Extraer desplaza lo posterior y elimina marcadores del tramo.',schema({
    range:timeRange,mode:{type:'string',enum:['lift','extract']},...rev
  },['range','mode','expectedRevision'])],
  ['marker_add','Añadir un marcador a la línea de tiempo',schema({timeMs:num,label:str,...rev},['timeMs','label'])],
  ['text_style_list','Consultar estilos de texto incluidos y personalizados',schema()],
  ['text_style_save','Guardar la apariencia de un título o subtítulo como estilo',schema({kind:{type:'string',enum:['title','caption']},sourceId:str,name:str,...rev},['kind','sourceId','name','expectedRevision'])],
  ['text_style_rename','Renombrar un estilo personalizado',schema({id:str,name:str,...rev},['id','name','expectedRevision'])],
  ['text_style_delete','Eliminar un estilo personalizado',schema({id:str,...rev},['id','expectedRevision'])],
  ['text_style_apply','Aplicar un estilo a varios textos conservando sus tiempos',schema({kind:{type:'string',enum:['title','caption']},ids:{type:'array',minItems:1,maxItems:5000,items:str},styleId:str,...rev},['kind','ids','styleId','expectedRevision'])],
  ['beat_detect','Analizar el ritmo del audio de un clip y consultar el resultado con job_status',schema({clipId:str,sensitivity:{type:'number',minimum:0,maximum:1},minGapMs:{type:'integer',minimum:100,maximum:2000}},['clipId'])],
  ['beat_montage_analyze','Preparar cortes al ritmo. Consultar job_status para obtener config, plan y revision.',schema({...montageFields,
    sensitivity:{type:'number',minimum:0,maximum:1},minGapMs:{type:'integer',minimum:100,maximum:2000}},['audioClipId','mediaIds'])],
  ['beat_montage_apply','Crear una pista de video con el plan revisado de beat_montage_analyze',schema({config:montageConfig,...rev},['config','expectedRevision'])],
  ['beat_markers','Crear marcadores de ritmo revisados en la línea de tiempo',schema({times:{type:'array',minItems:1,maxItems:1000,items:num},...rev},['times','expectedRevision'])],
  ['marker_update','Editar un marcador',schema({id:str,timeMs:num,label:str,...rev},['id','timeMs','label'])],
  ['marker_delete','Eliminar un marcador',schema({id:str,...rev},['id'])],
  ['track_set','Configurar visibilidad, bloqueo, cierre y magnetismo de una pista',schema({trackId:str,muted:{type:'boolean'},hidden:{type:'boolean'},locked:{type:'boolean'},ripple:{type:'boolean'},magnetic:{type:'boolean'},...rev},['trackId','muted','hidden'])],
  ['track_audio_set','Ajustar ganancia, panorama y solo de pistas en una operación',schema({tracks:{type:'array',minItems:1,maxItems:200,items:schema({trackId:str,
    audio:schema({gainDb:{type:'integer',minimum:-60,maximum:12},pan:{type:'integer',minimum:-100,maximum:100},solo:{type:'boolean'}})},['trackId','audio'])},...rev},['tracks'])],
  ['track_order_set','Ordenar pistas conservando las posiciones de cada tipo. Las pistas de video posteriores quedan delante',schema({trackIds:{type:'array',items:str,minItems:1},...rev},['trackIds'])],
  ['caption_import_srt','Importar subtítulos SRT',schema({text:str,...rev},['text'])],
  ['caption_import_vtt','Importar subtítulos WebVTT',schema({text:str,...rev},['text'])],
  ['caption_export_vtt','Obtener el texto WebVTT de los subtítulos del proyecto',schema()],
  ['title_add','Añadir un título de texto al lienzo',schema({...titleFields,typography,...titleMotionFields,reveal:textReveal,...rev},Object.keys(titleFields))],
  ['title_update','Editar un título de texto',schema({id:str,...titleFields,typography,...titleMotionFields,reveal:textReveal,...rev},['id',...Object.keys(titleFields)])],
  ['title_delete','Eliminar un título de texto',schema({id:str,...rev},['id'])],
  ['project_undo','Deshacer el último cambio',schema(rev)],
  ['project_redo','Rehacer el último cambio deshecho',schema(rev)],
  ['export_encoders','Consultar códecs de video disponibles en FFmpeg',schema()],
  ['export_alpha_encoders','Consultar codificadores de video transparente disponibles',schema()],
  ['export_hardware_encoders','Probar codificadores de hardware para un códec mediante una codificación breve.',schema({codec:{type:'string',enum:videoCodecs}},['codec'])],
  ['export_start','Exportar video, GIF, fotograma PNG o audio',exportOptionsSchema],
  ['export_queue_list','Consultar la cola local de exportación',schema()],
  ['export_queue_add','Añadir una salida del montaje actual a la cola',schema({name:str,options:exportOptionsSchema},['name','options'])],
  ['export_queue_action','Iniciar, pausar, cancelar, reintentar o retirar una salida',schema({
    action:{type:'string',enum:['resume','pause','cancel','retry','remove']},id:str},['action'])],
  ['export_status','Consultar progreso de exportación',schema({id:str},['id'])],
  ['export_cancel','Cancelar una exportación',schema({id:str},['id'])]
];
function validate(t,args) {
  if(!args||typeof args!=='object'||Array.isArray(args))throw Error('Argumentos inválidos');
  for(const k of t[2].required)if(args[k]===undefined)throw Error('Falta '+k);
  for(const [k,v] of Object.entries(args)){const s=t[2].properties[k];if(!s||(s.type==='string'&&typeof v!=='string')||(s.type==='boolean'&&typeof v!=='boolean')||(s.type==='number'&&(!Number.isFinite(v)||v<(s.minimum??-Infinity)||v>(s.maximum??Infinity)))||(s.type==='object'&&(!v||typeof v!=='object'||Array.isArray(v)))||(s.type==='integer'&&(!Number.isSafeInteger(v)||v<(s.minimum??-Infinity)||v>(s.maximum??Infinity)))||(s.type==='array'&&(!Array.isArray(v)||v.length>s.maxItems))||(s.enum&&!s.enum.includes(v)))throw Error('Campo inválido: '+k);}
}
async function authorizedFile(file) {
  const real=await fsp.realpath(file);const roots=(process.env.BLOODCUT_IMPORT_ROOTS||root).split(path.delimiter);
  let allowed=false;for(const r of roots){try{const dir=await fsp.realpath(r);const rel=path.relative(dir,real);if(rel&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))allowed=true;}catch{}}
  if(!allowed||!(await fsp.stat(real)).isFile())throw Error('Archivo fuera de las carpetas autorizadas');
  return real;
}
async function importFile(file,binId) {
  const real=await authorizedFile(file);
  const send=async()=>fetch(base+'/api/import?name='+encodeURIComponent(path.basename(real))+(binId?'&binId='+encodeURIComponent(binId):''),{method:'POST',headers:{'x-bloodcut-token':await connect()},body:fs.createReadStream(real),duplex:'half'});
  let r=await send();if(r.status===403){token=null;r=await send();}
  const o=await r.json();if(!r.ok)throw Error(o.error||'Error de importación');return o;
}
async function relinkFile(a) {
  const real=await authorizedFile(a.file),revision=a.expectedRevision??(await api('/api/state')).revision;
  const query=new URLSearchParams({id:a.mediaId,name:path.basename(real),unverified:a.allowUnverified?'1':'0'});
  const send=async()=>fetch(base+'/api/relink?'+query,{method:'POST',headers:{'x-bloodcut-token':await connect(),'x-bloodcut-revision':String(revision)},body:fs.createReadStream(real),duplex:'half'});
  let r=await send();if(r.status===403){token=null;r=await send();}
  const o=await r.json();if(!r.ok)throw Error(o.error||'Error de reenlace');return o;
}
async function call(name,a={}) {
  const t=tools.find(x=>x[0]===name);if(!t)throw Error('Herramienta desconocida');validate(t,a);
  if(name==='transition_batch_preview'){
    const p=await api('/api/state'),cuts=transitionCuts(p,a.trackId,a.durationMs);
    const clipIds=a.clipIds??cuts.filter(c=>!c.reason).slice(0,200).map(c=>c.clipId);
    const plan=planTransitionBatch(p,{...a,clipIds});
    return {revision:p.revision,cuts,clipIds,...(plan.error?{error:plan.error}:
      {shiftMs:plan.shiftMs,shiftedIds:plan.shiftedIds,linkedShiftCount:plan.linkedShiftCount})};
  }
  if(name==='transition_batch_apply'){
    const expectedRevision=a.expectedRevision??(await api('/api/state')).revision;
    return api('/api/command','POST',{type:'applyTransitionBatch',...a,expectedRevision});
  }
  if(name==='title_template_list')return api('/api/title-templates');
  if(['title_template_apply','title_template_save','title_template_delete'].includes(name)){
    const type={title_template_apply:'applyTitleTemplate',title_template_save:'saveTitleTemplate',title_template_delete:'deleteTitleTemplate'}[name];
    const expectedRevision=a.expectedRevision??(await api('/api/state')).revision;
    return api('/api/command','POST',{type,...a,expectedRevision});
  }
  if(name==='volume_envelope_apply'){
    const project=await api('/api/state'),clip=project.clips.find(c=>c.id===a.clipId);
    if(!clip)throw Error('Clip inexistente');
    const keyframes=envelopePreset(a.preset,duration(clip),clip.volumePct??100,a.fadeMs??1000,a.depth??25);
    return api('/api/command','POST',{type:'setVolumeKeyframes',clipId:clip.id,keyframes,expectedRevision:a.expectedRevision??project.revision});
  }
  if(name==='color_lut_list')return api('/api/color-luts');
  if(name==='color_lut_import'||name==='color_lut_delete'){
    const expectedRevision=a.expectedRevision??(await api('/api/state')).revision;
    let command;
    if(name==='color_lut_import'){
      const file=await authorizedFile(a.file);
      if((await fsp.stat(file)).size>3*1024*1024)throw Error('Archivo .cube demasiado grande');
      command={type:'importColorLut',cube:await fsp.readFile(file,'utf8'),name:a.name||path.basename(file,path.extname(file)),expectedRevision};
    }else command={type:'deleteColorLut',id:a.id,expectedRevision};
    await api('/api/command','POST',command);return api('/api/color-luts');
  }
  if(name==='color_lut_apply'){
    const p=await api('/api/command','POST',{type:'setClipSettings',clipId:a.clipId,expectedRevision:a.expectedRevision,
      settings:{lutId:a.lutId,lutStrength:a.strength??100,lutStrengthKeys:[]}});
    const c=p.clips.find(c=>c.id===a.clipId);return {revision:p.revision,clipId:c.id,lutId:c.lutId,lutStrength:c.lutStrength};
  }
  if(name==='speed_ramp_list')return rampPresets;
  if(name==='speed_ramp_apply'){
    const {clipId,preset,strength=100,easing='linear',expectedRevision}=a;
    const points=presetRamp(preset,strength);
    if(!points||!['linear','smooth'].includes(easing))throw Error('Preajuste de velocidad inválido');
    return api('/api/command','POST',{type:'setClipSettings',clipId,expectedRevision,settings:{speedCurve:setRampEasing(points,0,easing,true)}});
  }
  if(name==='project_inspect')return api('/api/state');
  if(name==='timebase_set')return api('/api/command','POST',{type:'setTimebase',...a});
  if(name==='timecode_convert') {
    if((a.ms==null)===(a.timecode==null))throw Error('Indica milisegundos o código de tiempo');
    const p=await api('/api/state'),fps=p.frameRate??30,mode=p.timecodeMode??'nonDrop';
    const ms=a.ms??parseTimecode(a.timecode,fps,mode);
    return {ms,frame:frameAtMs(ms,fps),timecode:formatTimecode(ms,fps,mode),frameRate:fps,timecodeMode:mode};
  }
  if(name==='project_library_list')return api('/api/projects');
  if(name==='project_timeline_import')return api('/api/command','POST',{type:'importLibraryTimeline',...a});
  if(name.startsWith('project_library_')) {
    const type={create:'newProject',open:'openLibraryProject',rename:'renameLibraryProject',duplicate:'duplicateLibraryProject',delete:'deleteLibraryProject'}[name.slice('project_library_'.length)];
    if(type){const p=await api('/api/command','POST',{type,...a});return {activeProjectId:p.projectId,revision:p.revision,...await api('/api/projects')};}
  }
  if(name==='caption_export_vtt'){const p=await api('/api/state');return {text:formatWebVtt(p.captions,p.webvttBlocks)};}
  if(name==='caption_import_vtt')return api('/api/command','POST',{type:'importVtt',...a});
  if(name==='recovery_list')return api('/api/recovery');
  if(['recovery_checkpoint','recovery_restore','recovery_delete'].includes(name)) {
    const type={recovery_checkpoint:'recoveryCheckpoint',recovery_restore:'restoreRecovery',recovery_delete:'deleteRecovery'}[name];
    return api('/api/command','POST',{type,...a});
  }
  if(name==='proxy_list')return api('/api/proxies?profile='+(a.profile||540));
  if(name==='proxy_generate')return api('/api/proxies','POST',a);
  if(name==='proxy_cancel')return api('/api/proxies/cancel','POST',{});
  if(name==='sticker_list')return api('/api/stickers');
  if(name==='media_import')return importFile(a.file,a.binId);
  if(name==='media_check')return api('/api/command','POST',{type:'checkMedia',...a});
  if(name==='media_relink')return relinkFile(a);
  if(name==='layout_apply')return api('/api/command','POST',{type:'applySplitLayout',...a});
  if(name==='timeline_range_remove')return api('/api/command','POST',{type:'removeTimelineRange',...a});
  if(name==='text_style_list')return api('/api/text-styles');
  if(['text_style_save','text_style_rename','text_style_delete','text_style_apply'].includes(name)) {
    const type={text_style_save:'saveTextStyle',text_style_rename:'renameTextStyle',text_style_delete:'deleteTextStyle',text_style_apply:'applyTextStyle'}[name];
    return api('/api/command','POST',{type,...a});
  }
  if(name==='scene_detect')return api('/api/scenes','POST',a);
  if(name==='beat_detect')return api('/api/beats','POST',a);
  if(name==='beat_montage_analyze')return api('/api/montage/analyze','POST',a);
  if(name==='beat_montage_apply')return api('/api/command','POST',{type:'applyBeatMontage',...a});
  if(name==='beat_markers')return api('/api/command','POST',{type:'addBeatMarkers',...a});
  if(name==='export_encoders')return api('/api/encoders');
  if(name==='export_hardware_encoders')return api('/api/hardware-encoders?codec='+encodeURIComponent(a.codec));
  if(name==='export_start')return api('/api/export','POST',a);
  if(name==='export_alpha_encoders')return api('/api/alpha-encoders');
  if(name==='export_queue_list')return api('/api/export-queue');
  if(name==='export_queue_add')return api('/api/export-queue','POST',a);
  if(name==='export_queue_action')return api('/api/export-queue/action','POST',a);
  if(name==='clip_stabilize')return api('/api/stabilize','POST',a);
  if(name==='color_match_analyze')return api('/api/color-match/analyze','POST',a);
  if(name==='video_scopes_analyze')return api('/api/video-scopes/analyze','POST',a);
  if(name==='clip_smooth_motion')return api('/api/smooth-motion','POST',a);
  if(name==='background_remove')return api('/api/remove-background','POST',a);
  if(name==='background_clear')return api('/api/command','POST',{type:'clearBackground',...a});
  if(name==='job_status')return api('/api/jobs/'+encodeURIComponent(a.id));
  if(name==='job_cancel')return api('/api/cancel/'+encodeURIComponent(a.id),'POST');
  if(name==='clip_reverse')return api('/api/reverse','POST',a);
  if(name==='audio_normalize')return api('/api/normalize','POST',a);
  if(name==='audio_detach')return api('/api/command','POST',{type:'detachAudio',...a});
  if(name==='speech_voices')return api('/api/speech/voices');
  if(name==='speech_generate')return api('/api/speech/generate','POST',a);
  if(name==='audio_duck')return api('/api/duck','POST',a);
  if(name==='audio_crossfade')return api('/api/command','POST',{type:'audioCrossfade',...a});
  if(name==='clips_copy')return api('/api/clipboard','POST',a);
  if(name==='clips_paste')return api('/api/command','POST',{type:'pasteClips',...a});
  if(name==='compound_create')return api('/api/compound','POST',{...a,expectedRevision:a.expectedRevision??(await api('/api/state')).revision});
  if(name==='compound_edit')return api('/api/compound','POST',{...a,expectedRevision:a.expectedRevision??(await api('/api/state')).revision});
  if(name==='compound_unpack')return api('/api/command','POST',{type:'unpackCompound',...a});
  if(name==='clip_keyframe_graph')return api('/api/command','POST',{type:'setKeyframeGraph',...a});
  if(name==='multicam_cut')return api('/api/command','POST',{type:'multicamCut',...a});
  if(name==='clips_sync_audio')return api('/api/command','POST',{type:'syncAudio',...a});
  if(name==='track_audio_set')return api('/api/command','POST',{type:'setTrackAudio',...a});
  if(name==='track_order_set')return api('/api/command','POST',{type:'setTrackOrder',...a});
  if(name==='media_remove')return api('/api/command','POST',{type:'removeMedia',...a});
  if(['media_bin_add','media_bin_update','media_bin_delete','media_info_set'].includes(name)) {
    const type={media_bin_add:'mediaBinAdd',media_bin_update:'mediaBinUpdate',media_bin_delete:'mediaBinDelete',media_info_set:'setMediaInfo'}[name];
    return api('/api/command','POST',{type,...a});
  }
  if(name==='source_range_set')return api('/api/command','POST',{type:'setSourceRange',...a});
  if(name==='smooth_motion_clear')return api('/api/command','POST',{type:'clearSmoothMotion',...a});
  if(name==='canvas_guides_set')return api('/api/command','POST',{type:'setCanvasGuides',...a});
  if(name==='clip_reframe')return api('/api/reframe','POST',a);
  if(name==='subject_track')return api('/api/track-subject','POST',a);
  if(name==='censor_track_analyze')return api('/api/track-subject','POST',{...a,mode:'censor'});
  if(name==='export_status')return api('/api/jobs/'+encodeURIComponent(a.id));
  if(name==='export_cancel')return api('/api/cancel/'+encodeURIComponent(a.id),'POST');
  if(['clip_roll','clip_ripple_trim','clip_slide'].includes(name))
    return api('/api/command','POST',{type:name==='clip_roll'?'roll':name==='clip_slide'?'slide':'rippleTrim',...a});
  const map={scene_split:'splitScenes',work_range_set:'setWorkRange',text_timing:'textTiming',text_split:'splitText',text_duplicate:'duplicateText',clip_attributes_paste:'pasteAttributes',adjustment_add:'addAdjustment',adjustment_update:'updateAdjustment',adjustment_delete:'deleteAdjustment',clip_link:'linkClips',clip_unlink:'unlinkClips',sticker_add:'addSticker',subject_attach:'attachSubject',subject_detach:'detachSubject',clip_split:'split',clip_move:'move',clip_group_move:'moveGroup',clip_group_delete:'deleteGroup',clip_trim:'trim',clip_slip:'slip',media_insert:'insertMedia',clip_delete:'delete',clip_ripple_delete:'rippleDelete',clip_transform:'setTransform',clip_volume_keyframes:'setVolumeKeyframes',clip_settings:'setClipSettings',clip_duplicate:'duplicate',clip_freeze:'freeze',reverse_clear:'clearReverse',stabilization_clear:'clearStabilization',ducking_clear:'clearDucking',reframe_clear:'clearReframe',transition_dissolve:'crossfade',canvas_set:'setCanvas',track_set:'setTrack',marker_add:'marker',marker_update:'updateMarker',marker_delete:'deleteMarker',caption_add:'caption',caption_update:'updateCaption',caption_delete:'deleteCaption',caption_import_srt:'importSrt',title_add:'title',title_update:'updateTitle',title_delete:'deleteTitle',track_add:'addTrack',project_undo:'undo',project_redo:'redo'};
  if(name==='caption_word_highlight')return api('/api/command','POST',{type:'setCaptionWordHighlight',...a});
  if(name==='clip_add'){const {randomUUID}=await import('node:crypto');const {expectedRevision,...clip}=a;return api('/api/command','POST',{type:'addClip',clip:{id:randomUUID(),...clip},expectedRevision});}
  const {randomUUID}=await import('node:crypto');
  return api('/api/command','POST',{type:map[name],...a,...(name==='clip_split'||name==='clip_duplicate'?{newId:a.newId||randomUUID()}: {}),...(name==='media_insert'?{clipId:a.clipId||randomUUID()}: {})});
}
async function dispatch(m) {
  if(m.method==='initialize')return {protocolVersion:['2025-11-25','2025-06-18','2024-11-05'].includes(m.params?.protocolVersion)?m.params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'BloodCut',version}};
  if(m.method==='ping')return {};
  if(m.method==='tools/list')return {tools:tools.map(([name,description,inputSchema])=>({
    name,description,inputSchema,
    annotations:{readOnlyHint:['project_inspect','project_library_list','timecode_convert','caption_export_vtt','recovery_list','export_status','export_queue_list','speed_ramp_list','color_lut_list','job_status','sticker_list','proxy_list','text_style_list','title_template_list','transition_batch_preview','export_encoders','export_alpha_encoders','export_hardware_encoders','speech_voices'].includes(name),
      destructiveHint:['project_library_delete','project_library_open','project_library_create','recovery_restore','recovery_delete','color_lut_delete','title_template_delete','clip_delete','clip_group_delete','clip_ripple_delete','compound_create','compound_unpack','multicam_cut','media_insert','media_bin_delete','media_remove','caption_delete','title_delete','text_style_delete','timeline_range_remove','project_undo','export_cancel','export_queue_action','proxy_cancel','job_cancel'].includes(name),
      openWorldHint:false}
  }))};
  if(m.method==='tools/call'){try{const result=await call(m.params?.name,m.params?.arguments);return {content:[{type:'text',text:JSON.stringify(result)}]};}catch(e){return {isError:true,content:[{type:'text',text:e.message}]};}}
  throw Object.assign(Error('Método desconocido'),{rpcCode:-32601});
}
const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const line of rl){let m;try{m=JSON.parse(line);}catch{process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'JSON inválido'}})+'\n');continue;}
  if(!Object.hasOwn(m,'id'))continue;
  try{const result=await dispatch(m);process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result})+'\n');}
  catch(e){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,error:{code:e.rpcCode||-32603,message:e.message}})+'\n');}
}
