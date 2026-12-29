import {parentPort,workerData} from 'node:worker_threads';
import * as ort from 'onnxruntime-node';
const {width:w,height:h,model}=workerData,N=320,mean=[.485,.456,.406],std=[.229,.224,.225];
const session=await ort.InferenceSession.create(model,{executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1});
let previous=null;
function sample(data,width,height,x,y,channel,stride) {
  const sx=Math.max(0,Math.min(width-1,x)),sy=Math.max(0,Math.min(height-1,y)),x0=Math.floor(sx),y0=Math.floor(sy);
  const x1=Math.min(width-1,x0+1),y1=Math.min(height-1,y0+1),dx=sx-x0,dy=sy-y0;
  const at=(a,b)=>data[(b*width+a)*stride+channel];
  return (at(x0,y0)*(1-dx)+at(x1,y0)*dx)*(1-dy)+(at(x0,y1)*(1-dx)+at(x1,y1)*dx)*dy;
}
parentPort.on('message',async rgb=>{
  try {
    const input=new Float32Array(3*N*N);let peak=1;
    // Match the maximum-channel normalization used by U-2-Net inference.
    const small=new Float32Array(3*N*N);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++)for(let c=0;c<3;c++) {
      const v=sample(rgb,w,h,(x+.5)*w/N-.5,(y+.5)*h/N-.5,c,3);
      small[c*N*N+y*N+x]=v;peak=Math.max(peak,v);
    }
    for(let c=0;c<3;c++)for(let i=0;i<N*N;i++)input[c*N*N+i]=(small[c*N*N+i]/peak-mean[c])/std[c];
    const result=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,N,N])});
    const pred=result[session.outputNames[0]].data,mask=new Float32Array(N*N);
    let lo=Infinity,hi=-Infinity;for(let i=0;i<N*N;i++){lo=Math.min(lo,pred[i]);hi=Math.max(hi,pred[i]);}
    const stretch=hi>=.1&&hi>lo;
    for(let i=0;i<mask.length;i++) {
      const v=stretch?(pred[i]-lo)/(hi-lo):Math.max(0,Math.min(1,pred[i]));
      mask[i]=previous?Math.max(v*.85+previous[i]*.15,0):v;
    }
    previous=mask;
    const rgba=new Uint8Array(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
      const i=y*w+x,j=i*4,k=i*3;
      rgba[j]=rgb[k];rgba[j+1]=rgb[k+1];rgba[j+2]=rgb[k+2];
      rgba[j+3]=Math.round(255*sample(mask,N,N,(x+.5)*N/w-.5,(y+.5)*N/h-.5,0,1));
    }
    parentPort.postMessage({rgba},[rgba.buffer]);
  } catch(e){parentPort.postMessage({error:e.message});}
});
