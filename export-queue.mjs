import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const formats=['mp4','mov','webm','gif','png','wav','mp3'];
const terminal=new Set(['complete','failed','cancelled','interrupted']);

// The persisted snapshot belongs to the queued export, even after the editor changes.
export async function createExportQueue({directory,start,status,cancel,validate,restore}) {
  await fs.mkdir(directory,{recursive:true});
  const file=path.join(directory,'queue.json');
  let state={paused:true,items:[]},lock=Promise.resolve(),working=false,closed=false,warning;
  try {
    const saved=JSON.parse(await fs.readFile(file,'utf8'));
    if(!saved||!Array.isArray(saved.items)||typeof saved.paused!=='boolean'||saved.items.length>12||
      saved.items.some(i=>!i||!uuid.test(i.id)||typeof i.name!=='string'||!formats.includes(i.format)||
        !Array.isArray(i.project?.clips)||!i.options||
        !['queued','running',...terminal].includes(i.status)||(i.exportId&&!uuid.test(i.exportId))))throw Error('Cola local inválida');
    state=saved;
    for(const i of state.items) {
      if(i.status==='running'){i.status='interrupted';i.error='La aplicación se cerró durante la exportación.';i.progress=0;}
      if(i.status==='complete'&&i.exportId&&!await restore(i.exportId,i.format)) {
        i.status='failed';i.error='El archivo exportado ya no está disponible.';i.progress=0;
      }
    }
    if(state.items.some(i=>i.status==='interrupted'))state.paused=true;
  } catch(e) {
    if(e instanceof SyntaxError||e.message==='Cola local inválida') {
      const backup=file+'.corrupt-'+randomUUID();await fs.rename(file,backup);
      state={paused:true,items:[]};warning='La cola anterior estaba dañada. Se conservó una copia local.';
    } else if(e.code!=='ENOENT')throw e;
  }
  async function save() {
    await fs.writeFile(file+'.tmp',JSON.stringify(state));
    await fs.rename(file+'.tmp',file);
  }
  await save();
  function serial(fn) {
    const p=lock.then(fn);lock=p.catch(()=>{});return p;
  }
  const view=i=>({id:i.id,name:i.name,format:i.format,status:i.status,progress:i.progress||0,
    error:i.error,revision:i.project.revision,exportId:i.exportId,
    download:i.status==='complete'&&i.exportId?'/api/export/'+i.exportId:null});
  const list=()=>({paused:state.paused,items:state.items.map(view),...(warning?{warning}:{})});
  function kick(){if(!working&&!closed&&!state.paused&&state.items.some(i=>i.status==='queued'))void run().catch(()=>{});}
  async function run() {
    if(working)return;working=true;
    try {
      while(!closed) {
        const item=await serial(async()=>{
          if(state.paused)return null;
          const i=state.items.find(i=>i.status==='queued');if(!i)return null;
          i.status='running';await save();return i;
        });
        if(!item)break;
        try {
          const result=await start(item.options,structuredClone(item.project));
          await serial(async()=>{
            item.exportId=result.id;
            if(item.status==='cancelled')await cancel(result.id);
            await save();
          });
          while(!closed) {
            const j=await status(result.id);
            if(!j||j.status!=='running') {
              await serial(async()=>{
                if(item.status==='running') {
                  item.status=j?.status==='complete'?'complete':j?.status==='cancelled'?'cancelled':'failed';
                  item.progress=item.status==='complete'?1:0;
                  item.error=item.status==='failed'?(j?.error||'Exportación interrumpida.'):undefined;
                  await save();
                }
              });break;
            }
            await serial(async()=>{if(item.status==='running')item.progress=j.progress||0;});
            if(item.status!=='running')break;
            await new Promise(r=>setTimeout(r,200));
          }
        } catch(e) {
          await serial(async()=>{if(item.status==='running'){item.status='failed';item.error=e.message;await save();}});
        }
      }
    } finally {working=false;if(!closed&& !state.paused&&state.items.some(i=>i.status==='queued'))setImmediate(kick);}
  }
  async function add({name,options,project}) {
    return serial(async()=>{
      if(state.items.length>=12)throw Error('La cola admite hasta 12 exportaciones. Retira las terminadas.');
      if(typeof name!=='string'||!name.trim()||name.length>80)throw Error('Nombre de salida inválido');
      await validate(options,project);
      const item={id:randomUUID(),name:name.trim(),format:options.format||'mp4',options:structuredClone(options),
        project:structuredClone(project),status:'queued',progress:0};
      if(Buffer.byteLength(JSON.stringify(item))>16*1024*1024||
        Buffer.byteLength(JSON.stringify(state))+Buffer.byteLength(JSON.stringify(item))>128*1024*1024)throw Error('La cola supera el límite de tamaño');
      state.items.push(item);
      try{await save();}catch(e){state.items.pop();throw e;}
      return list();
    });
  }
  async function action(kind,id) {
    const result=await serial(async()=>{
      if(kind==='pause'||kind==='resume')state.paused=kind==='pause';
      else {
        const i=state.items.find(i=>i.id===id);if(!i)throw Error('Salida inexistente');
        if(kind==='cancel'&&['queued','running'].includes(i.status)) {
          i.status='cancelled';if(i.exportId)await cancel(i.exportId);
        } else if(kind==='retry'&&terminal.has(i.status)&&i.status!=='complete') {
          i.status='queued';i.progress=0;delete i.error;delete i.exportId;
        } else if(kind==='remove'&&terminal.has(i.status))state.items=state.items.filter(x=>x!==i);
        else throw Error('Acción no disponible para esta salida');
      }
      await save();return list();
    });
    kick();return result;
  }
  return {list,add,action,start:kick,close(){closed=true;}};
}
