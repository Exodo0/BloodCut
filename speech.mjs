import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('./speech-synthesis.ps1',import.meta.url));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function validSpeechRequest(r) {
  return !!r&&typeof r.text==='string'&&r.text.trim().length>0&&r.text.length<=2000&&
    typeof r.voice==='string'&&r.voice.length>0&&r.voice.length<=200&&
    Number.isInteger(r.rate)&&r.rate>=-10&&r.rate<=10&&Number.isInteger(r.volume)&&r.volume>=0&&r.volume<=100;
}
function runSpeech(request) {
  if(process.platform!=='win32')return Promise.reject(Error('La síntesis local requiere las voces de Windows'));
  return new Promise((resolve,reject)=>{
    const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script],
      {windowsHide:true,stdio:['pipe','pipe','pipe']});
    let out='',err='',finished=false;
    const timer=setTimeout(()=>{child.kill();finish(Error('La síntesis de voz agotó el tiempo de espera'));},120000);
    function finish(error,value){if(finished)return;finished=true;clearTimeout(timer);error?reject(error):resolve(value);}
    child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
    child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>err+=x);
    child.on('error',e=>finish(e));child.stdin.on('error',()=>{});
    child.on('close',code=>{if(code!==0)return finish(Error(err.trim()||'Falló la síntesis de voz'));
      try{finish(null,JSON.parse(out.trim()));}catch{finish(Error('Respuesta de voz inválida'));}});
    child.stdin.end(JSON.stringify(request),'utf8');
  });
}
export function createSpeechService(directory) {
  const previews=new Map();let voicesPromise=null,initialized=false;
  async function voices() {
    if(!voicesPromise)voicesPromise=runSpeech({action:'voices'}).catch(e=>{voicesPromise=null;throw e;});
    return voicesPromise;
  }
  async function prune() {
    const now=Date.now();
    for(const [id,item] of previews)if(now-item.time>30*60*1000){
      previews.delete(id);await fs.rm(item.file,{force:true}).catch(()=>{});
    }
  }
  async function preview(request) {
    if(!validSpeechRequest(request))throw Error('Texto o ajustes de voz inválidos');
    const installed=await voices();
    if(!installed.some(v=>v.name===request.voice))throw Error('La voz seleccionada no está instalada');
    await prune();await fs.mkdir(directory,{recursive:true});
    if(!initialized) {
      initialized=true;
      for(const name of await fs.readdir(directory)) {
        if(!name.endsWith('.wav')||!uuid.test(name.slice(0,-4)))continue;
        const file=path.join(directory,name),stat=await fs.stat(file).catch(()=>null);
        if(stat&&Date.now()-stat.mtimeMs>24*60*60*1000)await fs.rm(file,{force:true}).catch(()=>{});
      }
    }
    const id=randomUUID(),file=path.join(directory,id+'.wav');
    try {
      await runSpeech({action:'synthesize',text:request.text,voice:request.voice,rate:request.rate,volume:request.volume,file});
      const item={id,file,time:Date.now(),voice:request.voice};previews.set(id,item);
      return {id,url:'/api/speech-media/'+id};
    }catch(e){await fs.rm(file,{force:true}).catch(()=>{});throw e;}
  }
  function file(id){return uuid.test(id)?previews.get(id)?.file:null;}
  return {voices,preview,file};
}
