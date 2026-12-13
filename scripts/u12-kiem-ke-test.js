'use strict';
// U12.1 (node) — bản kiểm kê docs/u12-kiem-ke.md khớp mã thật ở các mục ✅: số mẫu/nhóm, nút trình soạn, font, giới hạn, hàm main.
// (Chỉ khẳng định cái ĐÃ CÓ; mục ❌ không bị khoá để các bước U12.2+ thêm vào không làm test đỏ.)
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const doc = R('docs/u12-kiem-ke.md'), html = R('renderer/tpl-editor.html'), main = R('main/main.js');
const T = require('../main/templates');
const dir = path.join(__dirname, '..', 'renderer', 'templates'), idx = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).templates;
const G = require('./tpl-gen'), genIds = new Set([...G.TRIAL, ...Object.values(G.LOTS).flat()].map(r => [r.occasion, r.layout, r.palette, r.motif].join('-')));   // 12 mẫu thử + các lô (U12.6…)
// U12.5: bản kiểm kê U12.1 mô tả 11 mẫu viết tay; mẫu do bộ sinh (tpl-gen.js) thêm sau không tính vào đây (có test riêng: tpl-gen-test)
const tpls = idx.map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter(t => !genIds.has(t.id));
assert.equal(idx.length, 11 + genIds.size, 'index = 11 mẫu viết tay + mẫu do bộ sinh'); assert.equal(tpls.length, 11); assert.ok(doc.includes('**11 mẫu, mỗi nhóm 1 mẫu**'));
assert.deepEqual(fs.readdirSync(dir).filter(f => f !== 'index.json').sort(), idx.slice().sort(), 'index.json khớp thư mục');
for (const t of tpls) { assert.ok(doc.includes('`' + t.id + '`'), 'kiểm kê thiếu mẫu ' + t.id); assert.ok(doc.includes(t.group), 'kiểm kê thiếu nhóm ' + t.group); }
const types = {}; for (const t of tpls) for (const s of t.scenes) for (const l of s.layers) types[l.type] = (types[l.type] || 0) + 1;
assert.deepEqual(Object.keys(types).sort(), ['shape', 'text'].sort(), 'lớp ảnh đã có → cập nhật kiểm kê'); assert.ok(doc.includes('`text` (' + types.text + ' lớp)') && doc.includes('(' + types.shape + ' lớp'));
assert.ok(doc.includes('**8 họ**'), 'bản kiểm kê U12.1 ghi 8 họ ban đầu (từ U12.3 đã tăng thêm, xem fonts-test)'); assert.ok(T.FONTS.length >= 8);
for (const f of T.FONTS) { if (T.FONTS.indexOf(f) < 8) assert.ok(doc.includes(f), 'kiểm kê thiếu font ' + f); assert.ok(fs.existsSync(path.join(__dirname, '..', 'renderer', 'fonts', 'OFL-' + f + '.txt')), 'thiếu OFL-' + f); }
for (const id of ['hUndo', 'hRedo', 'hSave', 'hSaveAs', 'hDel', 'viewFilled', 'sAdd', 'sDup', 'sDel', 'sLeft', 'sRight', 'sSec', 'sPlay', 'sPng', 'sPrev', 'sLed', 'sStandby', 'lUp', 'lDown', 'lDup', 'lDel']) { assert.ok(html.includes('id="' + id + '"'), 'trình soạn thiếu nút ' + id); }
for (const k of ['tplUserSave', 'tplUserRemove', 'tplExportPng', 'tplToPreview', 'tplToLed', 'tplToStandby']) assert.ok(main.includes(k + ':'), 'main thiếu ' + k);
assert.ok(T.OVERLAYS.length === 5 && T.SHAPES.length === 5);
assert.ok(fs.existsSync(path.join(__dirname, '..', 'main', 'lunar.js')));
for (const k of ['MAX_USER', 'MAX_SCENES', 'MAX_LAYERS']) assert.ok(R('main/templates.js').includes(k));
for (const h of ['## 1.', '## 2.', '## 3.', '## 4.', '## 5.', '## 6.', '✅', '❌', '◐', 'U12.2b']) assert.ok(doc.includes(h), 'kiểm kê thiếu ' + h);
console.log('u12-kiem-ke-test (U12.1): OK — 11 mẫu/11 nhóm, 8 họ font ban đầu (U12.1), nút trình soạn, hàm main khớp bản kiểm kê');
