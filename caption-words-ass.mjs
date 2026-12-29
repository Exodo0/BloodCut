import {captionWordParts,wordColorAt,validWordHighlight} from './public/caption-words.js';
import {defaultTypography,typographyFontFile} from './public/typography.js';
import {titleMotion} from './public/title-motion.js';
import {captionFontMetrics} from './caption-font-metrics.mjs';
import {readFileSync} from 'node:fs';

const bgr=c=>c.slice(5,7)+c.slice(3,5)+c.slice(1,3);
const alpha=opacity=>Math.round(255*(1-Math.max(0,Math.min(1,opacity)))).toString(16).padStart(2,'0');
const stamp=cs=>{
  const pad=n=>String(n).padStart(2,'0');
  return Math.floor(cs/360000)+':'+pad(Math.floor(cs/6000)%60)+':'+pad(Math.floor(cs/100)%60)+'.'+pad(cs%100);
};
const clean=s=>s.replace(/\r\n|\r|\n/g,'\n').replace(/[^\S\n]/gu,' ').replace(/\n/g,'\\N');
const fontNames={sans:'IBM Plex Sans',serif:'IBM Plex Serif',mono:'IBM Plex Mono'};

export function captionWordsAss(captions,{width,height,fps,bottoms,fontData}) {
  const playX=1080,playY=Math.round(1080*height/width);
  const lines=['[Script Info]','ScriptType: v4.00+','PlayResX: '+playX,'PlayResY: '+playY,
    'ScaledBorderAndShadow: yes','WrapStyle: 2','', '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding'];
  const events=[],metrics=new Map();let count=0;
  for(const [i,c] of captions.entries()) {
    const h=c.wordHighlight,len=c.endMs-c.startMs;
    if(!h||!validWordHighlight(h,c.text,len))throw Error('Resaltado de palabras inválido');
    const t=c.typography||{...defaultTypography(),boxOpacity:c.style==='highlight'?80:65};
    const size=c.style==='bold'?76:60,base='T'+i,fontFile=typographyFontFile(t);
    if(!metrics.has(fontFile))metrics.set(fontFile,captionFontMetrics(fontData?.get(fontFile)??
      readFileSync(new URL('./assets/fonts/'+fontFile,import.meta.url))));
    const fm=metrics.get(fontFile),assSize=size*fm.line/fm.units;
    const textLines=[[]];
    for(const p of captionWordParts(c.text)) {
      if(p.index!=null)textLines.at(-1).push(p);
      else {
        const pieces=p.text.split(/\r\n|\r|\n/);
        pieces.forEach((s,i)=>{if(i)textLines.push([]);if(s)textLines.at(-1).push({text:s});});
      }
    }
    const longest=Math.max(...textLines.map(parts=>fm.measure(parts.map(p=>p.text).join(''),size)));
    const color=(hex,a='00')=>'&H'+a+bgr(hex);
    const common=fontNames[t.font]+','+assSize+',';
    const tail=','+(t.weight==='bold'?-1:0)+',0,0,0,100,100,0,0,';
    const end=',2,0,0,0,1';
    lines.push('Style: '+base+','+common+color(h.baseColor)+','+color(h.baseColor)+','+color(t.outlineColor)+','+color(t.shadowColor)+tail+
      '1,'+t.outline+','+t.shadow+end);
    const ticks=new Set([Math.round(c.startMs/10),Math.round(c.endMs/10)]);
    for(const w of h.words)for(const n of [w.startMs,w.endMs])ticks.add(Math.round((c.startMs+n)/10));
    if(c.motion) {
      const frames=Math.ceil(len*fps/1000);
      if(frames>100000)throw Error('La animación de subtítulos es demasiado larga para exportar');
      for(let f=1;f<frames;f++)ticks.add(Math.round((c.startMs+f*1000/fps)/10));
    }
    const times=[...ticks].sort((a,b)=>a-b);
    for(let j=0;j<times.length-1;j++) {
      if(++count>150000)throw Error('Demasiados eventos de subtítulos para exportar');
      const a=times[j],b=times[j+1],ms=Math.max(c.startMs,Math.min(c.endMs-1,a*10));
      const m=titleMotion(c,ms),s=m.scale??1,align=t.align==='left'?1:t.align==='right'?3:2;
      const centerX=playX*(.5+m.x),x=Math.round(centerX+(align===1?-1:align===3?1:0)*longest*s/2);
      const scale=Math.round((m.scale??1)*10000)/100;
      const aa=alpha(m.opacity),ba=alpha(t.boxOpacity/100*m.opacity);
      if(t.boxOpacity) {
        const w=Math.round(longest+24),hgt=Math.round(textLines.length*size*fm.line/fm.units+(textLines.length-1)*t.spacing);
        const bx=Math.round(centerX-w*s/2),by=Math.round(playY-(bottoms.get(c.id)||150)+playY*m.y-hgt*s);
        events.push('Dialogue: 0,'+stamp(a)+','+stamp(b)+','+base+',,0,0,0,,{\\an7\\pos('+bx+','+by+')\\fscx'+scale+
          '\\fscy'+scale+'\\bord0\\shad0\\1c&H000000&\\1a&H'+ba+'&\\p1}m 0 0 l '+w+' 0 '+w+' '+hgt+' 0 '+hgt+'{\\p0}');
      }
      for(const [line,parts] of textLines.entries()) {
        if(!parts.length)continue;
        const y=Math.round(playY-(bottoms.get(c.id)||150)+playY*m.y+fm.descent*size/fm.units*s+
          -(textLines.length-1-line)*(size*fm.line/fm.units+t.spacing)*s);
        const pos='\\an'+align+'\\pos('+x+','+y+')\\fscx'+scale+'\\fscy'+scale;
        const colored=parts.map(p=>p.index==null?clean(p.text):'{\\1c&H'+bgr(wordColorAt(h,p.index,ms-c.startMs))+'&}'+clean(p.text)).join('');
        const event=(layer,style,tags,body)=>'Dialogue: '+layer+','+stamp(a)+','+stamp(b)+','+style+',,0,0,0,,{'+pos+tags+'}'+body;
        events.push(event(1,base,'\\1a&H'+aa+'&\\3a&H'+aa+'&\\4a&H'+aa+'&',colored));
      }
    }
  }
  return lines.concat('','[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',events,'').join('\n');
}
