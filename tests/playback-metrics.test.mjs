import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaybackMetrics} from '../public/playback-metrics.js';
test('La medición conserva una ventana limitada y cuenta pérdidas de video',()=>{
  const m=new PlaybackMetrics(3);
  for(const dt of [10,20,40,16])m.frame(dt);
  const video={totalVideoFrames:10,droppedVideoFrames:1,getVideoPlaybackQuality(){return this;}};
  m.sampleVideos([video],0);video.totalVideoFrames=30;video.droppedVideoFrames=3;
  m.sampleVideos([video],250);m.sampleVideos([video],500);
  const s=m.stats();assert.equal(s.samples,3);assert.equal(s.p95Ms,40);assert.equal(s.longFrames,1);
  assert.equal(s.videoFrames,20);assert.equal(s.dropped,2);
  video.totalVideoFrames=1;video.droppedVideoFrames=0;m.sampleVideos([video],1000);
  assert.equal(m.stats().videoFrames,20);
  m.reset();assert.equal(m.stats(),null);
});
