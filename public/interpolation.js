export const easings=['linear','easeIn','easeOut','easeInOut'];
function shape(type,p) {
  if(type==='easeIn')return p*p;
  if(type==='easeOut')return 1-(1-p)*(1-p);
  if(type==='easeInOut')return p*p*(3-2*p);
  return p;
}
export function interpolationFactor(key,p) {
  p=Math.max(0,Math.min(1,p));
  const a=key?.easeFrom??0,b=key?.easeTo??1,type=key?.easing||'linear';
  const lo=shape(type,a),hi=shape(type,b);
  return hi===lo?p:(shape(type,a+(b-a)*p)-lo)/(hi-lo);
}
export function interpolationExpression(key,p) {
  const type=key?.easing||'linear';if(type==='linear')return p;
  const a=key.easeFrom??0,b=key.easeTo??1;
  const expr=x=>type==='easeIn'?'('+x+')*('+x+')':type==='easeOut'?'(1-(1-('+x+'))*(1-('+x+')))':
    '(('+x+')*('+x+')*(3-2*('+x+')))';
  const lo=shape(type,a),hi=shape(type,b);
  const inner=expr(a+'+('+b+'-'+a+')*('+p+')');
  return hi===lo?p:'(('+inner+')-('+lo+'))/(('+hi+')-('+lo+'))';
}
