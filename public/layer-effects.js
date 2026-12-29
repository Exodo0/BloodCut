import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';
export const effectNames=['blur','sharpen','vignette','grain'];
export const defaultLayerEffects=()=>Object.fromEntries(effectNames.map(k=>[k,0]));
const validAmount=n=>Number.isInteger(n)&&n>=0&&n<=100;
const validAmounts=v=>validAmount(v.blur)&&validAmount(v.sharpen)&&['vignette','grain'].every(k=>v[k]==null||validAmount(v[k]));
export const validLayerEffects=v=>v==null||(typeof v==='object'&&validAmounts(v)&&Object.keys(v).every(k=>effectNames.includes(k)));
export function validLayerEffectKeys(keys,len=Infinity) {
  return keys==null||(Array.isArray(keys)&&keys.length<=32&&keys.every((k,i)=>k&&Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&
    (!i||k.timeMs>keys[i-1].timeMs)&&validAmounts(k)&&(k.easing==null||easings.includes(k.easing))&&
    (k.easeFrom==null||(Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1))&&
    (k.easeTo==null||(Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1))&&
    (k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo)));
}
export function layerEffectsAt(c,t) {
  const keys=c.layerEffectKeys||[],base=c.layerEffects||defaultLayerEffects();
  if(!keys.length)return {...defaultLayerEffects(),...base};
  const a=keys.filter(k=>k.timeMs<=t).at(-1)||keys[0],b=keys.find(k=>k.timeMs>t)||a;
  const p=a===b?0:interpolationFactor(a,(t-a.timeMs)/(b.timeMs-a.timeMs));
  return Object.fromEntries(effectNames.map(k=>[k,(a[k]||0)+((b[k]||0)-(a[k]||0))*p]));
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
    return {timeMs:Math.round(t-from),...Object.fromEntries(effectNames.map(k=>[k,Math.round(v[k])])),...ease};
  });
}
export function effectExpression(c,key) {
  const f=c.layerEffectKeys||[];
  if(!f.length)return String(c.layerEffects?.[key]||0);
  let expr=String(f.at(-1)[key]||0);
  for(let i=f.length-2;i>=0;i--) {
    const a=f[i],b=f[i+1],ta=a.timeMs/1000,tb=b.timeMs/1000;
    const p=interpolationExpression(a,'(T-'+ta+')/('+(tb-ta)+')');
    expr='if(lt(T,'+tb+'),('+ (a[key]||0)+'+('+ (b[key]||0)+'-'+(a[key]||0)+')*('+p+')),'+expr+')';
  }
  return 'if(lt(T,'+f[0].timeMs/1000+'),'+(f[0][key]||0)+','+expr+')';
}
export function effectPasses(c) {
  return effectNames.filter(k=>c.layerEffects?.[k]>0||c.layerEffectKeys?.some(v=>v[k]>0));
}
function vignetteImage(width,height) {
  const w=Math.max(1,Math.round(width)),h=Math.max(1,Math.round(height)),r=Math.hypot(w,h)/2;
  const stops=Array.from({length:17},(_,i)=>{
    const v=Math.round(255*Math.cos(i/16*Math.PI/4)**4);
    return '<stop offset="'+i/16+'" stop-color="rgb('+v+','+v+','+v+')"/>';
  }).join('');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none"><defs><radialGradient id="v" gradientUnits="userSpaceOnUse" cx="'+w/2+'" cy="'+h/2+'" r="'+r+'">'+stops+'</radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>';
  return 'data:image/svg+xml,'+encodeURIComponent(svg);
}
// One SVG filter per preview layer.
export function createLayerEffectFilter() {
  const ns='http://www.w3.org/2000/svg',node=(tag,attrs={})=>{
    const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;
  };
  const id='layer-effect-'+(++createLayerEffectFilter.sequence),svg=node('svg',{width:0,height:0});
  svg.style.position='absolute';svg.style.pointerEvents='none';
  const filter=node('filter',{id,x:'0%',y:'0%',width:'100%',height:'100%','color-interpolation-filters':'sRGB'});
  const blur=node('feGaussianBlur',{in:'SourceGraphic',result:'blurred'}),mix=node('feComposite',{in:'SourceGraphic',in2:'blurred',operator:'arithmetic',k1:0,k4:0,result:'mixed'});
  const sharp=node('feConvolveMatrix',{in:'mixed',order:5,divisor:256,preserveAlpha:'true',edgeMode:'duplicate',result:'sharp'});
  const gradient=node('feImage',{x:0,y:0,width:'100%',height:'100%',preserveAspectRatio:'none',result:'gradient'});
  const vb=node('feBlend',{in2:'gradient',mode:'multiply',result:'vblend'});
  const vm=node('feComposite',{in:'vblend',in2:'SourceAlpha',operator:'in',result:'vmasked'});
  const vx=node('feComposite',{in2:'vmasked',operator:'arithmetic',k1:0,k4:0,result:'vignetted'});
  const noise=node('feTurbulence',{type:'fractalNoise',numOctaves:2,stitchTiles:'stitch',result:'noise'});
  const gray=node('feColorMatrix',{in:'noise',type:'matrix',values:'.333 .334 .333 0 0  .333 .334 .333 0 0  .333 .334 .333 0 0  0 0 0 0 1',result:'graynoise'});
  const gb=node('feBlend',{in2:'graynoise',mode:'soft-light',result:'gblend'});
  const gm=node('feComposite',{in:'gblend',in2:'SourceAlpha',operator:'in',result:'gmasked'});
  const gx=node('feComposite',{in2:'gmasked',operator:'arithmetic',k1:0,k4:0,result:'grained'});
  svg.append(filter);document.body.append(svg);
  let previous='',chain='',gradientSize='';
  return {update(values,width,height,time=0) {
    const a=values.blur/100,b=values.sharpen/100*1.5,v=values.vignette/100,g=values.grain/100;
    const sigma=Math.max(.01,Math.min(width,height)*.012),seed=Math.floor(time/83)%16;
    if(!a&&!b&&!v&&!g)return '';
    const signature=[a,b,v,g,sigma.toFixed(2),width,height,g?seed:0].join('/');
    if(signature!==previous) {
      previous=signature;blur.setAttribute('stdDeviation',sigma.toFixed(2));mix.setAttribute('k2',1-a);mix.setAttribute('k3',a);
      const weights=[1,4,6,4,1],kernel=[];
      for(let y=0;y<5;y++)for(let x=0;x<5;x++)kernel.push(weights[x]*weights[y]*-b+(x===2&&y===2?256*(1+b):0));
      sharp.setAttribute('kernelMatrix',kernel.join(' '));
      const mode=[!!(a||b),!!v,!!g].join('/');
      if(mode!==chain) {
        chain=mode;const nodes=[];let last='SourceGraphic';
        if(a||b){nodes.push(blur,mix,sharp);last='sharp';}
        if(v){vb.setAttribute('in',last);vx.setAttribute('in',last);nodes.push(gradient,vb,vm,vx);last='vignetted';}
        if(g){gb.setAttribute('in',last);gx.setAttribute('in',last);nodes.push(noise,gray,gb,gm,gx);}
        filter.replaceChildren(...nodes);
      }
      if(v) {
        const size=width+'x'+height;
        if(size!==gradientSize){gradientSize=size;gradient.setAttribute('href',vignetteImage(width,height));}
        vx.setAttribute('k2',1-v);vx.setAttribute('k3',v);
      }
      if(g) {
        noise.setAttribute('baseFrequency',Math.min(.8,1080/Math.max(1,Math.min(width,height)*3)).toFixed(4));
        noise.setAttribute('seed',seed);gx.setAttribute('k2',1-g);gx.setAttribute('k3',g);
      }
    }
    return 'url(#'+id+')';
  },destroy(){svg.remove();}};
}
createLayerEffectFilter.sequence=0;
