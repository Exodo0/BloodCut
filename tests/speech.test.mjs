import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createSpeechService,validSpeechRequest} from '../speech.mjs';

test('Validación de narración local',()=>{
  const r={text:'Hola, mundo',voice:'Voz',rate:0,volume:100};
  assert.equal(validSpeechRequest(r),true);
  for(const change of [{text:' '},{text:'x'.repeat(2001)},{rate:11},{volume:-1},{voice:''}])
    assert.equal(validSpeechRequest({...r,...change}),false);
});
test('Windows sintetiza texto Unicode en WAV sin ejecutar texto como código',
  {skip:process.platform!=='win32',timeout:120000},async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bloodcut-speech-'));
  try {
    const speech=createSpeechService(dir),voices=await speech.voices();
    if(!voices.length){t.skip('No hay voces instaladas');return;}
    const voice=voices.find(v=>v.culture.startsWith('es'))||voices[0];
    const p=await speech.preview({text:'¡Hola! Esta es una narración. $(Write-Output prueba)',voice:voice.name,rate:1,volume:80});
    const wav=await fs.readFile(speech.file(p.id));
    assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,12),'WAVE');
    assert.ok(wav.length>1000);assert.equal(speech.file('../escape'),null);
    await assert.rejects(()=>speech.preview({text:'Hola',voice:'Voz inexistente',rate:0,volume:100}));
  }finally{await fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
});
