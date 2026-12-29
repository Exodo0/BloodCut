import {duration} from './editing.js';

export function timelineExtent(p) {
  let end=0;
  for(const c of p.clips||[])end=Math.max(end,c.startMs+duration(c));
  for(const items of [p.titles,p.captions,p.adjustments])for(const item of items||[])end=Math.max(end,item.endMs);
  return end;
}
export function validWorkRange(r,end) {
  return !!r&&typeof r==='object'&&Number.isSafeInteger(r.startMs)&&Number.isSafeInteger(r.endMs)&&r.startMs>=0&&r.endMs>r.startMs&&r.endMs<=end;
}
export function fitWorkRange(r,end) {
  if(!r)return null;
  const next={startMs:r.startMs,endMs:Math.min(r.endMs,end)};
  return validWorkRange(next,end)?next:null;
}
