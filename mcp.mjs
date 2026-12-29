import readline from 'node:readline';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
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
const style={type:'string',enum:['classic','bold','highlight']};
const frame={type:'object',properties:{timeMs:num,scale:{type:'number',minimum:0.1,maximum:4},x:{type:'number',minimum:-2,maximum:2},y:{type:'number',minimum:-2,maximum:2}},required:['timeMs','scale','x','y'],additionalProperties:false};
const rev={expectedRevision:num};
const titleFields={text:str,startMs:num,endMs:num,size:{type:'integer',minimum:24,maximum:160},x:{type:'number',minimum:0,maximum:1},y:{type:'number',minimum:0,maximum:1},color:{type:'string',enum:['white','yellow','coral','black']},box:{type:'boolean'}};
const tools=[
  ['project_inspect','Consultar el proyecto activo',schema()],
  ['clip_split','Dividir un clip en una posición de la línea de tiempo en ms',schema({clipId:str,atMs:num,newId:str,...rev},['clipId','atMs'])],
  ['clip_move','Mover un clip a una pista y posición en ms',schema({clipId:str,trackId:str,startMs:num,...rev},['clipId','trackId','startMs'])],
  ['clip_trim','Cambiar los límites de origen y, opcionalmente, la posición en ms',schema({clipId:str,inMs:num,outMs:num,startMs:num,...rev},['clipId','inMs','outMs'])],
  ['clip_delete','Eliminar un clip del proyecto',schema({clipId:str,...rev},['clipId'])],
  ['clip_ripple_delete','Eliminar un clip y cerrar el hueco en su pista',schema({clipId:str,...rev},['clipId'])],
  ['clip_add','Añadir un medio importado a una pista',schema({mediaId:str,trackId:str,startMs:num,inMs:num,outMs:num,...rev},['mediaId','trackId','startMs','inMs','outMs'])],
  ['media_import','Importar un archivo dentro de una carpeta autorizada',schema({file:str},['file'])],
  ['caption_add','Añadir un subtítulo manual',schema({startMs:num,endMs:num,text:str,style,...rev},['startMs','endMs','text'])],
  ['caption_update','Editar un subtítulo',schema({id:str,startMs:num,endMs:num,text:str,style,...rev},['id','startMs','endMs','text'])],
  ['caption_delete','Eliminar un subtítulo',schema({id:str,...rev},['id'])],
  ['track_add','Añadir una pista de video o audio',schema({kind:str,name:str,...rev},['kind'])],
  ['clip_transform','Definir fotogramas clave de posición y escala',schema({clipId:str,keyframes:{type:'array',items:frame,maxItems:100},...rev},['clipId','keyframes'])],
  ['clip_settings','Ajustar velocidad, volumen, color y fundidos',schema({clipId:str,settings:{type:'object',properties:{
    speedPct:{type:'integer',minimum:25,maximum:400},volumePct:{type:'integer',minimum:0,maximum:200},
    muted:{type:'boolean'},look:{type:'string',enum:['normal','mono','vivid','bright','soft']},fadeInMs:num,fadeOutMs:num,audioTailMs:num,
    keyColor:{type:'string',enum:['none','green','blue']},keySimilarity:{type:'integer',minimum:1,maximum:100},keyBlend:{type:'integer',minimum:0,maximum:100},
    fit:{type:'string',enum:['contain','cover']}
  },additionalProperties:false},...rev},['clipId','settings'])],
  ['clip_duplicate','Duplicar un clip al final de su posición actual',schema({clipId:str,startMs:num,...rev},['clipId'])],
  ['transition_dissolve','Disolver desde el clip anterior y desplazar los clips siguientes de la pista',schema({clipId:str,durationMs:num,...rev},['clipId','durationMs'])],
  ['canvas_set','Cambiar el formato del lienzo',schema({canvas:{type:'string',enum:['vertical','landscape','square']},...rev},['canvas'])],
  ['track_set','Silenciar u ocultar una pista',schema({trackId:str,muted:{type:'boolean'},hidden:{type:'boolean'},...rev},['trackId','muted','hidden'])],
  ['caption_import_srt','Importar subtítulos SRT',schema({text:str,...rev},['text'])],
  ['title_add','Añadir un título de texto al lienzo',schema({...titleFields,...rev},Object.keys(titleFields))],
  ['title_update','Editar un título de texto',schema({id:str,...titleFields,...rev},['id',...Object.keys(titleFields)])],
  ['title_delete','Eliminar un título de texto',schema({id:str,...rev},['id'])],
  ['project_undo','Deshacer el último cambio',schema(rev)],
  ['project_redo','Rehacer el último cambio deshecho',schema(rev)],
  ['export_start','Exportar una copia MP4 con el formato del proyecto',schema({
    resolution:{type:'integer',enum:[720,1080,2160]},fps:{type:'integer',enum:[24,30,60]},quality:{type:'string',enum:['small','balanced','high']}
  })],
  ['export_status','Consultar progreso de exportación',schema({id:str},['id'])],
  ['export_cancel','Cancelar una exportación',schema({id:str},['id'])]
];
function validate(t,args) {
  if(!args||typeof args!=='object'||Array.isArray(args))throw Error('Argumentos inválidos');
  for(const k of t[2].required)if(args[k]===undefined)throw Error('Falta '+k);
  for(const [k,v] of Object.entries(args)){const s=t[2].properties[k];if(!s||(s.type==='string'&&typeof v!=='string')||(s.type==='boolean'&&typeof v!=='boolean')||(s.type==='number'&&(!Number.isFinite(v)||v<(s.minimum??-Infinity)||v>(s.maximum??Infinity)))||(s.type==='object'&&(!v||typeof v!=='object'||Array.isArray(v)))||(s.type==='integer'&&(!Number.isSafeInteger(v)||v<(s.minimum??0)||v>(s.maximum??Infinity)))||(s.type==='array'&&(!Array.isArray(v)||v.length>s.maxItems))||(s.enum&&!s.enum.includes(v)))throw Error('Campo inválido: '+k);}
}
async function importFile(file) {
  const real=await fsp.realpath(file);const roots=(process.env.BLOODCUT_IMPORT_ROOTS||root).split(path.delimiter);
  let allowed=false;for(const r of roots){try{const dir=await fsp.realpath(r);const rel=path.relative(dir,real);if(rel&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))allowed=true;}catch{}}
  if(!allowed||!(await fsp.stat(real)).isFile())throw Error('Archivo fuera de las carpetas autorizadas');
  const send=async()=>fetch(base+'/api/import?name='+encodeURIComponent(path.basename(real)),{method:'POST',headers:{'x-bloodcut-token':await connect()},body:fs.createReadStream(real),duplex:'half'});
  let r=await send();if(r.status===403){token=null;r=await send();}
  const o=await r.json();if(!r.ok)throw Error(o.error||'Error de importación');return o;
}
async function call(name,a={}) {
  const t=tools.find(x=>x[0]===name);if(!t)throw Error('Herramienta desconocida');validate(t,a);
  if(name==='project_inspect')return api('/api/state');
  if(name==='media_import')return importFile(a.file);
  if(name==='export_start')return api('/api/export','POST',a);
  if(name==='export_status')return api('/api/jobs/'+encodeURIComponent(a.id));
  if(name==='export_cancel')return api('/api/cancel/'+encodeURIComponent(a.id),'POST');
  const map={clip_split:'split',clip_move:'move',clip_trim:'trim',clip_delete:'delete',clip_ripple_delete:'rippleDelete',clip_transform:'setTransform',clip_settings:'setClipSettings',clip_duplicate:'duplicate',transition_dissolve:'crossfade',canvas_set:'setCanvas',track_set:'setTrack',caption_add:'caption',caption_update:'updateCaption',caption_delete:'deleteCaption',caption_import_srt:'importSrt',title_add:'title',title_update:'updateTitle',title_delete:'deleteTitle',track_add:'addTrack',project_undo:'undo',project_redo:'redo'};
  if(name==='clip_add'){const {randomUUID}=await import('node:crypto');const {expectedRevision,...clip}=a;return api('/api/command','POST',{type:'addClip',clip:{id:randomUUID(),...clip},expectedRevision});}
  const {randomUUID}=await import('node:crypto');
  return api('/api/command','POST',{type:map[name],...a,...(name==='clip_split'||name==='clip_duplicate'?{newId:a.newId||randomUUID()}: {})});
}
async function dispatch(m) {
  if(m.method==='initialize')return {protocolVersion:['2025-11-25','2025-06-18','2024-11-05'].includes(m.params?.protocolVersion)?m.params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'BloodCut',version}};
  if(m.method==='ping')return {};
  if(m.method==='tools/list')return {tools:tools.map(([name,description,inputSchema])=>({
    name,description,inputSchema,
    annotations:{readOnlyHint:['project_inspect','export_status'].includes(name),
      destructiveHint:['clip_delete','clip_ripple_delete','caption_delete','title_delete','project_undo','export_cancel'].includes(name),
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
