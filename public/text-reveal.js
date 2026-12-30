import {easings,interpolationFactor} from './interpolation.js';
import {titleTimingRange} from './text-timeline.js';

const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const graphemes=s=>segmenter?[...segmenter.segment(s)].map(x=>x.segment):Array.from(s);
export function revealParts(text,unit='character') {
  const parts=[];let index=0,word=0;
  for(const token of String(text).match(/\s+|[^\s]+/gu)||[]) {
    const space=/^\s+$/u.test(token),wordIndex=space?-1:word++;
    for(const s of graphemes(token))parts.push({text:s,index:unit==='word'?(space?Math.max(0,word-1):wordIndex):index++,wordIndex});
  }
  return parts;
}
const counts=new Map();
export function revealUnits(text,unit) {
  const key=unit+'\0'+text;if(counts.has(key))return counts.get(key);
  const parts=revealParts(text,unit),n=parts.length?parts.at(-1).index+1:0;
  if(counts.size>=256)counts.delete(counts.keys().next().value);counts.set(key,n);return n;
}
export function validTextReveal(r,text) {
  return r==null||typeof r==='object'&&Object.keys(r).every(k=>['unit','enterMs','exitMs','easing'].includes(k))&&
    ['character','word'].includes(r.unit)&&Number.isInteger(r.enterMs)&&r.enterMs>=100&&r.enterMs<=10000&&
    Number.isInteger(r.exitMs)&&r.exitMs>=0&&r.exitMs<=10000&&easings.includes(r.easing)&&
    typeof text==='string'&&text.trim().length>0&&!/[\\{}\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text)&&
    revealUnits(text,r.unit)<=200;
}
export function revealCount(t,ms) {
  const r=t.reveal;if(!r)return Infinity;
  const range=t.revealRange||t,n=revealUnits(t.text,r.unit);
  const enter=interpolationFactor({easing:r.easing},(ms-range.startMs)/r.enterMs);
  const exit=r.exitMs?interpolationFactor({easing:r.easing},(range.endMs-ms)/r.exitMs):1;
  return Math.max(0,Math.min(n,Math.ceil(n*Math.min(enter,exit)-1e-9)));
}
export function revealTimingRange(old,startMs,endMs) {
  return titleTimingRange({...old,motionRange:old.revealRange},startMs,endMs);
}
