import fs from 'node:fs';
import * as fsp from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {ZipFile} from 'yazl';
import yauzl from 'yauzl';

const extensions=new Set(['.mp4','.mov','.mkv','.webm','.avi','.mp3','.wav','.m4a','.aac','.ogg','.png','.jpg','.jpeg','.webp']);
const maxBytes=32*1024**3,maxEntries=10001,maxManifest=16*1024**2;
function inside(root,file) {
  const rel=path.relative(root,file);
  return !!rel&&rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel);
}
export async function streamProjectBundle(project,mediaDir,destination) {
  if(project.media.length>=maxEntries)throw Error('Demasiados medios para el paquete');
  const root=await fsp.realpath(mediaDir),files=[],media=[];
  let total=0;
  for(const [i,m] of project.media.entries()) {
    const ext=path.extname(m.path).toLowerCase(),entry='media/'+String(i).padStart(6,'0')+ext;
    if(!extensions.has(ext))throw Error('Formato de medio inválido');
    if(m.offline) {media.push({...m,path:entry,offline:true});continue;}
    let file;
    try{file=await fsp.realpath(m.path);}catch(e){
      if(e.code!=='ENOENT')throw e;
      const parent=await fsp.realpath(path.dirname(m.path));
      if(parent!==root&&!inside(root,parent))throw Error('Medio fuera de la biblioteca local');
      media.push({...m,path:entry,offline:true});continue;
    }
    const stat=await fsp.stat(file);
    if(!inside(root,file)||!stat.isFile()||!extensions.has(ext))throw Error('Medio fuera de la biblioteca o formato inválido');
    total+=stat.size;if(total>maxBytes)throw Error('El proyecto supera el tamaño permitido');
    files.push({file,entry});media.push({...m,path:entry,offline:false});
  }
  const manifest=Buffer.from(JSON.stringify({format:'bloodcut-project',version:1,project:{...project,media}}));
  if(manifest.length>maxManifest)throw Error('El proyecto es demasiado grande');
  const zip=new ZipFile();
  zip.on('error',e=>zip.outputStream.destroy(e));
  zip.addBuffer(manifest,'project.json');
  for(const {file,entry} of files)zip.addFile(file,entry,{compress:false});
  const writing=pipeline(zip.outputStream,destination);zip.end();await writing;
}
export async function receiveProjectBundle(input,file) {
  let size=0;
  const limit=new Transform({transform(chunk,encoding,done){size+=chunk.length;done(size>maxBytes+maxManifest?Error('Paquete demasiado grande'):null,chunk);}});
  await pipeline(input,limit,fs.createWriteStream(file,{flags:'wx'}));
}
function openZip(file) {
  return new Promise((resolve,reject)=>yauzl.open(file,{lazyEntries:true,autoClose:false,strictFileNames:true,validateEntrySizes:true},(e,z)=>e?reject(e):resolve(z)));
}
function listEntries(zip) {
  return new Promise((resolve,reject)=>{
    const entries=new Map();let total=0;
    const fail=e=>{zip.removeListener('entry',entry);zip.removeListener('end',end);reject(e);};
    const entry=e=>{
      const name=e.fileName,mode=(e.externalFileAttributes>>>16)&0xf000;
      if(entries.size>=maxEntries||entries.has(name)||(name!=='project.json'&&!/^media\/\d{6}\.[a-z0-9]+$/.test(name))||
        (name!=='project.json'&&!extensions.has(path.extname(name)))||e.isEncrypted()||mode===0xa000||
        !Number.isSafeInteger(e.uncompressedSize)||e.uncompressedSize<0||
        (name==='project.json'&&e.uncompressedSize>maxManifest)||(total+=e.uncompressedSize)>maxBytes+maxManifest)
        return fail(Error('Entrada de paquete inválida'));
      entries.set(name,e);zip.readEntry();
    };
    const end=()=>{zip.removeListener('error',fail);resolve(entries);};
    zip.on('error',fail);zip.on('entry',entry);zip.on('end',end);zip.readEntry();
  });
}
function entryStream(zip,entry) {
  return new Promise((resolve,reject)=>zip.openReadStream(entry,(e,s)=>e?reject(e):resolve(s)));
}
export async function importProjectBundle(file,mediaDir,openProject) {
  const zip=await openZip(file),created=[];
  try {
    const entries=await listEntries(zip),manifestEntry=entries.get('project.json');
    if(!manifestEntry)throw Error('Falta el proyecto en el paquete');
    const chunks=[];for await(const chunk of await entryStream(zip,manifestEntry))chunks.push(chunk);
    const manifest=JSON.parse(Buffer.concat(chunks).toString('utf8')),p=manifest.project;
    if(manifest.format!=='bloodcut-project'||manifest.version!==1||!p||!Array.isArray(p.media)||p.media.length>=maxEntries||
      new Set(p.media.map(m=>m?.id)).size!==p.media.length)
      throw Error('Manifiesto de proyecto inválido');
    const paths=new Set(),media=[];let present=0;
    for(const m of p.media) {
      if(!m||typeof m.id!=='string'||!m.id||typeof m.path!=='string'||!m.path.startsWith('media/')||
        !/^media\/\d{6}\.[a-z0-9]+$/.test(m.path)||!extensions.has(path.extname(m.path))||
        (!entries.has(m.path)&&m.offline!==true)||paths.has(m.path))throw Error('Medio del paquete inválido');
      paths.add(m.path);
      const target=path.join(mediaDir,randomUUID()+path.extname(m.path));
      if(entries.has(m.path)) {
        present++;created.push(target);const hash=createHash('sha256');
        const meter=new Transform({transform(chunk,encoding,done){hash.update(chunk);done(null,chunk);}});
        await pipeline(await entryStream(zip,entries.get(m.path)),meter,fs.createWriteStream(target,{flags:'wx'}));
        const digest=hash.digest('hex');if(m.sha256&&m.sha256!==digest)throw Error('La huella de un medio del paquete no coincide');
        m.sha256=digest;
      }
      media.push({...m,path:target,offline:!entries.has(m.path)});
    }
    if(present!==entries.size-1)throw Error('El paquete contiene medios no declarados');
    return await openProject({...p,media});
  } catch(e) {
    await Promise.all(created.map(f=>fsp.rm(f,{force:true}).catch(()=>{})));throw e;
  } finally {
    if(zip.isOpen)await new Promise(resolve=>{zip.once('close',resolve);zip.close();});
  }
}
