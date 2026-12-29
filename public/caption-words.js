const hex=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
export const captionWordParts=text=>{
  let index=0;
  return String(text).split(/(\s+)/u).filter(Boolean).map(s=>/^\s+$/u.test(s)?{text:s}:{text:s,index:index++});
};
export const captionWords=text=>captionWordParts(text).filter(p=>p.index!=null).map(p=>p.text);
const supported=text=>typeof text==='string'&&text.length<=2000&&!/[\\{}]/u.test(text);
export function validWordHighlight(h,text,length) {
  if(h==null)return true;
  if(!supported(text)||!Number.isSafeInteger(length)||length<1||typeof h!=='object'||
    !['active','progressive'].includes(h.mode)||!hex(h.color)||!hex(h.baseColor)||!Array.isArray(h.words))return false;
  const n=captionWords(text).length;
  return n>0&&n<=120&&h.words.length===n&&h.words.every((w,i)=>w&&Number.isSafeInteger(w.startMs)&&
    Number.isSafeInteger(w.endMs)&&w.startMs>=0&&w.endMs>w.startMs&&w.endMs<=length&&
    (!i||w.startMs>=h.words[i-1].endMs));
}
export function makeWordHighlight(text,length,options={}) {
  const words=captionWords(text);
  if(!supported(text)||!Number.isSafeInteger(length)||!words.length||words.length>120||length<words.length)return null;
  const weights=words.map(w=>[...w].length),sum=weights.reduce((a,b)=>a+b,0);
  let used=0,weight=0;
  const times=weights.map((w,i)=>{
    weight+=w;
    const endMs=i===words.length-1?length:Math.max(used+1,Math.min(length-(words.length-i-1),Math.round(length*weight/sum)));
    const result={startMs:used,endMs};used=endMs;return result;
  });
  const h={mode:options.mode||'active',color:options.color||'#ff665d',baseColor:options.baseColor||'#ffffff',words:times};
  return validWordHighlight(h,text,length)?h:null;
}
export function scaleWordHighlight(h,text,oldLength,newLength) {
  if(!h||!validWordHighlight(h,text,oldLength)||!Number.isSafeInteger(newLength)||newLength<h.words.length)return null;
  let last=0;
  const words=h.words.map((w,i)=>{
    const startMs=Math.max(last,Math.min(newLength-(h.words.length-i),Math.round(w.startMs*newLength/oldLength)));
    const endMs=Math.max(startMs+1,Math.min(newLength-(h.words.length-i-1),Math.round(w.endMs*newLength/oldLength)));
    last=endMs;return {startMs,endMs};
  });
  return {...h,words};
}
export function wordColorAt(h,index,elapsed) {
  const w=h.words[index];
  return w&&(h.mode==='progressive'?elapsed>=w.startMs:elapsed>=w.startMs&&elapsed<w.endMs)?h.color:h.baseColor;
}
