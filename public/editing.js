// Shared timeline calculations for the editor and local service.
export const canvases = {
  vertical: {width:1080,height:1920,label:'Vertical · 9:16'},
  landscape: {width:1920,height:1080,label:'Horizontal · 16:9'},
  square: {width:1080,height:1080,label:'Cuadrado · 1:1'}
};
export const looks = {
  normal: {label:'Original',css:'none',ffmpeg:''},
  mono: {label:'Blanco y negro',css:'grayscale(1)',ffmpeg:'hue=s=0'},
  vivid: {label:'Vívido',css:'saturate(1.5) contrast(1.08)',ffmpeg:'eq=saturation=1.5:contrast=1.08'},
  bright: {label:'Luminoso',css:'brightness(1.15)',ffmpeg:'eq=brightness=0.08'},
  soft: {label:'Suave',css:'contrast(.88) saturate(.85)',ffmpeg:'eq=contrast=0.88:saturation=0.85'}
};
export const speed = c => (c.speedPct ?? 100) / 100;
export const duration = c => Math.round((c.outMs-c.inMs)/speed(c));
export const clipDefaults = c => ({
  speedPct:c.speedPct ?? 100, volumePct:c.volumePct ?? 100, muted:c.muted ?? false,
  fadeInMs:c.fadeInMs ?? 0, fadeOutMs:c.fadeOutMs ?? 0, audioTailMs:c.audioTailMs ?? 0, look:c.look ?? 'normal',
  keyColor:c.keyColor ?? 'none',keySimilarity:c.keySimilarity ?? 20,keyBlend:c.keyBlend ?? 10,fit:c.fit ?? 'contain'
});
export function validSettings(s, len) {
  return Number.isInteger(s.speedPct)&&s.speedPct>=25&&s.speedPct<=400&&
    Number.isInteger(s.volumePct)&&s.volumePct>=0&&s.volumePct<=200&&typeof s.muted==='boolean'&&
    Number.isSafeInteger(s.fadeInMs)&&Number.isSafeInteger(s.fadeOutMs)&&s.fadeInMs>=0&&s.fadeOutMs>=0&&
    Number.isSafeInteger(s.audioTailMs)&&s.audioTailMs>=0&&s.fadeInMs+Math.max(s.fadeOutMs,s.audioTailMs)<=len&&Object.hasOwn(looks,s.look)&&
    ['none','green','blue'].includes(s.keyColor)&&Number.isInteger(s.keySimilarity)&&s.keySimilarity>=1&&s.keySimilarity<=100&&
    Number.isInteger(s.keyBlend)&&s.keyBlend>=0&&s.keyBlend<=100&&['contain','cover'].includes(s.fit);
}
export function fadeLevel(c,elapsed,audio=false) {
  const {fadeInMs,fadeOutMs}=clipDefaults(c), len=duration(c);
  const tail=audio?Math.max(fadeOutMs,c.audioTailMs||0):fadeOutMs;
  return Math.max(0,Math.min(1,fadeInMs?elapsed/fadeInMs:1,tail?(len-elapsed)/tail:1));
}
