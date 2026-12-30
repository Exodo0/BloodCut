export const videoRates=[23.976,24,25,29.97,30,50,59.94,60];
export const gifRates=[10,15,24,30,60];
export const videoCodecs=['h264','hevc','av1'];
export const encoderModes=['software','auto','hardware'];
export const audioBitrates=[96,128,160,192,256,320];
export const frameRateExpression=f=>({23.976:'24000/1001',29.97:'30000/1001',59.94:'60000/1001'}[f]||String(f));
export function estimatedMegabytes(durationMs,videoKbps,audioKbps=null) {
  if(!Number.isFinite(durationMs)||durationMs<=0||!Number.isFinite(videoKbps)||videoKbps<=0)return null;
  return durationMs/1000*(videoKbps+(audioKbps??192))/8000;
}
export const exportPresets=[
  {id:'social',name:'Redes · 1080p',resolution:'1080',fps:30,codec:'h264',videoKbps:12000,audioKbps:192,format:'mp4',quality:'balanced'},
  {id:'smooth',name:'Movimiento · 1080p 60',resolution:'1080',fps:60,codec:'h264',videoKbps:20000,audioKbps:192,format:'mp4',quality:'balanced'},
  {id:'uhd',name:'Video · 4K',resolution:'2160',fps:30,codec:'h264',videoKbps:45000,audioKbps:256,format:'mp4',quality:'high'},
  {id:'master',name:'Edición · MOV',resolution:'canvas',fps:24,codec:'hevc',videoKbps:0,audioKbps:320,format:'mov',quality:'high'}
];
export function validExportPreset(p) {
  return !!p&&typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=60&&typeof p.id==='string'&&
    ['480','720','1080','2160','canvas'].includes(p.resolution)&&videoRates.includes(p.fps)&&
    ['mp4','mov','webm'].includes(p.format)&&['small','balanced','high'].includes(p.quality)&&
    videoCodecs.includes(p.codec)&&Number.isSafeInteger(p.videoKbps)&&Number.isSafeInteger(p.audioKbps)&&validEncoding(p);
}
export function validEncoding({format='mp4',codec='h264',videoKbps=0,audioKbps=0,encoderMode='software',alpha=false}={}) {
  if(typeof alpha!=='boolean'||alpha&&!['mov','webm','png'].includes(format)||format==='webm'&&!alpha)return false;
  if(alpha&&(codec!=='h264'||videoKbps!==0||encoderMode!=='software'))return false;
  if(!encoderModes.includes(encoderMode)||!['mp4','mov'].includes(format)&&encoderMode!=='software')return false;
  if(!videoCodecs.includes(codec)||!Number.isSafeInteger(videoKbps)||videoKbps<0||videoKbps>200000||
    (videoKbps>0&&videoKbps<100)||!(audioKbps===0||audioBitrates.includes(audioKbps)))return false;
  if(!['mp4','mov'].includes(format)&&(codec!=='h264'||videoKbps!==0))return false;
  if(format==='mov'&&codec==='av1')return false;
  return !['wav','gif','png'].includes(format)||audioKbps===0;
}
export function availableAlphaEncoders(list) {
  const names=new Set([...list.matchAll(/^\s*V[^\s]*\s+(\S+)/gm)].map(m=>m[1]));
  return {mov:names.has('prores_ks'),webm:names.has('libvpx-vp9')};
}
export function availableVideoEncoders(list) {
  const names=new Set([...list.matchAll(/^\s*V[^\s]*\s+(\S+)/gm)].map(m=>m[1]));
  return {h264:names.has('libx264')?'libx264':null,hevc:names.has('libx265')?'libx265':null,
    av1:names.has('libsvtav1')?'libsvtav1':names.has('libaom-av1')?'libaom-av1':null};
}
export function videoEncoderArgs(codec,encoder,quality,videoKbps=0) {
  const crf={h264:{small:28,balanced:23,high:18},hevc:{small:30,balanced:26,high:21},av1:{small:42,balanced:34,high:25}};
  const args=['-c:v',encoder];
  if(/_(nvenc|qsv|amf)$/.test(encoder)) {
    const q=crf[codec][quality],family=encoder.split('_').at(-1);
    if(family==='nvenc')args.push('-preset','p4',...(videoKbps?[]:['-cq',String(q),'-b:v','0']));
    if(family==='qsv')args.push('-preset','medium',...(videoKbps?[]:['-global_quality',String(q)]));
    if(family==='amf')args.push('-quality','balanced',...(videoKbps?[]:['-qp_i',String(q),'-qp_p',String(q)]));
    if(videoKbps)args.push('-b:v',videoKbps+'k');
    if(codec==='hevc')args.push('-tag:v','hvc1');
    return [...args,'-pix_fmt','nv12','-movflags','+faststart'];
  }
  if(codec==='h264')args.push('-preset','veryfast');
  if(codec==='hevc')args.push('-preset','fast','-x265-params','pools=4:frame-threads=2:log-level=error','-tag:v','hvc1');
  if(encoder==='libsvtav1')args.push('-preset','8','-svtav1-params','lp=4');
  if(encoder==='libaom-av1')args.push('-cpu-used','6','-row-mt','1','-threads','4');
  if(videoKbps)args.push('-b:v',videoKbps+'k');
  else args.push('-crf',String(crf[codec][quality]));
  if(encoder==='libaom-av1'&&!videoKbps)args.push('-b:v','0');
  args.push('-pix_fmt','yuv420p','-movflags','+faststart');
  return args;
}
