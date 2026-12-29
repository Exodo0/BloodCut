import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAudioMix,validAudioMix,audioMixFilters,eqPresets} from '../public/audio-mix.js';
test('Mezcla de audio valida bandas, panorama y compresión',()=>{
  const mix=defaultAudioMix();assert.ok(validAudioMix(mix));assert.equal(audioMixFilters(mix),'');
  mix.eq=[...eqPresets.voice.eq];mix.pan=-50;mix.compressor.ratio=4;
  assert.ok(validAudioMix(mix));const filters=audioMixFilters(mix);
  assert.match(filters,/equalizer=f=80/);assert.match(filters,/acompressor=/);assert.match(filters,/pan=stereo/);
  assert.equal(validAudioMix({...mix,eq:[19,0,0,0,0]}),false);
  assert.equal(validAudioMix({...mix,pan:101}),false);
  assert.equal(validAudioMix({...mix,compressor:{...mix.compressor,ratio:0}}),false);
});
