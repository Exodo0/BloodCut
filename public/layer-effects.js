import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';
export const defaultLayerEffects=()=>({blur:0,sharpen:0});
const validAmount=n=>Number.isInteger(n)&&n>=0&&n<=100;
export const validLayerEffects=v=>v==null||(typeof v==='object'&&validAmount(v.blur)&&validAmount(v.sharpen)&&Object.keys(v).every(k=>['blur','sharpen'].includes(k)));
export function validLayerEffectKeys(keys,len=Infinity) {
  return keys==null||(Array.isArray(keys)&&keys.length<=32&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&
    (!i||k.timeMs>keys[i-1].timeMs)&&validAmount(k.blur)&&validAmount(k.sharpen)&&(k.easing==null||easings.includes(k.easing))&&
    (k.easeFrom==null||(Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1))&&
    (k.easeTo==null||(Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1))&&
    (k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo)));
}
export function layerEffectsAt(c,t) {
  const keys=c.layerEffectKeys||[],base=c.layerEffects||defaultLayerEffects();
  if(!keys.length)return {...base};
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  const p=a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs));
  return Object.fromEntries(['blur','sharpen'].map(k=>[k,a[k]+(b[k]-a[k])*p]));
}
export function sliceLayerEffectKeys(c,from,to) {
  const keys=c.layerEffectKeys;if(!keys?.length)return undefined;
  const times=[from,...keys.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs)];
  if(to>from&&keys.some(k=>k.timeMs>=to))times.push(to);
  return times.map((t,i)=>{
    const v=layerEffectsAt(c,t),next=times[i+1],a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs);
    let ease={easing:'linear'};
    if(next!=null&&a&&b&&next<=b.timeMs) {
      const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      ease={easing:a.easing||'linear',easeFrom:lo+(hi-lo)*(t-a.timeMs)/span,easeTo:lo+(hi-lo)*(next-a.timeMs)/span};
    }
    return {timeMs:Math.round(t-from),blur:Math.round(v.blur),sharpen:Math.round(v.sharpen),...ease};
  });
}
export function effectExpression(c,key) {
  const f=c.layerEffectKeys||[];
  if(!f.length)return String(c.layerEffects?.[key]||0);
  let expr=String(f.at(-1)[key]);
  for(let i=f.length-2;i>=0;i--) {
    const a=f[i],b=f[i+1],ta=a.timeMs/1000,tb=b.timeMs/1000;
    const p=interpolationExpression(a,'(T-'+ta+')/('+(tb-ta)+')');
    expr='if(lt(T,'+tb+'),('+a[key]+'+('+b[key]+'-'+a[key]+')*('+p+')),'+expr+')';
  }
  return 'if(lt(T,'+f[0].timeMs/1000+'),'+f[0][key]+','+expr+')';
}
export function effectPasses(c) {
  return ['blur','sharpen'].filter(k=>c.layerEffects?.[k]>0||c.layerEffectKeys?.some(v=>v[k]>0));
}
// One SVG filter per preview layer. The export uses the same blur and sharpen strengths.
export function createLayerEffectFilter() {
  const ns='http://www.w3.org/2000/svg',node=(tag,attrs={})=>{
    const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;
  };
  const id='layer-effect-'+(++createLayerEffectFilter.sequence),svg=node('svg',{width:0,height:0});
  svg.style.position='absolute';svg.style.pointerEvents='none';
  const filter=node('filter',{id,x:'-20%',y:'-20%',width:'140%',height:'140%','color-interpolation-filters':'sRGB'});
  const blur=node('feGaussianBlur',{in:'SourceGraphic',result:'blurred'}),mix=node('feComposite',{in:'SourceGraphic',in2:'blurred',operator:'arithmetic',k1:0,k4:0,result:'mixed'});
  const sharp=node('feConvolveMatrix',{in:'mixed',order:5,divisor:256,preserveAlpha:'true',edgeMode:'duplicate'});
  filter.append(blur,mix,sharp);svg.append(filter);document.body.append(svg);
  let previous='';
  return {update(values,size) {
    const a=values.blur/100,b=values.sharpen/100*1.5,sigma=Math.max(.01,size*.012);
    if(!a&&!b)return '';
    const signature=[a,b,sigma.toFixed(2)].join('/');
    if(signature!==previous) {
      previous=signature;blur.setAttribute('stdDeviation',sigma.toFixed(2));mix.setAttribute('k2',1-a);mix.setAttribute('k3',a);
      const weights=[1,4,6,4,1],kernel=[];
      for(let y=0;y<5;y++)for(let x=0;x<5;x++)kernel.push(weights[x]*weights[y]*-b+(x===2&&y===2?256*(1+b):0));
      sharp.setAttribute('kernelMatrix',kernel.join(' '));
    }
    return 'url(#'+id+')';
  },destroy(){svg.remove();}};
}
createLayerEffectFilter.sequence=0;
