'use strict';
// U10.6c (nối dây ở main) — lệnh brwToCell cho bảng Browser (Generators · Colors): chỉ SMIX, kiểm ô trước khi tạo clip, chỉ nhận mô tả ngắn đã kiểm,
// không đường từ điện thoại, không kênh preload mới, không đụng nhạc/Output. + lõi thật: nguồn fx/color vào lưới bằng ensureSrcs (dùng lại, không trùng).
const assert = require('assert'), fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const main = rd('main/main.js');
const i = main.indexOf('  brwToCell:'); assert.ok(i > 0, 'main có brwToCell');
const fn = main.slice(i, main.indexOf('  tabAdd:', i));
assert.ok(/settings\.uiMode !== 'SMIX'\) return \{ reason: 'NOMODE' \}/.test(fn), 'chỉ chạy ở SMIX');
assert.ok(fn.indexOf('kmix.cellCheck') > 0 && fn.indexOf('kmix.cellCheck') < fn.indexOf('clips.ensureSrcs'), 'kiểm ô TRƯỚC khi tạo clip (lớp khoá/ô sai không để lại clip thừa)');
assert.ok(/FXGEN\.get\(s\.id\)/.test(fn) && /\^#\[0-9a-fA-F\]\{6\}\$/.test(fn), 'kiểm id nền động có thật + mã màu #rrggbb');
assert.ok(/slice\(0, 12\)/.test(fn) && /slice\(0, chk\.room\)/.test(fn), 'trần 12 mục, không quá số ô nhận được');
assert.ok(/s\.kind === 'cam'/.test(fn) && /\{1,200\}/.test(fn), 'nhận camera: deviceId đúng dạng ≤ 200 ký tự');
assert.ok(!/ctl\.|mixer\.|screenApply|setScreen|tv\.|mediaLib\./.test(fn), 'không đụng nhạc/Output/kho thư viện');
for (const f of ['main/server.js', 'main/controller.js']) assert.ok(!/brwToCell/.test(rd(f)), 'điện thoại không có đường tới (' + f + ')');
assert.ok(!/brwToCell/.test(rd('main/preload.js')), 'không thêm kênh preload mới');
assert.ok(/brwToCell/.test(rd('renderer/kmixbrowser.js')) && /application\/x-sled-src/.test(rd('renderer/kmix.js')), 'giao diện gọi brwToCell; ô nhận kiểu kéo riêng');
// lõi thật
const { Clips } = require('../main/clips'), { Kmix } = require('../main/kmix'), FXGEN = require('../renderer/fx-gen');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const clips = new Clips(mem()), km = new Kmix(mem(), { clipHas: id => !!clips.find(id) });
const e1 = clips.ensureSrcs([{ type: 'fx', fxId: 'wave', name: 'Sóng màu' }, { type: 'color', hex: '#ff8800' }]);
assert.equal(e1.items.length, 2); assert.ok(e1.items.every(x => x.created));
const e3 = clips.ensureSrcs([{ type: 'cam', deviceId: 'abc123', label: 'Cam 1', name: 'Cam 1' }, { type: 'cam', deviceId: 'a b/c', name: 'bậy' }]);
assert.equal(e3.items.length, 1, 'camera hợp lệ vào lưới'); assert.equal(e3.skipped, 1, 'deviceId sai dạng bị bỏ'); assert.equal(clips.find(e3.items[0].clipId).clip.type, 'cam');
const e2 = clips.ensureSrcs([{ type: 'color', hex: '#FF8800' }, { type: 'fx', fxId: 'wave' }]);
assert.ok(e2.items.every(x => !x.created) && e2.items[0].clipId === e1.items[1].clipId && e2.items[1].clipId === e1.items[0].clipId, 'màu (không phân biệt hoa/thường) và nền động dùng lại clip cũ');
assert.equal(clips.find(e1.items[1].clipId).clip.name, 'Màu #ff8800'); assert.equal(clips.find(e1.items[1].clipId).clip.type, 'color');
const deck = km.get().deck, f = km.cellsFill(deck, 0, 1, [e1.items[0].clipId]); assert.deepEqual(f.placed.map(p => p.c), [1]);
assert.equal(km.cellCheck(deck, 99, 0).reason, 'RANGE'); assert.ok(FXGEN.get('wave') && !FXGEN.get('../x'));
console.log('browser-main-test (U10.6c): OK');
