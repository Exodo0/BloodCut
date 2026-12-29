import {spawn} from 'node:child_process';
import {sourceToTime} from './public/retiming.js';
import {duration} from './public/editing.js';

export function detectScenes({file,clip,threshold,minGapMs,onChild,onProgress}) {
  return new Promise((resolve,reject)=>{
    const child=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-nostats','-v','info',
      '-ss',String(clip.inMs/1000),'-t',String((clip.outMs-clip.inMs)/1000),'-i',file,
      '-vf',"select='gt(scene,"+threshold+")',showinfo",'-an','-sn','-dn','-f','null','-',
      '-progress','pipe:1'],{windowsHide:true});
    onChild(child);
    const cuts=[];let pending='',progress='',error='',truncated=false,last=0;
    child.stderr.on('data',chunk=>{
      pending+=chunk.toString();const lines=pending.split(/[\r\n]+/);pending=lines.pop()||'';
      for(const line of lines) {
        const match=/\bpts_time:([-\d.]+)/.exec(line);
        if(match&&line.includes('showinfo')) {
          const offset=Math.round(Number(match[1])*1000);
          if(!Number.isFinite(offset)||offset<=0||offset>=clip.outMs-clip.inMs)continue;
          const at=Math.round(sourceToTime(clip,offset));
          if(at-last<minGapMs||duration(clip)-at<minGapMs)continue;
          if(cuts.length>=200){truncated=true;continue;}
          cuts.push({atMs:clip.startMs+at,sourceMs:clip.inMs+offset});last=at;
        } else if(!line.includes('showinfo'))error=(error+line+'\n').slice(-3000);
      }
      if(pending.length>16000)pending=pending.slice(-16000);
    });
    child.stdout.on('data',chunk=>{
      progress+=chunk.toString();const lines=progress.split('\n');progress=lines.pop()||'';
      for(const line of lines){const m=/^out_time_us=(\d+)/.exec(line);if(m)onProgress(Math.min(.99,Number(m[1])/1000/(clip.outMs-clip.inMs)));}
    });
    child.on('error',reject);
    child.on('close',code=>code===0?resolve({cuts,truncated}):reject(Error(error.trim()||'Análisis de escenas interrumpido')));
  });
}
