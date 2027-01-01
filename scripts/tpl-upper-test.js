'use strict';
// S7.4c (node) — lớp chữ «CHỮ HOA»: lưu trường upper chỉ khi bật (mẫu cũ không đổi), giữ nguyên chữ đã gõ.
const assert = require('assert');
const P = require('../renderer/tpl-props');
const l = { type: 'text', text: 'Minh & Lan' };
assert.strictEqual(P.setFlag(l, 'upper', true), true); assert.strictEqual(l.upper, true); assert.strictEqual(l.text, 'Minh & Lan');
assert.strictEqual(P.setFlag(l, 'upper', true), false, 'không đổi gì');
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'tpl.js'), 'utf8');
assert.ok(/l\.upper === true\) t\.style\.textTransform = 'uppercase'/.test(src));
const T = require('../main/templates');
const layers = v => T.sanitizeTemplate({ id: 't1', name: 'x', scenes: [{ layers: [{ type: 'text', text: 'a', upper: v }] }] });
const find = o => JSON.stringify(o);
assert.ok(find(layers(true)).includes('"upper":true')); assert.ok(!find(layers(false)).includes('upper')); assert.ok(!find(layers('yes')).includes('upper'));
console.log('tpl-upper-test OK');
