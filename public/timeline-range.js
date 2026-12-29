import {duration} from './editing.js';

export function timelineExtent(p) {
  return Math.max(0,...(p.clips||[]).map(c=>c.startMs+duration(c)),...(p.titles||[]).map(t=>t.endMs),
    ...(p.captions||[]).map(t=>t.endMs),...(p.adjustments||[]).map(t=>t.endMs));
}
export function validWorkRange(r,end) {
  return !!r&&typeof r==='object'&&Number.isSafeInteger(r.startMs)&&Number.isSafeInteger(r.endMs)&&r.startMs>=0&&r.endMs>r.startMs&&r.endMs<=end;
}
export function fitWorkRange(r,end) {
  if(!r)return null;
  const next={startMs:r.startMs,endMs:Math.min(r.endMs,end)};
  return validWorkRange(next,end)?next:null;
}
