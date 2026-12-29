export const maxZoomLevel=140;
export function timelineContentWidth(viewWidth,gutter,level) {
  const base=Math.max(1,viewWidth-gutter);
  return Math.max(viewWidth,Math.min(8000000,gutter+base*2**(Math.max(0,Math.min(maxZoomLevel,level))/10)));
}
export function timelineZoomFactor(contentWidth,viewWidth,gutter) {
  return Math.max(1,(contentWidth-gutter)/Math.max(1,viewWidth-gutter));
}
const intervals=[16.6667,33.3333,50,100,200,500,1000,2000,5000,10000,15000,30000,60000,120000,300000,600000,1800000,3600000,7200000,21600000];
export function rulerTicks(start,end,scale,width) {
  if(!Number.isFinite(scale)||scale<=0||width<=0||end<start)return [];
  const ideal=scale/width*95,step=intervals.find(v=>v>=ideal)||Math.ceil(ideal/3600000)*3600000;
  const first=Math.max(0,Math.floor(start/step)-1),last=Math.min(Math.ceil(scale/step),Math.ceil(end/step)+1);
  const ticks=[];
  for(let i=first;i<=last&&ticks.length<200;i++) {
    const ms=Math.round(i*step);if(ms<=scale)ticks.push({ms,label:rulerTime(ms,step)});
  }
  return ticks;
}
export function rulerTime(ms,step=1000) {
  ms=Math.max(0,Math.round(ms));
  const h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
  const two=n=>String(n).padStart(2,'0');
  return (h?two(h)+':':'')+two(m)+':'+two(s)+(step<1000?'.'+String(ms%1000).padStart(3,'0'):'');
}
export function parseTimelineTime(value) {
  const parts=String(value).trim().split(':');
  if(parts.length>3||parts.some(p=>!/^\d+(?:\.\d{1,3})?$/.test(p))||parts.slice(0,-1).some(p=>p.includes('.')))return null;
  const nums=parts.map(Number);
  if(nums.length>1&&nums.at(-1)>=60||nums.length===3&&nums[1]>=60)return null;
  const ms=Math.round(nums.reduce((a,n)=>a*60+n,0)*1000);
  return Number.isSafeInteger(ms)?ms:null;
}
