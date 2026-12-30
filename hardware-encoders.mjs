import {videoCodecs,videoEncoderArgs} from './public/export-settings.js';

const candidates={h264:['h264_nvenc','h264_qsv','h264_amf'],hevc:['hevc_nvenc','hevc_qsv','hevc_amf'],
  av1:['av1_nvenc','av1_qsv','av1_amf']};
export function hardwareCandidates(list,codec) {
  if(!videoCodecs.includes(codec))throw Error('Códec inválido');
  const names=new Set([...list.matchAll(/^\s*V[^\s]*\s+(\S+)/gm)].map(m=>m[1]));
  return candidates[codec].filter(n=>names.has(n));
}
// An encoder listed by FFmpeg may still lack a working device or driver.
export function createHardwareProbe({list,run}) {
  const cache=new Map();
  return codec=>{
    if(!videoCodecs.includes(codec))throw Error('Códec inválido');
    if(!cache.has(codec))cache.set(codec,(async()=>{
      const found=[];
      for(const encoder of hardwareCandidates(await list(),codec)) {
        try {
          const encoding=videoEncoderArgs(codec,encoder,'balanced');
          encoding.splice(encoding.indexOf('-movflags'),2);
          const args=['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=black:s=320x180:r=30',
            '-frames:v','2',...encoding,'-f','null','-'];
          await run(args);found.push(encoder);
        } catch { /* Device or driver unavailable. */ }
      }
      return found;
    })().catch(e=>{cache.delete(codec);throw e;}));
    return cache.get(codec);
  };
}
