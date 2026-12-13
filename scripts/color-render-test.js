'use strict';
// U10.6b (logic) — clip màu đơn sắc đi từ lưới tới cửa sổ vẽ: mixer.colorClip / normClip (hex sạch, id ổn định, không file/URL/tiếng),
// không chiếm chỗ trong trần video của SMIX, cài đặt nguồn không đưa khung hình/tiếng cho màu, nối ở main.js / server.js.
const assert = require('assert'), fs = require('fs'), path = require('path');
const M = require('../main/mixer'), K = require('../main/kmix');
const core = require('../renderer/clipsrc-core');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : m[k]), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };

// 1) colorClip: dựng đúng, hex chuẩn hoá chữ thường
const g = { id: 'kcol001', name: 'Màu #ff8800', type: 'color', hex: '#FF8800' };
const lc = M.colorClip(g, g.name);
assert.ok(lc, 'colorClip dựng được');
assert.strictEqual(lc.kind, 'color'); assert.deepStrictEqual(lc.color, { hex: '#ff8800' });
assert.strictEqual(lc.url, ''); assert.strictEqual(lc.path, ''); assert.strictEqual(lc.audio, false); assert.strictEqual(lc.loop, true);
assert.strictEqual(lc.id, 'col:kcol001:ff8800', 'id = col:<id ô>:<6 số hex>');
assert.notStrictEqual(M.colorClip({ ...g, hex: '#000000' }).id, lc.id, 'đổi màu → id đổi');
assert.strictEqual(M.colorClip({ ...g }).id, lc.id, 'cùng màu → cùng id');
assert.deepStrictEqual(M.normClip(lc), lc, 'qua normClip vẫn nguyên');

// 2) giá trị lạ → null (R4), không ném lỗi
for (const hex of [undefined, '', 'red', '#fff', '#12345g', 'url(x)', '#ff8800;background:url(//evil)', 5, null]) assert.strictEqual(M.colorClip({ ...g, hex }), null, String(hex));
assert.strictEqual(M.colorClip(null), null); assert.strictEqual(M.colorClip({ id: 'k1' }), null);
assert.strictEqual(M.normClip({ id: 'col:x:1', kind: 'color' }), null);
assert.strictEqual(M.normClip({ id: 'col:x:1', kind: 'color', color: { hex: '"><img src=x>' } }), null);
assert.strictEqual(M.normClip({ id: 'col:x:1', kind: 'color', color: 'red' }), null);
assert.strictEqual(M.normClip({ ...lc, id: 'x'.repeat(90) }), null, 'id quá dài bị loại');

// 3) cửa sổ gửi lên không đưa được url/đường dẫn/tiếng/trim vào clip màu; vùng LED được giữ
const nz = M.normClip({ ...lc, url: 'http://evil/x', path: 'C:\\x.mp4', audio: true, loop: false, zoneId: 'z1', trim: { in: 3, out: 9 } });
assert.strictEqual(nz.url, ''); assert.strictEqual(nz.path, ''); assert.strictEqual(nz.audio, false); assert.strictEqual(nz.loop, true);
assert.strictEqual(nz.zoneId, 'z1'); assert.ok(!('trim' in nz), 'màu không có điểm vào/ra');
const deps = { isAbs: p => path.isAbsolute(p), kindOf: () => null, isFile: () => true, urlFor: () => 'http://127.0.0.1:1/x' };
assert.strictEqual(M.prepClip({ id: 'kcol', kind: 'color', color: { hex: '#ff0000' }, path: '' }, deps), null, 'prepClip không nhận màu từ giao diện');

// 4) SMIX: màu KHÔNG tính vào trần số video
const CL = { c1: M.colorClip({ id: 'kc1', name: 'Đỏ', hex: '#ff0000' }, 'Đỏ'), v1: { id: 'v1', kind: 'video', url: 'http://127.0.0.1/v1' } };
const km = new K.Kmix(mem(), { clipHas: id => id in CL }), deck = km.get().deck;
km.cellSet(deck, 0, 0, 'c1'); km.cellSet(deck, 1, 0, 'v1'); km.runCol(0); km.setMaxVideos(1);
const p = km.plan(id => CL[id] || null, true);
assert.strictEqual(p.layers[0].clip.kind, 'color'); assert.strictEqual(p.layers[0].state, 'play');
assert.strictEqual(p.layers[1].state, 'play', 'màu không giữ chỗ video: video vẫn chạy khi trần = 1');

// 5) cài đặt nguồn: màu không có khung hình/tiếng/cắt/tách phông, vẫn có phím tắt + phát kèm
const f = core.fieldsFor({ type: 'color' });
assert.deepStrictEqual([f.fit, f.vol, f.loop, f.audio, f.key, f.trim, f.comp], [false, false, false, false, false, false, true]);

// 6) nối ở main.js / server.js / giao diện (không chạy được Electron ở test node → kiểm mã nguồn)
assert.ok(/colorClip/.test(src('main/main.js')) && /c\.type === 'color' \? colorLedClip\(c\)/.test(src('main/main.js')), 'main.js: gridLedClip dựng clip màu');
assert.ok(/f\.clip\.type === 'color'/.test(src('main/main.js')), 'main.js: clipPlayable nhận màu');
assert.ok((src('main/server.js').match(/'color'/g) || []).length >= 3, 'server.js: điện thoại thấy/bấm được clip màu + nhận ra ô đang lên sóng');
assert.ok(/isColor/.test(src('renderer/mixer.js')) && /mx-color/.test(src('renderer/mixer.js')), 'renderer/mixer.js: lớp màu');
assert.ok(/col:' \+ c\.id/.test(src('renderer/dashboard.js')), 'dashboard.js: nhận ra ô màu đang lên sóng theo id mixer');
console.log('color-render-test: OK');
