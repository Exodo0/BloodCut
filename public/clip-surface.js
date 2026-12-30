// Outline and shadow sizes use percentages of the shorter canvas dimension.
export const defaultClipSurface=()=>({strokeWidth:0,strokeColor:'#ffffff',strokeOpacity:100,
  shadowOpacity:0,shadowColor:'#000000',shadowBlur:2,shadowX:1,shadowY:1});
export const surfaceLimits={strokeWidth:[0,4],strokeOpacity:[0,100],shadowOpacity:[0,100],shadowBlur:[0,8],shadowX:[-10,10],shadowY:[-10,10]};
export function validClipSurface(s) {
  return s==null||typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).length===8&&
    ['strokeColor','shadowColor'].every(k=>typeof s[k]==='string'&&/^#[0-9a-f]{6}$/i.test(s[k]))&&
    Object.entries(surfaceLimits).every(([k,[min,max]])=>Number.isFinite(s[k])&&s[k]>=min&&s[k]<=max);
}
export const hasClipSurface=s=>!!s&&(s.strokeWidth>0&&s.strokeOpacity>0||s.shadowOpacity>0);
export function surfaceMetrics(s,width,height) {
  const unit=Math.min(width,height)/100;
  return {stroke:s.strokeWidth*unit,blur:s.shadowBlur*unit,x:s.shadowX*unit,y:s.shadowY*unit};
}
export function createSurfaceFilter() {
  const ns='http://www.w3.org/2000/svg',node=(tag,attrs={})=>{
    const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;
  };
  const id='clip-surface-'+(++createSurfaceFilter.sequence),svg=node('svg',{width:0,height:0});
  svg.style.position='absolute';svg.style.pointerEvents='none';
  const filter=node('filter',{id,x:'-50%',y:'-50%',width:'200%',height:'200%','color-interpolation-filters':'sRGB'});
  svg.append(filter);document.body.append(svg);let previous='';
  return {update(s,width,height) {
    if(!hasClipSurface(s))return '';
    const signature=JSON.stringify([s,width,height]);
    if(signature!==previous) {
      previous=signature;const m=surfaceMetrics(s,width,height),nodes=[],layers=[];
      if(s.shadowOpacity>0) {
        nodes.push(node('feGaussianBlur',{in:'SourceAlpha',stdDeviation:m.blur,result:'blur'}),
          node('feOffset',{in:'blur',dx:m.x,dy:m.y,result:'offset'}),
          node('feFlood',{'flood-color':s.shadowColor,'flood-opacity':s.shadowOpacity/100,result:'shadowColor'}),
          node('feComposite',{in:'shadowColor',in2:'offset',operator:'in',result:'shadow'}));layers.push('shadow');
      }
      if(m.stroke>0&&s.strokeOpacity>0) {
        nodes.push(node('feMorphology',{in:'SourceAlpha',operator:'dilate',radius:m.stroke,result:'outlineMask'}),
          node('feFlood',{'flood-color':s.strokeColor,'flood-opacity':s.strokeOpacity/100,result:'outlineColor'}),
          node('feComposite',{in:'outlineColor',in2:'outlineMask',operator:'in',result:'outline'}));layers.push('outline');
      }
      const merge=node('feMerge');for(const input of [...layers,'SourceGraphic'])merge.append(node('feMergeNode',{in:input}));
      filter.replaceChildren(...nodes,merge);
    }
    return 'url(#'+id+')';
  },destroy(){svg.remove();}};
}
createSurfaceFilter.sequence=0;

// The input is already positioned on a transparent canvas on the timeline.
export function surfaceGraph(s,{width,height,rate,duration,index,input}) {
  const m=surfaceMetrics(s,width,height),k=String(index),filters=[],layers=[];
  const stroke=m.stroke>0&&s.strokeOpacity>0,shadow=s.shadowOpacity>0;
  filters.push('['+input+']split='+(1+Number(stroke)+Number(shadow))+'[surfacefg'+k+']'+
    (shadow?'[shadowin'+k+']':'')+(stroke?'[strokein'+k+']':''));
  const color=(hex,mask,label)=>{
    filters.push('color=c=0x'+hex.slice(1)+':s='+width+'x'+height+':r='+rate+':d='+duration+',format=rgb24['+label+'color]');
    filters.push('['+label+'color]['+mask+']alphamerge,format=rgba['+label+']');layers.push(label);
  };
  if(shadow) {
    const x=Math.round(m.x),y=Math.round(m.y),blur=Math.max(0,m.blur);
    let f='['+'shadowin'+k+']alphaextract'+(blur?',gblur=sigma='+blur.toFixed(3)+':steps=3':'');
    if(x||y)f+=",geq=lum='if(between(X-("+x+"),0,W-1)*between(Y-("+y+"),0,H-1),lum(X-("+x+"),Y-("+y+")),0)'";
    if(s.shadowOpacity!==100)f+=",lut=y='val*"+s.shadowOpacity/100+"'";
    filters.push(f+'[shadowmask'+k+']');color(s.shadowColor,'shadowmask'+k,'shadow'+k);
  }
  if(stroke) {
    const radius=Math.max(1,Math.round(m.stroke)),scale=radius>=4?4:1,steps=Math.max(1,Math.round(radius/scale));
    let f='[strokein'+k+']alphaextract';
    if(scale>1)f+=',scale='+Math.ceil(width/scale)+':'+Math.ceil(height/scale)+':flags=area';
    for(let i=0;i<steps;i++)f+=',dilation';
    if(scale>1)f+=',scale='+width+':'+height+':flags=bilinear';
    if(s.strokeOpacity!==100)f+=",lut=y='val*"+s.strokeOpacity/100+"'";
    filters.push(f+'[strokemask'+k+']');color(s.strokeColor,'strokemask'+k,'stroke'+k);
  }
  let last=layers[0];
  for(const [i,layer] of [...layers.slice(1),'surfacefg'+k].entries()) {
    const next='surfaceout'+k+'_'+i;filters.push('['+last+']['+layer+']overlay=format=auto:eof_action=pass['+next+']');last=next;
  }
  return {filters,output:last};
}
