import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultTrackAudio,validTrackAudio,trackAudio,hasTrackSolo,trackAudible,trackGain,trackPanFilters} from '../public/track-audio.js';

test('Mezcla de pistas valida ganancia, panorama y solo',()=>{
  const a={id:'a',audio:{gainDb:-6,pan:50,solo:true}},b={id:'b'};
  assert.ok(validTrackAudio(defaultTrackAudio()));assert.equal(validTrackAudio({...a.audio,pan:101}),false);
  assert.equal(validTrackAudio({...a.audio,extra:1}),false);
  assert.deepEqual(trackAudio(b),defaultTrackAudio());assert.equal(hasTrackSolo([a,b]),true);
  assert.equal(trackAudible(a,true),true);assert.equal(trackAudible(b,true),false);
  assert.equal(trackAudible({...a,muted:true},true),false);assert.equal(trackAudible({...a,hidden:true},true),false);
  assert.ok(Math.abs(trackGain(a)-.501187)<.00001);assert.match(trackPanFilters(a),/pan=stereo/);
  assert.equal(trackPanFilters(b),'');
});
