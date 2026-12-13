'use strict';
// U8.2 — logic thuần của hộp «Cài đặt nguồn» (renderer/clipsrc-core.js): nhãn loại, ô nào hiện theo loại, kiểu gửi khi bấm ô / phím tắt, 7 màu nhóm.
const assert = require('assert');
const K = require('../renderer/clipsrc-core');
const { sanitizeClip } = require('../main/clips');
const FIT = require('../main/clipfx');

assert.deepEqual(['local', 'image', 'fx', 'tpl', 'lạ', undefined].map(t => K.typeLabel({ type: t })), ['Video', 'Ảnh', 'Nền động', 'Template', 'Video', 'Video']);
assert.equal(K.typeLabel(null), 'Video');
assert.equal(K.typeLabel({ type: 'cam' }), 'Camera', 'U10.5c-2: nhãn loại camera');
assert.deepEqual(K.fieldsFor({ type: 'cam' }), { fit: true, vol: false, loop: false, audio: false, key: true, trim: false, comp: true }, 'U10.5c-2: camera không tiếng/lặp/cắt đoạn');
assert.equal(K.TAGS.length, 7, '7 màu nhóm'); assert.deepEqual(K.TAGS.map(t => t.n), [1, 2, 3, 4, 5, 6, 7]);
assert.equal(new Set(K.TAGS.map(t => t.color)).size, 7, 'màu không trùng'); assert.ok(K.TAGS.every(t => /^#[0-9a-f]{6}$/.test(t.color) && t.name));
assert.equal(K.tagColor(0), ''); assert.equal(K.tagColor(8), ''); assert.equal(K.tagColor('x'), ''); assert.equal(K.tagColor(3), K.TAGS[2].color);

// tuỳ chọn khớp với main/clipfx.js (không lệch khoá)
assert.deepEqual(K.ONCLICK_OPTIONS.map(o => o[0]), FIT.ONCLICKS, 'kiểu bấm khớp main'); assert.deepEqual(K.FIT_OPTIONS.map(o => o[0]), FIT.FITS, 'khung hình khớp main');
assert.ok([...K.ONCLICK_OPTIONS, ...K.FIT_OPTIONS].every(o => typeof o[1] === 'string' && o[1].length > 2), 'có nhãn tiếng Việt');

// ô nào có nghĩa với loại nào
assert.deepEqual(K.fieldsFor({ type: 'local' }), { fit: true, vol: true, loop: true, audio: true, key: true, trim: true, comp: true });
assert.deepEqual(K.fieldsFor({ type: 'image' }), { fit: true, vol: false, loop: false, audio: false, key: true, trim: false, comp: true });
assert.deepEqual(K.fieldsFor({ type: 'fx' }), { fit: false, vol: false, loop: false, audio: false, key: false, trim: false, comp: true });
assert.deepEqual(K.fieldsFor({ type: 'tpl' }), { fit: false, vol: false, loop: false, audio: false, key: false, trim: false, comp: true });
assert.deepEqual(K.fieldsFor(null), { fit: true, vol: true, loop: true, audio: true, key: true, trim: true, comp: true }, 'không rõ loại -> như video (an toàn)');

// bấm chuột: mặc định = soi trước (như cũ); phím tắt: mặc định = GO (như cũ, R2), chỉ đổi khi chọn Lên LED / Cut
const cases = [[undefined, 'preview', 'take'], ['preview', 'preview', 'take'], ['live', 'live', 'live'], ['cut', 'cut', 'cut'], ['lạ', 'preview', 'take']];
for (const [oc, mouse, key] of cases) { assert.equal(K.clickHow({ onClick: oc }), mouse, 'chuột ' + oc); assert.equal(K.keyHow({ onClick: oc }), key, 'phím ' + oc); }
assert.equal(K.clickHow(null), 'preview'); assert.equal(K.keyHow(null), 'take');
// clip cũ qua sanitizeClip (không có onClick) vẫn đi đường cũ
const old = sanitizeClip({ id: 'kold12', type: 'fx', fxId: 'wave', name: 'a' });
assert.equal(old.onClick, undefined); assert.equal(K.clickHow(old), 'preview'); assert.equal(K.keyHow(old), 'take');
// mọi kiểu gửi đều là kiểu main hiểu
const main = require('fs').readFileSync(require('path').join(__dirname, '..', 'main', 'main.js'), 'utf8');
for (const how of ['cut', 'preview', 'live']) assert.ok(main.includes("how === '" + how + "'"), "main.clipTake hiểu '" + how + "'");
assert.equal(K.volText(100), '100%'); assert.equal(K.volText(40.4), '40%'); assert.equal(K.volText('x'), '100%'); assert.equal(K.volText(500), '100%'); assert.equal(K.volText(-3), '0%');
console.log('clipsrc-core-test OK');
