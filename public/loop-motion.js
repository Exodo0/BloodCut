export const loopTypes=['pulse','bounce','wiggle','spin','float'];
export const loopLabels={pulse:'Pulso',bounce:'Rebote',wiggle:'Balanceo',spin:'Giro continuo',float:'Flotar'};
export const defaultLoopMotion=(type='pulse')=>({type,periodMs:1200,strength:60,phaseMs:0});
export function validLoopMotion(m) {
  return m==null||typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).length===4&&loopTypes.includes(m.type)&&
    Number.isSafeInteger(m.periodMs)&&m.periodMs>=400&&m.periodMs<=5000&&
    Number.isInteger(m.strength)&&m.strength>=1&&m.strength<=100&&
    Number.isSafeInteger(m.phaseMs)&&m.phaseMs>=0&&m.phaseMs<m.periodMs;
}
export function shiftLoopMotion(m,offset) {
  if(!m)return m;
  const phaseMs=((m.phaseMs+Math.round(offset))%m.periodMs+m.periodMs)%m.periodMs;
  return {...m,phaseMs};
}
export function loopAt(m,elapsed) {
  const out={x:0,y:0,scale:1,rotation:0};if(!m)return out;
  const p=((elapsed+m.phaseMs)%m.periodMs+m.periodMs)%m.periodMs/m.periodMs,a=m.strength/100,s=Math.sin(2*Math.PI*p);
  if(m.type==='pulse')out.scale=1-a*.25*(1-Math.cos(2*Math.PI*p))/2;
  if(m.type==='bounce')out.y=-a*.12*Math.abs(Math.sin(Math.PI*p));
  if(m.type==='wiggle')out.rotation=a*18*s;
  if(m.type==='spin')out.rotation=360*p;
  if(m.type==='float'){out.x=a*.04*s;out.y=a*.08*Math.sin(2*Math.PI*p);}
  return out;
}
// Use an unwrapped phase in FFmpeg. Trigonometric functions remain periodic.
export function loopExpression(m,channel,start=0,variable='t') {
  if(!m)return channel==='scale'?'1':'0';
  const p='(('+variable+'-('+start+')+'+m.phaseMs/1000+')/'+m.periodMs/1000+')',a=m.strength/100;
  if(m.type==='pulse'&&channel==='scale')return '(1-'+a+'*0.25*(1-cos(2*PI*'+p+'))/2)';
  if(m.type==='bounce'&&channel==='y')return '(-'+a+'*0.12*abs(sin(PI*'+p+')))';
  if(m.type==='wiggle'&&channel==='rotation')return '('+a+'*18*sin(2*PI*'+p+'))';
  if(m.type==='spin'&&channel==='rotation')return '(360*mod('+p+',1))';
  if(m.type==='float'&&['x','y'].includes(channel))return '('+a+'*'+(channel==='x'?'0.04':'0.08')+'*sin(2*PI*'+p+'))';
  return channel==='scale'?'1':'0';
}
