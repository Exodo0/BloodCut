import {drawProcessed} from './chroma.js';
import {ProcessedFrameCache} from './processed-frame-cache.js';
import {defaultHsl} from './hsl.js';

// Synthetic preview processing benchmark. It never changes project media.
export async function benchmarkProcessedFrames(sizes=[[1920,1080],[3840,2160]]) {
  const box=document.createElement('div'),output=document.createElement('canvas');
  Object.assign(box.style,{position:'fixed',left:'-10000px',top:'0',width:'640px',height:'360px',pointerEvents:'none'});
  box.append(output);document.body.append(box);
  const cache=new ProcessedFrameCache(),hsl=defaultHsl();hsl.red.hue=35;hsl.blue.saturation=25;
  const results=[];
  try {
    for(const [width,height] of sizes) {
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const source=document.createElement('canvas');source.width=width;source.height=height;
      source.src='benchmark:'+width+'x'+height;
      const ctx=source.getContext('2d'),gradient=ctx.createLinearGradient(0,0,width,height);
      gradient.addColorStop(0,'#00ff00');gradient.addColorStop(.5,'#ed435a');gradient.addColorStop(1,'#315dff');
      ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
      cache.clear();
      const draw=()=>drawProcessed(output,source,'green',20,10,'cover',{x:50,y:50},hsl,cache);
      let start=performance.now();draw();const coldMs=performance.now()-start;
      const outCtx=output.getContext('2d'),before=outCtx.getImageData(0,0,output.width,output.height).data;
      start=performance.now();for(let i=0;i<8;i++)draw();
      const cachedMs=(performance.now()-start)/8;
      const after=outCtx.getImageData(0,0,output.width,output.height).data;
      const identical=before.length===after.length&&before.every((v,i)=>v===after[i]);
      results.push({width,height,coldMs,cachedMs,identical,...cache.stats()});
      source.width=source.height=0;
    }
    return results;
  } finally {box.remove();cache.clear();}
}
