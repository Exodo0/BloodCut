export function sourceFrameMs(media) {
  return 1000/(Number.isFinite(media?.fps)&&media.fps>0?media.fps:30);
}
export function snapSourceTime(time,media) {
  const step=sourceFrameMs(media),end=media?.durationMs||0;
  return Math.max(0,Math.min(end,Math.round(Math.round(time/step)*step)));
}
export function stepSourceTime(time,frames,media) {
  const step=sourceFrameMs(media),end=media?.durationMs||0;
  return Math.max(0,Math.min(end,Math.round((Math.round(time/step)+frames)*step)));
}
export function validSourceRange(range,media) {
  return !!media&&!!range&&Number.isSafeInteger(range.inMs)&&Number.isSafeInteger(range.outMs)&&
    range.inMs>=0&&range.outMs>range.inMs&&range.outMs<=media.durationMs;
}
export function validSourceRanges(ranges,media) {
  return !!ranges&&typeof ranges==='object'&&!Array.isArray(ranges)&&
    Object.entries(ranges).every(([id,range])=>validSourceRange(range,media.find(m=>m.id===id)));
}
export function sourceTimecode(ms) {
  const n=Math.max(0,Math.round(ms||0)),pad=(v,len=2)=>String(v).padStart(len,'0');
  return pad(Math.floor(n/3600000))+':'+pad(Math.floor(n/60000)%60)+':'+pad(Math.floor(n/1000)%60)+'.'+pad(n%1000,3);
}
