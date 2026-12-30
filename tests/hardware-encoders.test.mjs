import test from 'node:test';
import assert from 'node:assert/strict';
import {hardwareCandidates,createHardwareProbe} from '../hardware-encoders.mjs';
import {validEncoding,videoEncoderArgs,validExportPreset,exportPresets} from '../public/export-settings.js';

test('Hardware se prueba por códec y se descartan dispositivos que fallan',async()=>{
  const list=' V....D h264_nvenc test\n V....D h264_qsv test\n V....D hevc_amf test\n V....D libx264 test';
  assert.deepEqual(hardwareCandidates(list,'h264'),['h264_nvenc','h264_qsv']);
  assert.throws(()=>hardwareCandidates(list,'bad'));
  const calls=[];const probe=createHardwareProbe({list:async()=>list,run:async args=>{
    calls.push(args);if(args.includes('h264_nvenc'))throw Error('Sin dispositivo');
  }});
  assert.deepEqual(await probe('h264'),['h264_qsv']);
  assert.deepEqual(await probe('h264'),['h264_qsv']);assert.equal(calls.length,2);
  assert.ok(calls[0].includes('null'));assert.ok(!calls[0].includes('-movflags'));
  assert.deepEqual(await probe('av1'),[]);
});

test('Las opciones de hardware validan modos y generan argumentos por fabricante',()=>{
  assert.ok(validEncoding({encoderMode:'auto'}));assert.ok(validEncoding({encoderMode:'hardware'}));
  assert.equal(validEncoding({format:'gif',encoderMode:'hardware'}),false);
  assert.equal(validEncoding({encoderMode:'bad'}),false);
  for(const encoder of ['h264_nvenc','h264_qsv','h264_amf']) {
    const args=videoEncoderArgs('h264',encoder,'high',12000);
    assert.ok(args.includes(encoder));assert.ok(args.includes('12000k'));assert.ok(args.includes('nv12'));
  }
  assert.ok(validExportPreset({...exportPresets[0],encoderMode:'auto'}));
});
