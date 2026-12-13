'use strict';
// U12.12 — Lô 5 Template (Tân gia 5 · Khai trương 5 · Tất niên 5 · Họp mặt 5): 20 mẫu do bộ sinh (tpl-gen.js --lot=7) tạo ra.
// Kiểm: đủ 20 mẫu (7+7+6), id/tên/nội dung không trùng với 12 mẫu thử, các lô trước và 11 mẫu viết tay, file khớp đúng đầu ra bộ sinh, có trong index,
// nạp sạch, mỗi mẫu có nền động (LED FX có thật) + hiệu ứng chữ/hình ở cả 2 cảnh, chữ không tràn/chồng/khó đọc với 3 bộ dữ liệu (đủ · thiếu · trống),
// dàn đều bố cục/bảng màu/hoạ tiết, có ảnh nghiệm thu 3 khung (do templates-builtin-test vẽ thật trong Chromium).
const fs = require('fs'), path = require('path'), assert = require('assert');
const T = require('../main/templates'), G = require('./tpl-gen');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'renderer', 'templates');
const idOf = G.recipeId, LOT = G.LOTS[7];

assert.equal(LOT.length, 20, 'lô 7 có 20 mẫu');
const COUNT = { 'tan-gia': 5, 'khai-truong': 5, 'tat-nien': 5, 'hop-mat': 5 }, GROUP = { 'tan-gia': 'Tân gia', 'khai-truong': 'Khai trương', 'tat-nien': 'Tất niên', 'hop-mat': 'Họp mặt' };
for (const occ in COUNT) assert.equal(LOT.filter(r => r.occasion === occ).length, COUNT[occ], occ + ': ' + COUNT[occ] + ' mẫu');
assert.equal(new Set(LOT.map(idOf)).size, 20, '20 công thức khác nhau');
const prev = new Set([...G.TRIAL, ...G.LOTS[1], ...G.LOTS[2], ...G.LOTS[3], ...G.LOTS[4], ...G.LOTS[5], ...G.LOTS[6]].map(idOf)); for (const r of LOT) assert.ok(!prev.has(idOf(r)), idOf(r) + ': không trùng mẫu thử/lô trước');
for (const occ in COUNT) {
  const L = LOT.filter(r => r.occasion === occ);
  assert.ok(new Set(L.map(r => r.layout)).size >= (L.length >= 5 ? 3 : 2), occ + ': đủ bố cục');
  assert.ok(new Set(L.map(r => r.palette)).size >= Math.min(L.length, 4), occ + ': nhiều bảng màu');
  assert.ok(new Set(L.map(r => r.motif)).size >= Math.min(L.length, 3), occ + ': nhiều hoạ tiết');
  assert.equal(new Set(L.map(r => r.layout + '/' + r.palette)).size, L.length, occ + ': không lặp cặp bố cục × màu');
  const trialPairs = new Set(G.TRIAL.filter(r => r.occasion === occ).map(r => r.layout + '/' + r.palette)); for (const r of L) assert.ok(!trialPairs.has(r.layout + '/' + r.palette), occ + ': không trùng cặp bố cục × màu của mẫu thử');
}
assert.equal(new Set(LOT.map(r => r.layout)).size, 3, 'cả lô đủ 3 bố cục'); assert.equal(new Set(LOT.map(r => r.palette)).size, 8, 'cả lô đủ 8 bảng màu'); assert.equal(new Set(LOT.map(r => r.motif)).size, 5, 'cả lô đủ 5 hoạ tiết');
console.log('12.12 lô 7: 20 công thức (Tân gia/Khai trương/Tất niên/Họp mặt), dàn đều bố cục-màu-hoạ tiết, không trùng mẫu thử/lô trước: đạt');

const OCC = Object.fromEntries(LOT.map(r => [idOf(r), r.occasion])), mine = new Set(LOT.map(idOf)), others = G.loadExisting(DIR, mine);
const run = G.generate(LOT, others);
assert.deepEqual(run.rejected, [], 'cả 20 mẫu qua kiểm tra: ' + JSON.stringify(run.rejected.map(x => [idOf(x.recipe), x.why])));
assert.equal(run.ok.length, 20);
assert.equal(new Set(run.ok.map(t => t.name)).size, 20, '20 tên khác nhau');
assert.equal(new Set(run.ok.map(G.contentHash)).size, 20, '20 nội dung khác nhau');
for (const t of run.ok) for (const o of others) assert.notEqual(G.contentHash(t), G.contentHash(o), t.id + ' trùng nội dung ' + o.id);
console.log('12.12 20 mẫu qua bộ kiểm tra (không tràn khung, không chồng, tương phản, không trùng id/tên/nội dung): đạt');

const fxIds = new Set(); for (const f of fs.readdirSync(path.join(ROOT, 'renderer')).filter(f => /^fx-lot-.*\.js$/.test(f))) fs.readFileSync(path.join(ROOT, 'renderer', f), 'utf8').replace(/\bid:\s*'([A-Za-z0-9_-]+)'/g, (m, id) => fxIds.add(id));
const index = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')).templates;
assert.equal(new Set(index).size, index.length, 'index.json không lặp');
for (const t of run.ok) {
  const f = path.join(DIR, t.id + '.json');
  assert.ok(fs.existsSync(f), t.id + ': có file (chạy `node scripts/tpl-gen.js --lot=7 --write`)');
  assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), t, t.id + ': file khớp đầu ra bộ sinh');
  assert.ok(index.includes(t.id + '.json'), t.id + ': có trong index.json');
  assert.equal(t.group, GROUP[OCC[t.id]], t.id + ': nhóm ' + t.group);
  assert.ok(t.ambient && fxIds.has(t.ambient.fxId), t.id + ': nền động trỏ tới LED FX có thật');
  assert.equal(t.scenes.length, 2, t.id + ': 2 cảnh');
  const n = t.scenes.reduce((a, s) => a + s.layers.length, 0); assert.ok(n <= T.MAX_LAYERS, t.id + ': ≤ ' + T.MAX_LAYERS + ' lớp');
  for (const [si, s] of t.scenes.entries()) {
    assert.ok(s.layers.some(l => l.type === 'text' && l.anim), t.id + '/c' + (si + 1) + ': có hiệu ứng chữ');
    assert.ok(s.layers.some(l => l.type === 'shape' && l.anim), t.id + '/c' + (si + 1) + ': có hiệu ứng hình');
  }
  const names = t.scenes[0].layers.find(l => l.id === 't3'); assert.ok(names && names.paint && names.anim, t.id + ': tên có kiểu tô + hiệu ứng');
  for (const ev of [G.FULL, { chuRe: 'Thành Đạt', ngay: '2026-12-20' }, {}]) assert.deepEqual(G.fitCheck(t, ev), [], t.id + ': fitCheck sạch');
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'nghiem-thu', 'u12.5-' + t.id + '-3khung.jpg')) || process.env.LOT_NO_SHOTS, t.id + ': thiếu ảnh nghiệm thu (chạy templates-builtin-test)');
}
const real = T.loadBuiltin(DIR); assert.deepEqual(real.problems, [], 'mẫu có sẵn nạp sạch: ' + real.problems.join(' | '));
const cnt = g => real.list.filter(t => t.group === g).length;
assert.ok(cnt('Tân gia') >= 5 && cnt('Khai trương') >= 5 && cnt('Tất niên') >= 5 && cnt('Họp mặt') >= 5, 'mỗi nhóm lô 7 ≥ 5 mẫu');
assert.ok(real.list.length >= 163, 'tổng ≥ 163 mẫu (143 + 20)');
// một người chính: cảnh 1 chỉ có {chuRe}, không có {coDau}; cảnh 2 không có nhà gái
for (const t of run.ok) { const all = t.scenes.flatMap(s => s.layers.filter(l => l.type === 'text').map(l => l.text)).join('|'); assert.ok(all.includes('{chuRe}') && !all.includes('{coDau}') && !all.includes('{nhaGai}'), t.id + ': chỉ một người chính'); }
console.log('12.12 file khớp bộ sinh, có trong index, nền động + hiệu ứng ở mọi cảnh, fitCheck 3 bộ dữ liệu, ' + real.list.length + ' mẫu nạp sạch: đạt');

// phá cố ý: sửa tay một file -> lệch đầu ra bộ sinh
{ const t = JSON.parse(JSON.stringify(run.ok[0])); t.scenes[0].layers.find(l => l.id === 't3').size = 30; assert.notDeepEqual(t, run.ok[0]); assert.ok(G.fitCheck(T.sanitizeTemplate(t), G.FULL).length > 0, 'tên quá to bị báo'); }
console.log('12.12 phát hiện sửa tay/lỗi cố ý: đạt');
