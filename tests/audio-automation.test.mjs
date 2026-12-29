import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAudioMix} from '../public/audio-mix.js';
import {audioMixAt,validAudioMixKeys,sliceAudioMixKeys,audioMixCommands,panExpression} from '../public/audio-automation.js';

test('Automatización de mezcla conserva curvas al dividir y genera comandos de EQ',()=>{
  const clip={audioMix:defaultAudioMix(),audioMixKeys:[
    {timeMs:0,pan:-100,eq:[0,0,0,0,0],easing:'easeInOut'},
    {timeMs:1000,pan:100,eq:[12,0,-6,0,3]}]};
  assert.equal(validAudioMixKeys(clip.audioMixKeys,1000),true);
  assert.equal(validAudioMixKeys([{...clip.audioMixKeys[0],pan:101}],1000),false);
  const cut={...clip,audioMixKeys:sliceAudioMixKeys(clip,250,750)};
  assert.equal(validAudioMixKeys(cut.audioMixKeys,500),true);
  for(const t of [0,100,250,500]) {
    const a=audioMixAt(clip.audioMix,clip.audioMixKeys,t+250),b=audioMixAt(cut.audioMix,cut.audioMixKeys,t);
    assert.ok(Math.abs(a.pan-b.pan)<1e-8);
    a.eq.forEach((v,i)=>assert.ok(Math.abs(v-b.eq[i])<1e-8));
  }
  assert.ok(panExpression(clip.audioMixKeys).includes('lt(t,'));
  assert.ok(audioMixCommands(clip.audioMix,clip.audioMixKeys).includes('equalizer@eq0 g 12'));
});
