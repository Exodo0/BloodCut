import test from 'node:test';
import assert from 'node:assert/strict';
import {shortcutFromEvent,validShortcut,shortcutLabel,loadShortcuts} from '../public/shortcuts.js';
test('Atajos normalizan modificadores y validan configuraciones',()=>{
  assert.equal(shortcutFromEvent({code:'KeyZ',ctrlKey:true,shiftKey:true}),'Mod+Shift+KeyZ');
  assert.equal(shortcutFromEvent({code:'ControlLeft',ctrlKey:true}),null);
  assert.equal(shortcutFromEvent({code:'KeyA',isComposing:true}),null);
  assert.equal(validShortcut('Alt+F4'),false);assert.equal(validShortcut('Shift+Mod+KeyA'),false);
  assert.equal(validShortcut('Mod+Alt+KeyA'),true);assert.equal(shortcutLabel('Mod+Shift+KeyZ'),'Ctrl + Mayús + Z');
  assert.equal(loadShortcuts({split:'KeyX'}).split,'KeyX');
  assert.equal(loadShortcuts({split:'KeyM'}).split,'KeyM');assert.equal(loadShortcuts({split:'KeyM'})['marker-add'],'');
  assert.equal(loadShortcuts({split:'invalid'}).split,'KeyS');assert.equal(loadShortcuts({split:''}).split,'');
});
