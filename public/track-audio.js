export const defaultTrackAudio=()=>({gainDb:0,pan:0,solo:false});
export function validTrackAudio(a) {
  return a!=null&&typeof a==='object'&&Object.keys(a).every(k=>['gainDb','pan','solo'].includes(k))&&
    Number.isInteger(a.gainDb)&&a.gainDb>=-60&&a.gainDb<=12&&Number.isInteger(a.pan)&&a.pan>=-100&&a.pan<=100&&typeof a.solo==='boolean';
}
export const trackAudio=t=>({...defaultTrackAudio(),...t?.audio});
export const hasTrackSolo=tracks=>tracks.some(t=>t.role!=='adjustments'&&t.audio?.solo===true);
export const trackAudible=(t,solo)=>!!t&&!t.hidden&&!t.muted&&(!solo||t.audio?.solo===true);
export const trackGain=t=>Math.pow(10,(t?.audio?.gainDb??0)/20);
export function trackPanFilters(t) {
  const pan=trackAudio(t).pan;if(!pan)return '';
  const p=pan/100,round=n=>Number(n.toFixed(8)),l=p>0?round(Math.cos(p*Math.PI/2)):1,
    r=p<0?round(Math.sin((p+1)*Math.PI/2)):1,lr=p<0?round(Math.cos((p+1)*Math.PI/2)):0,rl=p>0?round(Math.sin(p*Math.PI/2)):0;
  return ',aformat=channel_layouts=stereo,pan=stereo|c0='+l+'*c0+'+lr+'*c1|c1='+rl+'*c0+'+r+'*c1';
}
