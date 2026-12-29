import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWebVtt,parseWebVttDocument,formatWebVtt,validWebVttMetadata} from '../public/webvtt.js';

const source='\uFEFFWEBVTT\r\n\r\nNOTE comentario\r\nomitido\r\n\r\nintro\r\n00:01.250 --> 00:03.500 align:start position:20%\r\n<v Ana><b>Hola</b> &amp; adiós\r\nsegunda línea\r\n\r\n00:00:04.000 --> 00:00:05.000\r\n&lt;fin&gt;\r\n';
test('WebVTT conserva tiempos, texto, identificadores y marcas al exportar',()=>{
  const cues=parseWebVtt(source);
  assert.equal(cues.length,2);
  assert.equal(cues[0].text,'Hola & adiós\nsegunda línea');
  assert.equal(cues[0].startMs,1250);
  assert.equal(cues[0].webvtt.settings,'align:start position:20%');
  assert.deepEqual(parseWebVtt(formatWebVtt(cues)),cues);
  const edited={...cues[0],text:'Texto <nuevo> & claro'};
  const restored=parseWebVtt(formatWebVtt([edited]))[0];
  assert.equal(restored.text,edited.text);
  assert.equal(restored.webvtt.identifier,'intro');
  assert.ok(!restored.webvtt.raw.includes('<b>'));
  const doc=parseWebVttDocument('WEBVTT\n\nSTYLE\n::cue(.red) { color: red; }\n\nREGION\nid:main\n\n00:01.000 --> 00:02.000 region:main\n<c.red>Hola</c>\n');
  assert.equal(doc.blocks.length,2);
  assert.deepEqual(parseWebVttDocument(formatWebVtt(doc.cues,doc.blocks)),doc);
  const timed=parseWebVtt('WEBVTT\n\n00:01.000 --> 00:03.000\nUno <00:02.000>dos\n')[0];
  assert.match(formatWebVtt([{...timed,startMs:4000,endMs:8000}]),/<00:00:06\.000>/);
});
test('WebVTT rechaza tiempos inválidos y metadatos con separadores',()=>{
  for(const text of ['sin cabecera','WEBVTT\n\n00:61.000 --> 00:62.000\nHola','WEBVTT\n\n00:02.000 --> 00:01.000\nHola'])
    assert.throws(()=>parseWebVtt(text));
  assert.equal(validWebVttMetadata({identifier:'',settings:'',raw:'a\n\nb',text:'a'}),false);
});
