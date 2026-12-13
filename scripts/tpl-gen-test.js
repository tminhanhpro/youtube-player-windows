'use strict';
// U12.5 — bộ sinh mẫu (scripts/tpl-gen.js): 12 mẫu thử sinh ra đúng, sạch, không tràn khung, không trùng, MỖI MẪU có nền động + hiệu ứng chữ;
// file trong renderer/templates/ khớp đúng thứ bộ sinh cho ra (không sửa tay lệch); các kiểm tra phát hiện được lỗi cố ý (tràn khung, chồng chữ,
// khó đọc, trùng, thiếu chuyển động); bộ sinh ổn định (chạy hai lần ra y hệt). Vẽ thật trong Chromium: templates-builtin-test.js.
const fs = require('fs'), path = require('path'), assert = require('assert');
const T = require('../main/templates');
const G = require('./tpl-gen');

const DIR = path.join(__dirname, '..', 'renderer', 'templates');
const idOf = r => [r.occasion, r.layout, r.palette, r.motif].join('-');
const trialIds = new Set(G.TRIAL.map(idOf));
const lotIds = new Set(Object.values(G.LOTS).flat().map(idOf));   // U12.6+: mẫu các lô cũng do bộ sinh tạo
const others = G.loadExisting(DIR, new Set([...trialIds, ...lotIds]));   // các mẫu có sẵn KHÔNG phải do bộ sinh (11 mẫu viết tay)

// 1) 12 mẫu thử: tất cả qua kiểm tra
const run = G.generate(G.TRIAL, others);
assert.deepEqual(run.rejected, [], 'cả 12 mẫu thử qua kiểm tra: ' + JSON.stringify(run.rejected.map(x => [idOf(x.recipe), x.why])));
assert.equal(run.ok.length, 12, '12 mẫu thử');
assert.equal(new Set(run.ok.map(t => t.id)).size, 12, '12 id khác nhau');
assert.equal(new Set(run.ok.map(t => t.name)).size, 12, '12 tên khác nhau');
assert.equal(new Set(run.ok.map(G.contentHash)).size, 12, '12 nội dung khác nhau');
assert.ok(new Set(run.ok.map(t => t.group)).size >= 4, 'ít nhất 4 nhóm (Thành Hôn, Tân Hôn, Vu Quy, Ăn Hỏi, Đính Hôn)');
assert.ok(new Set(G.TRIAL.map(r => r.layout)).size === 3 && new Set(G.TRIAL.map(r => r.palette)).size >= 7 && new Set(G.TRIAL.map(r => r.motif)).size === 5, 'dàn đều bố cục × bảng màu × hoạ tiết');
console.log('12.5 12 mẫu thử: qua kiểm tra, không trùng id/tên/nội dung, dàn đều bố cục-màu-hoạ tiết: đạt');

// 2) mỗi mẫu: nền động hợp lệ + có hiệu ứng chữ + mọi cảnh đều có chữ cố định + ≤ 40 lớp + tên cô dâu chú rể ở lớp t3
const fxIds = new Set(); for (const f of fs.readdirSync(path.join(__dirname, '..', 'renderer')).filter(f => /^fx-lot-.*\.js$/.test(f))) fs.readFileSync(path.join(__dirname, '..', 'renderer', f), 'utf8').replace(/\bid:\s*'([A-Za-z0-9_-]+)'/g, (m, id) => fxIds.add(id));
for (const t of run.ok) {
  assert.ok(t.ambient && fxIds.has(t.ambient.fxId), t.id + ': nền động trỏ tới LED FX có thật (' + (t.ambient && t.ambient.fxId) + ')');
  assert.ok(t.ambient.params.density > 0 && t.ambient.params.speed > 0, t.id + ': nền động có mật độ/tốc độ');
  assert.equal(t.scenes.length, 2, t.id + ': 2 cảnh (chào + hai họ)');
  const n = t.scenes.reduce((a, s) => a + s.layers.length, 0); assert.ok(n <= T.MAX_LAYERS, t.id + ': ≤ ' + T.MAX_LAYERS + ' lớp (có ' + n + ')');
  for (const [si, s] of t.scenes.entries()) {
    assert.ok(s.layers.some(l => l.type === 'text' && !T.placeholdersIn(l.text).length), t.id + '/c' + (si + 1) + ': có chữ cố định');
    assert.ok(s.layers.some(l => l.type === 'text' && l.anim), t.id + '/c' + (si + 1) + ': có hiệu ứng chữ');
    assert.ok(s.layers.some(l => l.type === 'shape' && l.anim), t.id + '/c' + (si + 1) + ': có hiệu ứng hình');
  }
  const names = t.scenes[0].layers.find(l => l.id === 't3');
  assert.ok(names && names.paint && names.anim, t.id + ': tên cô dâu chú rể có kiểu tô + hiệu ứng');
  assert.equal(G.fitCheck(t, G.FULL).length, 0, t.id + ': fitCheck sạch');
  assert.equal(G.fitCheck(t, {}).length, 0, t.id + ': chưa nhập gì vẫn sạch');
  assert.equal(G.fitCheck(t, { chuRe: 'Thành Đạt', ngay: '2026-12-20' }).length, 0, t.id + ': thiếu nhiều ô vẫn sạch');
}
const hasShimmer = run.ok.some(t => t.scenes[0].layers.some(l => l.id === 't3' && l.anim.in === 'shimmer' && l.anim.loop));
assert.ok(hasShimmer, 'có mẫu dùng vệt sáng quét lặp (ánh kim chạy)');
console.log('12.5 mỗi mẫu: nền động có thật, hiệu ứng chữ + hình ở mọi cảnh, tên có kiểu tô: đạt');

// 3) file trong renderer/templates khớp đúng đầu ra bộ sinh + có trong index
const index = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')).templates;
for (const t of run.ok) {
  const f = path.join(DIR, t.id + '.json');
  assert.ok(fs.existsSync(f), t.id + ': có file (chạy `node scripts/tpl-gen.js --write`)');
  assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), t, t.id + ': file khớp đầu ra bộ sinh (không sửa tay lệch)');
  assert.ok(index.includes(t.id + '.json'), t.id + ': có trong index.json');
}
assert.equal(new Set(index).size, index.length, 'index.json không lặp');
const real = T.loadBuiltin(DIR); assert.deepEqual(real.problems, [], 'toàn bộ mẫu có sẵn nạp sạch: ' + real.problems.join(' | '));
assert.equal(real.list.length, 11 + 12 + lotIds.size, '11 mẫu viết tay + 12 mẫu thử + ' + lotIds.size + ' mẫu các lô = ' + (23 + lotIds.size));
console.log('12.5 file khớp đầu ra bộ sinh, index đủ, ' + real.list.length + ' mẫu nạp sạch: đạt');

// 4) ổn định: chạy hai lần ra y hệt
assert.deepEqual(G.generate(G.TRIAL, others).ok, run.ok, 'chạy hai lần ra y hệt');
console.log('12.5 bộ sinh ổn định: đạt');

// 5) các kiểm tra bắt được lỗi cố ý
const base = run.ok[0], clone = () => JSON.parse(JSON.stringify(base));
{ // tràn khung: tên quá to
  const t = clone(); t.scenes[0].layers.find(l => l.id === 't3').size = 22;
  const e = G.fitCheck(T.sanitizeTemplate(t), G.FULL); assert.ok(e.some(x => /t3/.test(x) && /(1 dòng|tràn)/.test(x)), 'chữ quá to bị báo: ' + e.join(' | '));
}
{ // chồng chữ
  const t = clone(); t.scenes[0].layers.find(l => l.id === 't4').y = 46.5;
  const e = G.fitCheck(T.sanitizeTemplate(t), G.FULL); assert.ok(e.some(x => /chồng/.test(x)), 'chữ chồng nhau bị báo: ' + e.join(' | '));
}
{ // ra ngoài khung
  const t = clone(); t.scenes[0].layers.find(l => l.id === 't1').x = 96;
  const e = G.fitCheck(T.sanitizeTemplate(t), G.FULL); assert.ok(e.some(x => /tràn khung/.test(x)), 'chữ ra ngoài khung bị báo: ' + e.join(' | '));
}
{ // khó đọc
  const t = clone(); t.scenes[0].layers.find(l => l.id === 't5').color = t.bg.colors[1];
  const e = G.fitCheck(T.sanitizeTemplate(t), G.FULL); assert.ok(e.some(x => /khó đọc/.test(x)), 'chữ cùng màu nền bị báo: ' + e.join(' | '));
}
{ // trùng: cùng công thức hai lần, và trùng với mẫu đã có
  const dup = G.generate([G.TRIAL[0], G.TRIAL[0]], []); assert.equal(dup.ok.length, 1, 'công thức lặp chỉ lấy một'); assert.ok(dup.rejected[0].why.some(x => /trùng/.test(x)));
  const dup2 = G.generate([G.TRIAL[0]], [run.ok[0]]); assert.equal(dup2.ok.length, 0, 'trùng mẫu đã có bị loại');
}
{ // công thức lạ -> ném lỗi rõ ràng
  assert.throws(() => G.build({ occasion: 'x', layout: 'classic', palette: 'dovang', motif: 'hoaroi' }), /công thức lạ/);
}
{ // thiếu chuyển động bị loại: hoạ tiết không có nền động
  const saved = G.MOTIFS.buom.fx; G.MOTIFS.buom.fx = {};
  const r = G.generate([G.TRIAL[5]], []); G.MOTIFS.buom.fx = saved;
  assert.equal(r.ok.length, 0, 'mẫu không có nền động bị loại'); assert.ok(r.rejected[0].why.some(x => /ambient|nền động/.test(x)), r.rejected[0].why.join(' | '));
}
console.log('12.5 phát hiện lỗi cố ý (to quá, chồng, ra ngoài khung, khó đọc, trùng, công thức lạ, thiếu nền động): đạt');

// 6) kho tổ hợp: bộ sinh có thể ra hàng trăm mẫu hợp lệ cho các lô sau
const all = G.generate(G.allRecipes(), others);
assert.ok(all.ok.length >= 500, 'kho tổ hợp hợp lệ ≥ 500 (có ' + all.ok.length + ')');
const bad = all.rejected.filter(x => x.why.some(w => /tràn|chồng|khó đọc|không vừa 1 dòng/.test(w)));
assert.deepEqual(bad, [], 'không tổ hợp nào bị loại vì tràn/chồng/khó đọc (chỉnh bố cục/bảng màu cho đến khi hết): ' + JSON.stringify(bad.map(x => [idOf(x.recipe), x.why[0]])));
console.log('12.5 kho tổ hợp: ' + all.ok.length + ' mẫu hợp lệ, không tổ hợp nào tràn/chồng/khó đọc: đạt');
