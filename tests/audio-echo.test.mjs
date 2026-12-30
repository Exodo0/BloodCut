import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAudioEcho,validAudioEcho,echoTaps,appendEchoFilters} from '../public/audio-echo.js';
import {clipDefaults,validSettings} from '../public/editing.js';
import {copyAttributes,pasteAttributes} from '../public/clip-attributes.js';

test('El eco valida parámetros y conserva sus ganancias al copiar atributos',()=>{
  const echo={delayMs:100,repeats:2,decay:50,wet:60};
  assert.equal(validAudioEcho(echo),true);assert.equal(validAudioEcho({...echo,delayMs:0}),false);
  assert.equal(validAudioEcho({...echo,extra:1}),false);assert.deepEqual(echoTaps(defaultAudioEcho()),{dry:1,taps:[]});
  const taps=echoTaps(echo);assert.equal(taps.dry,.4);assert.deepEqual(taps.taps.map(t=>t.delayMs),[100,200]);
  assert.ok(Math.abs(taps.taps[0].gain-.4)<1e-9&&Math.abs(taps.taps[1].gain-.2)<1e-9);
  const filters=[];assert.equal(appendEchoFilters(filters,'[0:a]anull',echo,0,1000),'[echo0out]anull');
  assert.ok(filters.some(f=>f.includes('adelay=200:all=1')));
  const clip={inMs:0,outMs:1000,audioEcho:echo},copy=copyAttributes(clip,['audio']);
  const pasted=pasteAttributes({inMs:0,outMs:1000},['audio'],copy,['audio']);
  assert.deepEqual(pasted.audioEcho,echo);assert.equal(validSettings(clipDefaults(clip),1000),true);
});
