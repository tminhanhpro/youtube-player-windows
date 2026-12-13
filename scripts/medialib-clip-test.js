'use strict';
// U10.2c-3a (node) — kéo mục thư viện vào lưới: MediaLibCtl.clipSrcs (đổi id mục -> nguồn clip, bỏ mục mất/không dùng được/lạ) + Clips.clipFillSrcs (ô đầu + ô trống kế tiếp, vòng lại, hết chỗ, sai nguồn)
// và clipFill cũ vẫn chạy như trước (đã tách chung). Kho thư viện KHÔNG bị ghi khi kéo.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { MediaLibCtl, KEY } = require('../main/medialibctl');
const { Clips, SLOTS } = require('../main/clips');

const mem = () => { const d = {}; return { d, get: (k, def) => (d[k] === undefined ? def : d[k]), set: (k, v) => { d[k] = JSON.parse(JSON.stringify(v)); } }; };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mlclip-'));
const mk = n => { const f = path.join(root, n); fs.writeFileSync(f, 'x'); return f; };
const v1 = mk('Nền Cưới.mp4'), v2 = mk('Pháo hoa.webm'), im = mk('logo.png'), gone = mk('mat.mp4');
let seq = 0; const newId = k => (k === 'group' ? 'g' : 'm') + 'ID' + String(++seq).padStart(4, '0');
const st = mem(), ml = new MediaLibCtl(st, { newId, hasTpl: id => id === 'tplOK', hasFx: id => id === 'fxOK' });

const r0 = ml.addPaths([v1, v2, im, gone]); assert.strictEqual(r0.added, 4);
const idOf = f => ml.view({ q: path.basename(f, path.extname(f)) }).items[0].id;
const [i1, i2, iim, igone] = [v1, v2, im, gone].map(idOf);
assert.strictEqual(ml.addSpec({ type: 'fx', fxId: 'fxOK', name: 'Nền động' }).reason, null);
assert.strictEqual(ml.addSpec({ type: 'fx', fxId: 'fxLOST', name: 'Hiệu ứng cũ' }).reason, null);
assert.strictEqual(ml.addSpec({ type: 'tpl', tplId: 'tplOK', name: 'Mẫu cưới' }).reason, null);
assert.strictEqual(ml.addSpec({ type: 'color', color: '#ff8800', name: 'Cam' }).reason, null);
const byName = n => ml.view({ q: n }).items[0].id;
const ifx = byName('Nền động'), ifxLost = byName('Hiệu ứng cũ'), itpl = byName('Mẫu cưới'), icolor = byName('Cam');
fs.unlinkSync(gone);   // mục «mat» mất file

// ---- clipSrcs
let s = ml.clipSrcs([i1, iim, ifx, itpl]);
assert.deepStrictEqual(s.srcs.map(x => x.type), ['local', 'image', 'fx', 'tpl'], 'video→local, hình→image, nền động→fx, mẫu→tpl');
assert.strictEqual(s.srcs[0].file, v1); assert.strictEqual(s.srcs[0].name, 'Nền Cưới'); assert.strictEqual(s.srcs[2].fxId, 'fxOK'); assert.strictEqual(s.srcs[3].tplId, 'tplOK');
assert.deepStrictEqual([s.missing, s.unsupported, s.unknown], [0, 0, 0]);
s = ml.clipSrcs([igone, ifxLost, icolor, 'khong-co', i2, i2]);
assert.deepStrictEqual(s.srcs.map(x => x.file), [v2], 'chỉ mục dùng được; id lặp chỉ tính một lần');
assert.strictEqual(s.missing, 2, 'file mất + hiệu ứng mất'); assert.strictEqual(s.unsupported, 1, 'màu đơn sắc chưa vào lưới được'); assert.strictEqual(s.unknown, 1);
assert.deepStrictEqual(ml.clipSrcs(null), { srcs: [], missing: 0, unsupported: 0, unknown: 0 }); assert.doesNotThrow(() => ml.clipSrcs([1, {}, [], undefined]));
assert.strictEqual(ml.clipSrcs(Array.from({ length: 30 }, () => i1).concat(Array.from({ length: 30 }, (_, k) => 'x' + k))).srcs.length, 1);
const many = []; for (let k = 0; k < 20; k++) many.push(mk('v' + k + '.mp4'));
ml.addPaths(many); const ids20 = ml.view({ q: 'v', limit: 100 }).items.filter(x => /^v\d+$/.test(x.name)).map(x => x.id); assert.strictEqual(ids20.length, 20);
assert.strictEqual(ml.clipSrcs(ids20).srcs.length, 12, 'tối đa 12 mục một lần');

// ---- clipFillSrcs
const cst = mem(), cl = new Clips(cst), T = cl.list().tabs[0].id;
const before = JSON.stringify(st.d[KEY]);
let r = cl.clipFillSrcs(T, 2, ml.clipSrcs([i1, iim, ifx]).srcs);
assert.strictEqual(r.reason, null); assert.deepStrictEqual(r.added.map(a => a.index), [2, 3, 4], 'ô đầu = ô thả, sau đó ô trống kế tiếp');
assert.deepStrictEqual(r.added.map(a => a.clip.type), ['local', 'image', 'fx']); assert.strictEqual(r.added[0].clip.name, 'Nền Cưới');
assert.strictEqual(cl.list().tabs[0].count, 3);
r = cl.clipFillSrcs(T, 3, ml.clipSrcs([i2, itpl]).srcs);   // thả lên ô đã có clip: thay clip cũ, mục sau vào ô trống kế tiếp (bỏ qua ô 4 đã có)
assert.deepStrictEqual(r.added.map(a => a.index), [3, 5]); assert.strictEqual(cl.list().tabs[0].slots[3].file, v2, 'ô 3 bị thay'); assert.strictEqual(cl.list().tabs[0].slots[4].type, 'fx', 'ô 4 giữ nguyên');
r = cl.clipFillSrcs(T, 11, ml.clipSrcs([i1, i2]).srcs); assert.deepStrictEqual(r.added.map(a => a.index), [11, 0], 'hết cuối tab thì vòng lại đầu tab');
// hết chỗ
for (let k = 0; k < SLOTS; k++) cl.clipFillSrcs(T, k, [{ type: 'image', file: im }]);
r = cl.clipFillSrcs(T, 0, ml.clipSrcs([i1, i2, iim]).srcs); assert.strictEqual(r.added.length, 1); assert.strictEqual(r.full, 2, 'tab đầy: chỉ ô thả được thay, còn lại báo hết chỗ');
// sai nguồn / rác
const TB = cl.list().tabs[1].id;   // tab trống
r = cl.clipFillSrcs(TB, 0, [{ type: 'local', file: 'tuong-doi.mp4' }, { type: 'lạ' }, null, 5]); assert.strictEqual(r.added.length, 0); assert.strictEqual(r.skipped, 4); assert.strictEqual(r.full, 0);
assert.strictEqual(cl.clipFillSrcs('khong-co', 0, [{ type: 'image', file: im }]).reason, 'NO_TAB'); assert.strictEqual(cl.clipFillSrcs(T, 99, [{ type: 'image', file: im }]).reason, 'BAD_SLOT');
assert.doesNotThrow(() => cl.clipFillSrcs(T, 0, 'x')); assert.doesNotThrow(() => cl.clipFillSrcs(T, 0, undefined, 'a'));
assert.strictEqual(JSON.stringify(st.d[KEY]), before, 'kéo vào lưới không ghi vào kho thư viện');

// ---- clipFill cũ (đường dẫn) vẫn như trước
const cst2 = mem(), c2 = new Clips(cst2), T2 = c2.list().tabs[0].id;
r = c2.clipFill(T2, 1, [v1, 'x.txt', im, 'tuong-doi.png']); assert.deepStrictEqual(r.added.map(a => a.index), [1, 2]); assert.strictEqual(r.skipped, 2); assert.strictEqual(r.full, 0);
assert.strictEqual(c2.clipFill('khong-co', 0, [v1]).reason, 'NO_TAB'); assert.strictEqual(c2.clipFill(T2, -1, [v1]).reason, 'BAD_SLOT');
console.log('medialib-clip-test: OK');
