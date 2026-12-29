import test from 'node:test';
import assert from 'node:assert/strict';
import {videoRates,frameRateExpression,validEncoding,availableVideoEncoders,videoEncoderArgs,
  exportPresets,validExportPreset,estimatedMegabytes} from '../public/export-settings.js';

test('Las frecuencias fraccionarias usan la razón exacta de FFmpeg',()=>{
  assert.equal(frameRateExpression(23.976),'24000/1001');
  assert.equal(frameRateExpression(29.97),'30000/1001');
  assert.equal(frameRateExpression(59.94),'60000/1001');
  assert.equal(frameRateExpression(25),'25');assert.ok(videoRates.includes(50));
});
test('Códecs, tasas y preajustes se validan antes de exportar',()=>{
  const enc=availableVideoEncoders(' V....D libx264 video\n V....D libx265 video\n V..... libsvtav1 video');
  assert.deepEqual(enc,{h264:'libx264',hevc:'libx265',av1:'libsvtav1'});
  assert.ok(exportPresets.every(validExportPreset));
  assert.equal(validEncoding({format:'mov',codec:'av1'}),false);
  assert.equal(validEncoding({format:'mp4',videoKbps:99}),false);
  assert.equal(validEncoding({format:'wav',audioKbps:128}),false);
  assert.ok(videoEncoderArgs('hevc','libx265','high',12000).includes('12000k'));
  assert.equal(estimatedMegabytes(60000,12000,200),91.5);
  assert.equal(estimatedMegabytes(60000,0),null);
});
