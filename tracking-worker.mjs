import {parentPort,workerData} from 'node:worker_threads';
import {trackSubject} from './public/subject-tracking.js';
try {
  const {frames,width,height,anchors}=workerData;
  const result=trackSubject(frames,width,height,anchors,p=>parentPort.postMessage({progress:p}));
  parentPort.postMessage({result});
} catch(error){parentPort.postMessage({error:error.message});}
