export const easings=['linear','easeIn','easeOut','easeInOut'];
function shape(type,p,bezier) {
  if(type==='easeIn')return p*p;
  if(type==='easeOut')return 1-(1-p)*(1-p);
  if(type==='easeInOut')return p*p*(3-2*p);
  if(type==='bezier'&&bezier)return 3*(1-p)*(1-p)*p*bezier[0]+3*(1-p)*p*p*bezier[1]+p*p*p;
  return p;
}
export function validInterpolation(k) {
  if(!k||typeof k!=='object')return false;
  if(k.easing!=null&&!easings.includes(k.easing)&&k.easing!=='bezier')return false;
  if(k.easing==='bezier'&&(!Array.isArray(k.bezier)||k.bezier.length!==2||k.bezier.some(v=>!Number.isFinite(v)||v<0||v>1)))return false;
  return (k.easeFrom==null&&k.easeTo==null)||(Number.isFinite(k.easeFrom)&&Number.isFinite(k.easeTo)&&k.easeFrom>=0&&k.easeTo<=1&&k.easeFrom<k.easeTo);
}
export const transformChannels=['scale','x','y','rotation'];
export const curveFor=(key,channel)=>key?.channelEasings?.[channel]||key;
export function validTransformInterpolation(k) {
  return validInterpolation(k)&&(k.channelEasings==null||(typeof k.channelEasings==='object'&&!Array.isArray(k.channelEasings)&&
    Object.entries(k.channelEasings).every(([name,v])=>transformChannels.includes(name)&&validInterpolation(v))));
}
export function sliceInterpolation(k,from,to) {
  const lo=k?.easeFrom??0,hi=k?.easeTo??1;
  return {easing:k?.easing||'linear',...(k?.easing==='bezier'?{bezier:[...k.bezier]}:{}),
    easeFrom:lo+(hi-lo)*from,easeTo:lo+(hi-lo)*to};
}
export function interpolationFactor(key,p) {
  p=Math.max(0,Math.min(1,p));
  const a=key?.easeFrom??0,b=key?.easeTo??1,type=key?.easing||'linear';
  const lo=shape(type,a,key?.bezier),hi=shape(type,b,key?.bezier);
  return hi===lo?p:(shape(type,a+(b-a)*p,key?.bezier)-lo)/(hi-lo);
}
export function interpolationExpression(key,p) {
  const type=key?.easing||'linear';if(type==='linear')return p;
  const a=key.easeFrom??0,b=key.easeTo??1;
  const expr=x=>type==='bezier'&&key.bezier?'(3*(1-('+x+'))*(1-('+x+'))*('+x+')*'+key.bezier[0]+'+3*(1-('+x+'))*('+x+')*('+x+')*'+key.bezier[1]+'+('+x+')*('+x+')*('+x+'))':
    type==='easeIn'?'('+x+')*('+x+')':type==='easeOut'?'(1-(1-('+x+'))*(1-('+x+')))':
    '(('+x+')*('+x+')*(3-2*('+x+')))';
  const lo=shape(type,a,key.bezier),hi=shape(type,b,key.bezier);
  const inner=expr(a+'+('+b+'-'+a+')*('+p+')');
  return hi===lo?p:'(('+inner+')-('+lo+'))/(('+hi+')-('+lo+'))';
}
