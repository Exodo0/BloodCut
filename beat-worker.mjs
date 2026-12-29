import {parentPort,workerData} from 'node:worker_threads';
import {detectBeats} from './beat-detection.mjs';
let child;
parentPort.on('message',m=>{if(m==='cancel')child?.kill();});
try {
  const result=await detectBeats({...workerData,onChild:c=>child=c,onProgress:progress=>parentPort.postMessage({progress})});
  parentPort.postMessage({result});
} catch(e){parentPort.postMessage({error:e.message});}
parentPort.close();
