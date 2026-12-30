import test from 'node:test';
import assert from 'node:assert/strict';
import {copyAttributes,pasteAttributes,clipKinds,validClipboard,availableGroups} from '../public/clip-attributes.js';

test('Los atributos conservan instantáneas y adaptan las claves a la duración',()=>{
  const source={inMs:0,outMs:1000,speedPct:100,brightness:20,opacityPct:75,opacityKeyframes:[{timeMs:0,opacityPct:20},{timeMs:800,opacityPct:80,easing:'easeIn'}],
    keyframes:[{timeMs:500,scale:2,x:0,y:0}],fadeInMs:200,fadeOutMs:300};
  const clip=copyAttributes(source,['video','audio']);assert.equal(validClipboard(clip),true);
  source.opacityKeyframes[1].opacityPct=0;
  const target={inMs:0,outMs:500,speedPct:100,brightness:0,subjectLink:{sourceClipId:'other'}};
  const pasted=pasteAttributes(target,['video'],clip,['opacity','transform','fades']);
  assert.equal(pasted.opacityKeyframes[1].timeMs,400);assert.equal(pasted.opacityKeyframes[1].opacityPct,80);
  assert.equal(pasted.keyframes[0].timeMs,250);assert.equal(pasted.fadeInMs,100);assert.equal(pasted.fadeOutMs,150);
  assert.equal(pasted.brightness,0);assert.equal(pasted.subjectLink,undefined);assert.ok(target.subjectLink);
  assert.equal(pasteAttributes(target,['audio'],clip,['color']),null);
  assert.deepEqual(clipKinds({}, {kind:'audio'},{hasVideo:true,hasAudio:true}),['audio']);
  assert.ok(!availableGroups(['audio']).includes('color'));
  assert.throws(()=>pasteAttributes(target,['video'],clip,['unknown']));
  const invalid=structuredClone(clip);invalid.groups.opacity.extra=true;assert.equal(validClipboard(invalid),false);
});

test('La reducción de ruido se copia y los portapapeles anteriores siguen siendo válidos',()=>{
  const source={inMs:0,outMs:1000,noiseReduction:65};
  const copied=copyAttributes(source,['audio']);
  assert.equal(pasteAttributes({inMs:0,outMs:1000},['audio'],copied,['audio']).noiseReduction,65);
  delete copied.groups.audio.noiseReduction;
  assert.equal(validClipboard(copied),true);
  assert.equal(pasteAttributes({inMs:0,outMs:1000},['audio'],copied,['audio']).noiseReduction,0);
});
