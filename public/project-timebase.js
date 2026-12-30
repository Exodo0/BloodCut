import {videoRates} from './export-settings.js';
const fractions={23.976:[24000,1001],29.97:[30000,1001],59.94:[60000,1001]};
export const defaultTimebase=()=>({frameRate:30,timecodeMode:'nonDrop'});
export const supportsDropFrame=fps=>fps===29.97||fps===59.94;
export function validTimebase(fps,mode='nonDrop') {
  return videoRates.includes(fps)&&(['nonDrop','drop'].includes(mode))&&(mode!=='drop'||supportsDropFrame(fps));
}
export function rateFraction(fps) {
  if(!videoRates.includes(fps))throw Error('Frecuencia de proyecto inválida');
  return fractions[fps]||[fps,1];
}
export function frameToMs(frame,fps) {
  const [n,d]=rateFraction(fps);return Math.round(frame*1000*d/n);
}
export function msToFrame(ms,fps) {
  const [n,d]=rateFraction(fps);return Math.round(ms*n/(1000*d));
}
export function frameAtMs(ms,fps) {
  const [n,d]=rateFraction(fps);return Math.max(0,Math.floor((ms+.5)*n/(1000*d)));
}
export function frameSeconds(frame,fps) {const [n,d]=rateFraction(fps);return frame*d/n;}
export const snapFrame=(ms,fps)=>frameToMs(msToFrame(Math.max(0,ms),fps),fps);
export function stepFrame(ms,delta,fps) {
  const [n,d]=rateFraction(fps),raw=Math.max(0,ms)*n/(1000*d),nearest=Math.round(raw);
  const aligned=Math.abs(frameToMs(nearest,fps)-ms)<=1;
  const base=aligned?nearest:delta>0?Math.floor(raw):Math.ceil(raw);
  return frameToMs(Math.max(0,base+delta),fps);
}
export function formatTimecode(ms,fps=30,mode='nonDrop') {
  if(!validTimebase(fps,mode))throw Error('Código de tiempo inválido');
  const nominal=Math.round(fps),drop=mode==='drop'?nominal/15:0;
  let frames=frameAtMs(Math.max(0,ms),fps);
  if(drop) {
    const ten=nominal*600-drop*9,minute=nominal*60-drop,blocks=Math.floor(frames/ten),rest=frames%ten;
    frames+=drop*9*blocks+(rest>=drop?drop*Math.floor((rest-drop)/minute):0);
  }
  const ff=frames%nominal,seconds=Math.floor(frames/nominal),ss=seconds%60,mm=Math.floor(seconds/60)%60,hh=Math.floor(seconds/3600);
  const pad=n=>String(n).padStart(2,'0');return pad(hh)+':'+pad(mm)+':'+pad(ss)+(drop?';':':')+pad(ff);
}
export function parseTimecode(value,fps=30,mode='nonDrop') {
  if(!validTimebase(fps,mode))throw Error('Código de tiempo inválido');
  const m=String(value).trim().match(/^(\d{2,3}):([0-5]\d):([0-5]\d)([:;])(\d{2})$/);
  if(!m)throw Error('Usa HH:MM:SS:FF o HH:MM:SS;FF');
  const [,h,minute,second,separator,frame]=m,hh=+h,mm=+minute,ss=+second,ff=+frame,nominal=Math.round(fps);
  const drop=mode==='drop'?nominal/15:0;
  if(ff>=nominal||separator!==(drop?';':':')||(drop&&mm%10!==0&&ss===0&&ff<drop))throw Error('Fotograma de código de tiempo inválido');
  const minutes=hh*60+mm,frames=(minutes*60+ss)*nominal+ff-drop*(minutes-Math.floor(minutes/10));
  return frameToMs(frames,fps);
}
