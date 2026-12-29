export const defaultCanvasBackground=()=>({mode:'none',color:'#20242c',blur:60});
export function validCanvasBackground(value) {
  return value==null||(typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).every(k=>['mode','color','blur'].includes(k))&&
    ['none','color','blur'].includes(value.mode)&&typeof value.color==='string'&&/^#[0-9a-f]{6}$/i.test(value.color)&&
    Number.isInteger(value.blur)&&value.blur>=0&&value.blur<=100);
}
export const canvasBlurSigma=(background,width,height)=>Math.max(.01,Math.min(width,height)*.04*background.blur/100);
export const canvasBlurScale=background=>1+.24*background.blur/100;
