import {revealParts,revealCount,validTextReveal} from './public/text-reveal.js';
import {titleMotion} from './public/title-motion.js';
import {defaultTypography,titleCssColor} from './public/typography.js';
import {wordColorAt} from './public/caption-words.js';
import {captionFontMetrics} from './caption-font-metrics.mjs';

const bgr=c=>c.slice(5,7)+c.slice(3,5)+c.slice(1,3);
const alpha=o=>Math.round(255*(1-Math.max(0,Math.min(1,o)))).toString(16).padStart(2,'0');
const stamp=cs=>{const p=n=>String(n).padStart(2,'0');return Math.floor(cs/360000)+':'+p(Math.floor(cs/6000)%60)+':'+p(Math.floor(cs/100)%60)+'.'+p(cs%100);};
const clean=s=>s.replace(/\r\n|\r|\n/g,'\n').replace(/\n/g,'\\N').replace(/\t/g,' ');
const fonts={sans:'IBM Plex Sans',serif:'IBM Plex Serif',mono:'IBM Plex Mono'};

export function textRevealAss(t,{kind,width,height,fps,bottom=150,fontData}) {
  if(!t.reveal||!validTextReveal(t.reveal,t.text))throw Error('Revelado inválido');
  const px=1080,py=Math.round(px*height/width),type=t.typography||{...defaultTypography(),boxOpacity:t.style==='highlight'?80:65};
  const size=kind==='title'?t.size:t.style==='bold'?76:60,fm=captionFontMetrics(fontData),assSize=size*fm.line/fm.units;
  const baseColor=kind==='title'?titleCssColor(t.color):t.wordHighlight?.baseColor||(t.style==='highlight'?'#ffff00':'#ffffff');
  const lines=t.text.split(/\r\n|\r|\n/),longest=Math.max(...lines.map(s=>fm.measure(s,size)));
  const totalHeight=lines.length*size*fm.line/fm.units+(lines.length-1)*type.spacing;
  const parts=revealParts(t.text,t.reveal.unit),ticks=new Set([Math.round(t.startMs/10),Math.round(t.endMs/10)]);
  const add=ms=>{if(ms>t.startMs&&ms<t.endMs)ticks.add(Math.round(ms/10));};
  const range=t.revealRange||t;
  const sample=(a,b)=>{const first=Math.max(t.startMs,a),last=Math.min(t.endMs,b);
    for(let f=Math.ceil(first*fps/1000);f*1000/fps<last;f++){if(ticks.size>100000)throw Error('Animación de texto demasiado larga');add(f*1000/fps);}};
  sample(range.startMs,range.startMs+t.reveal.enterMs);
  if(t.reveal.exitMs)sample(range.endMs-t.reveal.exitMs,range.endMs);
  if(t.motion||kind==='title'&&t.animation&&t.animation!=='none')sample(t.startMs,t.endMs);
  if(t.wordHighlight)for(const w of t.wordHighlight.words){add(t.startMs+w.startMs);add(t.startMs+w.endMs);}
  const times=[...ticks].sort((a,b)=>a-b),events=[];
  const style='Style: Main,'+fonts[type.font]+','+assSize+',&H00FFFFFF,&H00FFFFFF,&H00'+bgr(type.outlineColor)+',&H00'+bgr(type.shadowColor)+
    ','+(type.weight==='bold'?-1:0)+',0,0,0,100,100,0,0,1,'+type.outline+','+type.shadow+',5,0,0,0,1';
  for(let i=0;i<times.length-1;i++){
    const a=times[i],b=times[i+1],ms=Math.max(t.startMs,Math.min(t.endMs-1,a*10)),m=titleMotion(t,ms),scale=m.scale??1;
    const count=revealCount(t,ms),align=type.align==='left'?1:type.align==='right'?3:2;
    const center=kind==='title'?px*(t.x+m.x):px*(.5+m.x);
    const x=Math.round(center+(align===1?-1:align===3?1:0)*longest*scale/2);
    const y=kind==='title'?Math.round(py*(t.y+m.y)):Math.round(py-bottom+py*m.y+fm.descent*size/fm.units*scale);
    const an=kind==='title'?align+3:align,sc=Math.round(scale*10000)/100,aa=alpha(m.opacity);
    const event=(layer,tags,body)=>'Dialogue: '+layer+','+stamp(a)+','+stamp(b)+',Main,,0,0,0,,{'+tags+'}'+body;
    const box=kind==='title'?t.box:true,boxOpacity=type.boxOpacity/100*m.opacity;
    if(box&&boxOpacity>0){
      const w=Math.round(longest+24),h=Math.round(totalHeight+12),bx=Math.round(center-w*scale/2);
      const by=kind==='title'?Math.round(y-h*scale/2):Math.round(y-h*scale+fm.descent*size/fm.units*scale);
      events.push(event(0,'\\an7\\pos('+bx+','+by+')\\fscx'+sc+'\\fscy'+sc+'\\bord0\\shad0\\1c&H000000&\\1a&H'+alpha(boxOpacity)+'&\\p1',
        'm 0 0 l '+w+' 0 '+w+' '+h+' 0 '+h+'{\\p0}'));
    }
    let body='',last='';
    for(const p of parts){
      const visible=p.index<count,color=t.wordHighlight&&p.wordIndex>=0?wordColorAt(t.wordHighlight,p.wordIndex,ms-t.startMs):baseColor;
      const tag=visible?'\\alpha&H'+aa+'&\\1c&H'+bgr(color)+'&':'\\alpha&HFF&';
      if(tag!==last){body+='{'+tag+'}';last=tag;}body+=clean(p.text);
    }
    events.push(event(1,'\\an'+an+'\\pos('+x+','+y+')\\fscx'+sc+'\\fscy'+sc+'\\fsp'+type.spacing,body));
  }
  return ['[Script Info]','ScriptType: v4.00+','PlayResX: '+px,'PlayResY: '+py,'ScaledBorderAndShadow: yes','WrapStyle: 2',
    '', '[V4+ Styles]','Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    style,'','[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',...events,''].join('\n');
}
