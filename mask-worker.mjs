import {parentPort,workerData} from 'node:worker_threads';
import {bezierAt,rasterizeBezier} from './public/bezier.js';
import {rasterizeMultiMask} from './public/multi-mask.js';
const {settings,fps,frames,size,multi}=workerData;
let index=0,lastKey='',last=null;
parentPort.on('message',()=>{
  if(index>=frames){parentPort.postMessage({done:true});parentPort.close();return;}
  const time=index++*1000/fps;
  if(multi) {const data=rasterizeMultiMask(settings,time,size,size);parentPort.postMessage({data},[data.buffer]);return;}
  const shape=bezierAt(settings,time),key=JSON.stringify(shape);
  if(key!==lastKey){last=rasterizeBezier(shape.points,shape.feather,size,size);lastKey=key;}
  const data=last.slice();parentPort.postMessage({data},[data.buffer]);
});
