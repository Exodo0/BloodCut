import {parentPort,workerData} from 'node:worker_threads';
import {hslAt,hslHald} from './public/hsl-automation.js';
const {settings,fps,frames}=workerData;let index=0;
parentPort.on('message',()=>{
  if(index>=frames){parentPort.postMessage({done:true});parentPort.close();return;}
  const data=hslHald(hslAt(settings,index++*1000/fps));
  parentPort.postMessage({data},[data.buffer]);
});
