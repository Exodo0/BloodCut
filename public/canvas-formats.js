export const canvases={
  vertical:{width:1080,height:1920,label:'Vertical · 9:16'},
  portrait:{width:1080,height:1350,label:'Retrato · 4:5'},
  portrait34:{width:1080,height:1440,label:'Retrato · 3:4'},
  portrait23:{width:1080,height:1620,label:'Retrato · 2:3'},
  square:{width:1080,height:1080,label:'Cuadrado · 1:1'},
  landscape:{width:1920,height:1080,label:'Horizontal · 16:9'},
  landscape43:{width:1440,height:1080,label:'Horizontal · 4:3'},
  ultrawide:{width:2520,height:1080,label:'Panorámico · 21:9'}
};
export function validCanvasSize(size) {
  return !!size&&typeof size==='object'&&!Array.isArray(size)&&Object.keys(size).every(k=>['width','height'].includes(k))&&
    [size.width,size.height].every(n=>Number.isInteger(n)&&n>=160&&n<=7680&&n%2===0)&&
    size.width/size.height>=.25&&size.width/size.height<=4;
}
export function validCanvasProject(p) {
  return (p.canvas==null||Object.hasOwn(canvases,p.canvas)||(p.canvas==='custom'&&validCanvasSize(p.canvasSize)))&&
    (p.canvasSize==null||validCanvasSize(p.canvasSize));
}
export function resolveCanvas(p) {
  if(p?.canvas==='custom'&&validCanvasSize(p.canvasSize))return {...p.canvasSize,label:'Personalizado'};
  return Object.hasOwn(canvases,p?.canvas)?canvases[p.canvas]:canvases.vertical;
}
export function exportDimensions(project,resolution) {
  const c=resolveCanvas(project);
  if(resolution==='canvas')return {width:c.width,height:c.height};
  const scale=resolution/Math.min(c.width,c.height),even=n=>Math.max(2,Math.round(n/2)*2);
  return {width:even(c.width*scale),height:even(c.height*scale)};
}
