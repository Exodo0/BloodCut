import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const asset=name=>new URL('../assets/'+name,import.meta.url);
function pngSize(b) {
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  return [b.readUInt32BE(16),b.readUInt32BE(20)];
}
test('La luna de sangre está disponible para README, web y Windows',async()=>{
  const hero=await readFile(asset('blood-moon-hero.png'));
  const [w,h]=pngSize(hero);assert.ok(w>h&&h>=800);
  assert.deepEqual(pngSize(await readFile(asset('bloodcut-icon.png'))),[512,512]);
  const ico=await readFile(asset('bloodcut.ico'));
  assert.equal(ico.readUInt16LE(0),0);assert.equal(ico.readUInt16LE(2),1);
  assert.ok(ico.readUInt16LE(4)>=6);
  const readme=await readFile(new URL('../README.md',import.meta.url),'utf8');
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  assert.ok(readme.includes('assets/blood-moon-hero.png'));
  assert.ok(html.includes('/assets/bloodcut-icon.png'));
});
