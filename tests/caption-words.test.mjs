import test from 'node:test';
import assert from 'node:assert/strict';
import {captionWords,captionWordParts,makeWordHighlight,scaleWordHighlight,validWordHighlight,wordColorAt} from '../public/caption-words.js';
import {captionWordsAss} from '../caption-words-ass.mjs';

test('Los tiempos por palabra conservan texto, validación y proporción',()=>{
  const text='Hola  mundo\nrojo',h=makeWordHighlight(text,3000,{mode:'progressive'});
  assert.deepEqual(captionWords(text),['Hola','mundo','rojo']);
  assert.equal(captionWordParts(text).map(p=>p.text).join(''),text);
  assert.ok(validWordHighlight(h,text,3000));
  assert.equal(wordColorAt(h,0,1000),h.color);
  assert.equal(wordColorAt(h,2,1000),h.baseColor);
  const scaled=scaleWordHighlight(h,text,3000,1500);
  assert.ok(validWordHighlight(scaled,text,1500));
  assert.equal(scaled.words.at(-1).endMs,1500);
  assert.equal(scaleWordHighlight(h,text,3000,2),null);
  assert.equal(makeWordHighlight('{mal} texto',1000),null);
  assert.equal(validWordHighlight({...h,words:[{startMs:0,endMs:3001},...h.words.slice(1)]},text,3000),false);
  const active={...h,mode:'active'};
  assert.equal(wordColorAt(active,0,h.words[0].endMs),h.baseColor);
});

test('El archivo ASS conserva intervalos y genera eventos de movimiento',()=>{
  const text='UNO DOS',wordHighlight=makeWordHighlight(text,2000);
  const c={id:'c',text,startMs:100,endMs:2100,wordHighlight};
  const ass=captionWordsAss([c],{width:640,height:360,fps:30,bottoms:new Map()});
  assert.match(ass,/Dialogue: 1,0:00:00.10,0:00:01.10/);
  assert.match(ass,/\\1c&H5d66ff&/i);
  assert.match(ass,/IBM Plex Sans/);
  const motion={enter:{type:'fade',durationMs:500,easing:'linear'},exit:{type:'none',durationMs:500,easing:'linear'}};
  const animated=captionWordsAss([{...c,motion}],{width:640,height:360,fps:30,bottoms:new Map()});
  assert.ok(animated.length>ass.length);
});
