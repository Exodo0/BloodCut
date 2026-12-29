import path from 'node:path';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import * as fs from 'node:fs/promises';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';

export const mediaExtensions=new Set(['.mp4','.mov','.mkv','.webm','.avi','.mp3','.wav','.m4a','.aac','.ogg','.png','.jpg','.jpeg','.webp']);
export function insideMedia(root,file) {
  const rel=path.relative(root,file);return !!rel&&rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel);
}
export function validOfflineMedia(m) {
  return m&&typeof m.id==='string'&&!!m.id&&typeof m.name==='string'&&Number.isSafeInteger(m.durationMs)&&m.durationMs>0&&
    Number.isSafeInteger(m.width)&&m.width>=0&&Number.isSafeInteger(m.height)&&m.height>=0&&
    typeof m.hasVideo==='boolean'&&typeof m.hasAudio==='boolean'&&(m.hasVideo||m.hasAudio)&&typeof m.hasImage==='boolean'&&
    Number.isFinite(m.fps)&&m.fps>=0&&(!m.hasVideo||m.width>0&&m.height>0)&&(!m.sha256||/^[a-f0-9]{64}$/.test(m.sha256));
}
export function sameMediaShape(a,b) {
  return ['durationMs','width','height','hasVideo','hasAudio','hasImage'].every(k=>a[k]===b[k])&&Math.abs((a.fps||0)-(b.fps||0))<.01;
}
export async function hashFile(file) {
  const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest('hex');
}
export async function receiveMedia(input,file) {
  const hash=createHash('sha256');let size=0;
  const meter=new Transform({transform(chunk,encoding,done){size+=chunk.length;if(size>2*1024**3)return done(Error('Archivo demasiado grande'));hash.update(chunk);done(null,chunk);}});
  const {createWriteStream}=await import('node:fs');
  await pipeline(input,meter,createWriteStream(file,{flags:'wx'}));return hash.digest('hex');
}
export async function resolveProjectMedia(root,m,probe) {
  const candidate=path.resolve(m.path);
  if(!mediaExtensions.has(path.extname(candidate).toLowerCase()))throw Error('Formato de medio inválido');
  let file;
  try{file=await fs.realpath(candidate);}catch(e){
    if(e.code!=='ENOENT')throw e;
    const parent=await fs.realpath(path.dirname(candidate));
    if(parent!==root&&!insideMedia(root,parent))throw Error('Medio fuera de la biblioteca local');
    if(!validOfflineMedia(m))throw Error('Metadatos de medio desconectado inválidos');
    return {...m,path:path.join(parent,path.basename(candidate)),offline:true};
  }
  if(!insideMedia(root,file))throw Error('Medio fuera de la biblioteca local');
  if(m.sha256&&await hashFile(file)!==m.sha256) {
    if(!validOfflineMedia(m))throw Error('Metadatos de medio desconectado inválidos');
    return {...m,path:file,offline:true};
  }
  const info=await probe(file);
  if(m.compound&&Number.isSafeInteger(m.compound.durationMs))info.durationMs=Math.max(info.durationMs,m.compound.durationMs);
  return {...m,path:file,...info,offline:false};
}
