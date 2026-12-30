import test from 'node:test';
import assert from 'node:assert/strict';
import {videoRates} from '../public/export-settings.js';
import {validTimebase,frameToMs,frameAtMs,stepFrame,snapFrame,formatTimecode,parseTimecode} from '../public/project-timebase.js';

test('Bases de tiempo conservan fotogramas y código a frecuencias enteras y fraccionarias',()=>{
  for(const fps of videoRates)for(const frame of [0,1,2,23,24,29,30,1000,17982,107892,215784]) {
    const ms=frameToMs(frame,fps);assert.equal(frameAtMs(ms,fps),frame);
    const tc=formatTimecode(ms,fps);assert.equal(parseTimecode(tc,fps),ms);
    assert.equal(stepFrame(ms,1,fps),frameToMs(frame+1,fps));
    assert.equal(stepFrame(ms,-1,fps),frameToMs(Math.max(0,frame-1),fps));
  }
  assert.equal(snapFrame(44,25),40);assert.equal(stepFrame(45,-1,25),40);assert.equal(stepFrame(45,1,25),80);
  assert.equal(formatTimecode(39,25),'00:00:00:00');
  assert.equal(validTimebase(25,'drop'),false);
});
test('Drop-frame omite números al minuto y conserva los minutos décimos',()=>{
  for(const [fps,drop,minute,ten,hour] of [[29.97,2,1800,17982,107892],[59.94,4,3600,35964,215784]]) {
    assert.equal(formatTimecode(frameToMs(minute,fps),fps,'drop'),'00:01:00;0'+drop);
    assert.equal(formatTimecode(frameToMs(ten,fps),fps,'drop'),'00:10:00;00');
    assert.equal(formatTimecode(frameToMs(hour,fps),fps,'drop'),'01:00:00;00');
    for(const f of [minute-1,minute,minute+1,ten-1,ten,hour]) {
      const ms=frameToMs(f,fps);assert.equal(parseTimecode(formatTimecode(ms,fps,'drop'),fps,'drop'),ms);
    }
    assert.throws(()=>parseTimecode('00:01:00;00',fps,'drop'));
    assert.throws(()=>parseTimecode('00:01:00:02',fps,'drop'));
  }
});
