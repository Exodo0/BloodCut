import {parentPort,workerData} from 'node:worker_threads';
import {bezierAt,rasterizeBezier} from './public/bezier.js';
const {settings,fps,frames,size}=workerData;
let index=0,lastKey='',last=null;
parentPort.on('message',()=>{
  if(index>=frames){parentPort.postMessage({done:true});parentPort.close();return;}
  const shape=bezierAt(settings,index++*1000/fps),key=JSON.stringify(shape);
  if(key!==lastKey){last=rasterizeBezier(shape.points,shape.feather,size,size);lastKey=key;}
  const data=last.slice();parentPort.postMessage({data},[data.buffer]);
});
