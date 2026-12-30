import {parentPort,workerData} from 'node:worker_threads';
import {hslAt,hslHald} from './public/hsl-automation.js';
import {curveHald} from './public/curve-automation.js';
const {settings,fps,frames,kind}=workerData;let index=0;
parentPort.on('message',()=>{
  if(index>=frames){parentPort.postMessage({done:true});parentPort.close();return;}
  const t=index++*1000/fps,data=kind==='curves'?curveHald(settings,t):hslHald(hslAt(settings,t));
  parentPort.postMessage({data},[data.buffer]);
});
