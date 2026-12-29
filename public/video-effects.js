import {easings,interpolationFactor,interpolationExpression} from './interpolation.js';

export const videoEffects={pixelate:'Pixelado',rgbSplit:'Separación RGB',vhs:'VHS',flash:'Destello',huePulse:'Pulso de tono',blurPulse:'Desenfoque pulsante'};
export const defaultVideoEffect=(type='rgbSplit')=>({type,intensity:65,frequency:2,keys:[]});
export function validVideoEffect(f,len) {
  if(f==null)return true;
  return typeof f==='object'&&Object.keys(f).every(k=>['type','intensity','frequency','keys','phaseMs'].includes(k))&&Object.hasOwn(videoEffects,f.type)&&
    Number.isInteger(f.intensity)&&f.intensity>=0&&f.intensity<=100&&Number.isFinite(f.frequency)&&f.frequency>=.25&&f.frequency<=12&&
    (f.phaseMs==null||Number.isSafeInteger(f.phaseMs)&&f.phaseMs>=0)&&
    Array.isArray(f.keys)&&f.keys.length<=32&&f.keys.every((k,i)=>k&&Object.keys(k).every(x=>['timeMs','value','easing','easeFrom','easeTo'].includes(x))&&
      Number.isSafeInteger(k.timeMs)&&k.timeMs>=0&&k.timeMs<=len&&(!i||k.timeMs>f.keys[i-1].timeMs)&&
      Number.isInteger(k.value)&&k.value>=0&&k.value<=100&&(k.easing==null||easings.includes(k.easing))&&
      (k.easeFrom==null||Number.isFinite(k.easeFrom)&&k.easeFrom>=0&&k.easeFrom<=1)&&
      (k.easeTo==null||Number.isFinite(k.easeTo)&&k.easeTo>=0&&k.easeTo<=1)&&(k.easeFrom==null||k.easeTo==null||k.easeFrom<=k.easeTo));
}
const pulses=f=>['flash','huePulse','blurPulse'].includes(f.type);
export function videoEffectValue(f,time) {
  if(!f)return 0;
  const keys=f.keys||[],a=keys.filter(k=>k.timeMs<=time).at(-1)||keys[0],b=keys.find(k=>k.timeMs>time)||a;
  const amount=!a?f.intensity:a===b?a.value:a.value+(b.value-a.value)*interpolationFactor(a,(time-a.timeMs)/(b.timeMs-a.timeMs));
  return amount/100*(pulses(f)?(.5+.5*Math.sin(2*Math.PI*f.frequency*(time+(f.phaseMs||0))/1000)):1);
}
export function sliceVideoEffect(f,from,to) {
  if(!f)return f;
  const phase=pulses(f)?{phaseMs:(f.phaseMs||0)+Math.round(from)}:{};
  if(!f.keys?.length)return {...f,...phase};
  // Slice the intensity curve independently of the periodic modulation.
  const plain={...f,type:'rgbSplit'},keys=f.keys,times=[from,...keys.filter(k=>k.timeMs>from&&k.timeMs<to).map(k=>k.timeMs),to];
  const sliced=times.map((t,i)=>{
    const a=keys.filter(k=>k.timeMs<=t).at(-1),b=a&&keys.find(k=>k.timeMs>a.timeMs),next=times[i+1];
    let ease={easing:'linear'};
    if(a&&b&&next!=null&&next<=b.timeMs){const lo=a.easeFrom??0,hi=a.easeTo??1,span=b.timeMs-a.timeMs;
      ease={easing:a.easing||'linear',easeFrom:lo+(hi-lo)*(t-a.timeMs)/span,easeTo:lo+(hi-lo)*(next-a.timeMs)/span};}
    return {timeMs:Math.round(t-from),value:Math.round(videoEffectValue(plain,t)*100),...ease};
  });
  return {...f,...phase,keys:sliced.length<=32?sliced:Array.from({length:32},(_,i)=>sliced[Math.round(i*(sliced.length-1)/31)])};
}
export function videoEffectExpression(f,startSeconds=0) {
  const t='(T-('+startSeconds+'))',keys=f.keys||[];
  let expr=String(f.intensity);
  if(keys.length) {
    expr=String(keys.at(-1).value);
    for(let i=keys.length-2;i>=0;i--){const a=keys[i],b=keys[i+1],p=interpolationExpression(a,'('+t+'-'+a.timeMs/1000+')/'+((b.timeMs-a.timeMs)/1000));
      expr='if(lt('+t+','+b.timeMs/1000+'),('+a.value+'+('+b.value+'-'+a.value+')*('+p+')),'+expr+')';}
    expr='if(lt('+t+','+keys[0].timeMs/1000+'),'+keys[0].value+','+expr+')';
  }
  return '(('+expr+')/100'+(pulses(f)?'*(0.5+0.5*sin(2*PI*'+f.frequency+'*('+t+'+'+(f.phaseMs||0)/1000+')))':'')+')';
}
export const effectSize=(w,h)=>Math.max(2,Math.round(Math.min(w,h)*.012));
export function videoEffectFilter(f,w,h) {
  const n=effectSize(w,h),block=Math.max(4,n*2);
  switch(f.type) {
    case 'pixelate':return 'pixelize=w='+block+':h='+block;
    case 'rgbSplit':return 'format=rgba,rgbashift=rh='+n+':bh=-'+n;
    case 'vhs':return 'format=rgba,rgbashift=rh='+n+':bh=-'+n+',drawgrid=width=iw:height='+Math.max(3,Math.round(h/180))+':thickness=1:color=black@0.35';
    case 'flash':return 'format=gbrp,colorchannelmixer=rr=1.55:gg=1.55:bb=1.55';
    case 'huePulse':return 'hue=h=100';
    case 'blurPulse':return 'gblur=sigma='+Math.max(1,n)+':steps=3';
    default:return '';
  }
}

// SVG reference filters operate on the composited backdrop in Chromium/WebView2.
export function createVideoEffectPreview() {
  const ns='http://www.w3.org/2000/svg',node=(tag,attrs={})=>{
    const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;
  };
  const id='video-fx-'+(++createVideoEffectPreview.sequence),svg=node('svg',{width:0,height:0});
  svg.style.position='absolute';svg.style.pointerEvents='none';
  const filter=node('filter',{id,filterUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
  svg.append(filter);document.body.append(svg);let signature='';
  function build(type,w,h) {
    filter.replaceChildren();filter.setAttribute('x',0);filter.setAttribute('y',0);filter.setAttribute('width',w);filter.setAttribute('height',h);
    const n=effectSize(w,h);
    if(type==='pixelate') {
      const block=Math.max(4,n*2),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d'),data=ctx.createImageData(w,h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
        const i=(y*w+x)*4;data.data[i]=Math.round(255*(1-(x%block+.5)/block));
        data.data[i+1]=Math.round(255*(1-(y%block+.5)/block));data.data[i+2]=128;data.data[i+3]=255;
      }
      ctx.putImageData(data,0,0);
      filter.append(node('feImage',{href:canvas.toDataURL(),x:0,y:0,width:w,height:h,result:'map'}),
        node('feDisplacementMap',{in:'SourceGraphic',in2:'map',scale:block,xChannelSelector:'R',yChannelSelector:'G'}));
    } else {
      const matrix=(channel)=>{
        const rows=['0 0 0 0 0','0 0 0 0 0','0 0 0 0 0','0 0 0 1 0'];
        rows[channel]=['1 0 0 0 0','0 1 0 0 0','0 0 1 0 0'][channel];return rows.join(' ');
      };
      filter.append(node('feOffset',{in:'SourceGraphic',dx:n,dy:0,result:'redShift'}),
        node('feOffset',{in:'SourceGraphic',dx:-n,dy:0,result:'blueShift'}),
        node('feColorMatrix',{in:'redShift',type:'matrix',values:matrix(0),result:'red'}),
        node('feColorMatrix',{in:'SourceGraphic',type:'matrix',values:matrix(1),result:'green'}),
        node('feColorMatrix',{in:'blueShift',type:'matrix',values:matrix(2),result:'blue'}),
        node('feBlend',{in:'red',in2:'green',mode:'screen',result:'rg'}),node('feBlend',{in:'rg',in2:'blue',mode:'screen'}));
    }
  }
  return {style(f,time,width,height) {
    const w=Math.max(2,Math.round(width)),h=Math.max(2,Math.round(height)),n=effectSize(w,h);
    let backdropFilter='none',backgroundImage='none';
    if(['pixelate','rgbSplit','vhs'].includes(f.type)) {
      const key=[f.type,w,h].join('/');if(key!==signature){signature=key;build(f.type,w,h);}
      backdropFilter='url(#'+id+')';
      if(f.type==='vhs')backgroundImage='repeating-linear-gradient(to bottom, transparent 0px, transparent '+(Math.max(3,Math.round(h/180))-1)+'px, rgba(0,0,0,.35) '+(Math.max(3,Math.round(h/180))-1)+'px, rgba(0,0,0,.35) '+Math.max(3,Math.round(h/180))+'px)';
    } else if(f.type==='flash')backdropFilter='brightness(1.55)';
    else if(f.type==='huePulse')backdropFilter='hue-rotate(100deg)';
    else if(f.type==='blurPulse')backdropFilter='blur('+n+'px)';
    return {backdropFilter,backgroundImage,backgroundColor:'transparent',maskImage:'none',maskComposite:'add',opacity:String(videoEffectValue(f,time))};
  },destroy(){svg.remove();}};
}
createVideoEffectPreview.sequence=0;
