'use strict';
// S4.4b — tạm dừng riêng một clip: trạng thái ở main/mixer.js.
const assert = require('assert');
const { Mixer, sameGridClip } = require('../main/mixer');
const cmds = [], m = new Mixer(c => cmds.push(c), () => 1);
const clip = id => ({ id, name: id, kind: 'video', path: '', url: 'http://127.0.0.1:1/' + id });
assert.strictEqual(m.holdClip('a', true), null);
m.doPreview(clip('a'));
assert.ok(m.holdClip('a', true)); assert.strictEqual(cmds.at(-1).target, 'preview'); assert.strictEqual(m.syncCmd().previewClip.held, true);
m.take(null); assert.ok(!m.programClip.held, 'lên sóng thì chạy lại'); assert.ok(!cmds.at(-1).clip.held);
m.holdClip('a', true); assert.strictEqual(cmds.at(-1).target, 'program'); assert.strictEqual(m.syncCmd().clip.held, true);
m.holdClip('a', false); assert.ok(!m.syncCmd().clip.held);
assert.strictEqual(m.holdClip('khac', true), null);
assert.ok(sameGridClip({ id: 'k1', type: 'fx' }, { id: 'fx:k1:abc' }));
assert.ok(!sameGridClip({ id: 'k1', type: 'local' }, { id: 'k2' }));
console.log('clip-hold-test OK');
