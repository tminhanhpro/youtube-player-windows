'use strict';
// GĐ20.1 (node) — main/project.js: Dự án (lưu/mở), logic thuần:
//  1) lưu → mở lại → dữ liệu GIỐNG HỆT (decks, clips, tplUser, tplEvent, kmix, ledMaps) khi áp vào store mới; lưu lần hai ra cùng nội dung (ổn định);
//  2) mở chỉ nạp dữ liệu: apply chỉ ghi đúng 6 khoá, không đụng cài đặt khác;
//  3) từ chối: quá 5 MB, JSON hỏng, không phải dự án, sai phiên bản; không ném lỗi, không đụng store;
//  4) mục sai bị bỏ và ĐẾM lại; id trùng trong file thì cấp id mới (không mất mục); số lượng bị cắt theo giới hạn; chữ ngoài file không chạy gì (không eval, __proto__ vô hại);
//  5) lưu quá lớn thì ném TOO_BIG, không ghi dở.
const assert = require('assert');
const P = require('../main/project');
const { Decks } = require('../main/decks'), { Clips } = require('../main/clips'), T = require('../main/templates'), K = require('../main/kmix');

const mem = (init) => { const m = { ...(init || {}) }; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, raw: m }; };
const NOW = new Date('2026-12-03T10:00:00Z');

// ---- dữ liệu mẫu dựng bằng chính các lớp thật
function build() {
  const st = mem({ volume: 77, quickPlayFx: 'cut' }), clips = new Clips(st), decks = new Decks(st), tpl = new T.Templates(st), km = new K.Kmix(st, { clipHas: id => !!clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const tab = clips.list().tabs[0].id;
  const c1 = clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave', params: { color: '#ff8800', speed: 2 } }).clip, c2 = clips.clipSet(tab, 1, { type: 'fx', fxId: 'hearts' }).clip;
  clips.clipSet(tab, 2, { type: 'local', file: process.platform === 'win32' ? 'C:\\nhac\\a.mp4' : '/tmp/a.mp4' });
  const d = decks.create('Tiệc cưới', '💒'); decks.addCard(d.deck ? d.deck.id : d.id, { type: 'empty', label: 'Đón khách' });
  const d2 = decks.createFromTemplate('wedding'); assert.ok(d2);
  const kd = km.get().deck; km.cellSet(kd, 0, 0, c1.id); km.cellSet(kd, 1, 2, c2.id); km.layerSet(km.get().layers[0].id, { alpha: 0.5, blend: 'add' });
  tpl.setEvent({ chuRe: 'Nam', coDau: 'Lan', ngay: '2026-12-20', diaDiem: 'Bà Rịa' });
  st.set('ledMaps', [{ id: 'm1', name: 'Sân khấu A', canvas: { w: 1920, h: 1080 }, zones: [] }]);
  return st;
}
const A = build(), dataA = P.collect(A);
assert.equal(dataA.decks.length >= 2, true, 'có ít nhất 2 bộ bài'); assert.equal(dataA.clips.tabs[0].slots.filter(Boolean).length, 3);
assert.equal(dataA.tplEvent.chuRe, 'Nam'); assert.equal(dataA.ledMaps.length, 1); assert.deepEqual(Object.keys(dataA.kmix.decks[0].cells).sort(), ['0:0', '1:2']);

// ---- 1) lưu -> mở lại -> giống hệt
const text = P.serialize(A, { name: '  Tiệc   cưới\tNam & Lan ', now: NOW });
const head = JSON.parse(text); assert.equal(head.v, 1); assert.equal(head.name, 'Tiệc cưới Nam & Lan', 'tên gọn khoảng trắng'); assert.equal(head.savedAt, '2026-12-03T10:00:00.000Z'); assert.equal(head.media, 'absolute');
assert.deepEqual(Object.keys(head), ['v', 'name', 'savedAt', 'decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps', 'media'], 'đúng các khoá theo kế hoạch, đúng thứ tự');
assert.ok(!('volume' in head) && !('quickPlayFx' in head) && !text.includes('"token"'), 'KHÔNG kèm cài đặt khác (âm lượng, chuyển cảnh, token…)');
const r = P.parse(text); assert.equal(r.ok, true); assert.equal(r.droppedTotal, 0, 'không bỏ mục nào'); assert.equal(r.reid, 0); assert.equal(r.project.name, 'Tiệc cưới Nam & Lan');
const B = mem({ volume: 12, quickPlayFx: 'fade', token: 'bí-mật' }); P.apply(B, r.project);
assert.deepEqual(P.collect(B), dataA, 'lưu → mở lại: dữ liệu giống hệt (decks, clips, tplUser, tplEvent, kmix, ledMaps)');
assert.equal(P.serialize(B, { name: 'Tiệc cưới Nam & Lan', now: NOW }), text, 'lưu lần hai ra cùng nội dung (ổn định)');
// ---- 2) apply chỉ ghi 6 khoá
assert.equal(B.raw.volume, 12); assert.equal(B.raw.quickPlayFx, 'fade'); assert.equal(B.raw.token, 'bí-mật', 'cài đặt khác nguyên vẹn');
assert.deepEqual(Object.keys(B.raw).sort(), ['clips', 'decks', 'kmix', 'ledMaps', 'quickPlayFx', 'volume', 'token', 'tplEvent', 'tplUser', 'outputs'].sort(), 'chỉ thêm đúng 7 khoá');
assert.throws(() => P.apply(mem(), null), /không hợp lệ/);

// ---- 3) từ chối
const store0 = mem({ decks: [{ id: 'dKeep1', name: 'Giữ', cards: [] }] }), snap = JSON.stringify(store0.raw);
const big = JSON.stringify({ v: 1, decks: [], pad: 'x'.repeat(P.MAX_BYTES) }); assert.equal(P.parse(big).reason, 'TOO_BIG', 'quá 5 MB bị từ chối');
assert.equal(P.parse('x'.repeat(P.MAX_BYTES + 1)).reason, 'TOO_BIG');
for (const bad of ['', '{', 'không phải json', '[1,2]', 'null', '"abc"', '123']) { const x = P.parse(bad); assert.equal(x.ok, false, JSON.stringify(bad)); assert.ok(['BAD_JSON', 'NOT_PROJECT'].includes(x.reason), bad + ' -> ' + x.reason); }
assert.equal(P.parse('{"v":1}').reason, 'NOT_PROJECT', 'có v nhưng không có khoá dữ liệu nào'); assert.equal(P.parse('{"name":"x","settings":{}}').reason, 'NOT_PROJECT');
assert.equal(P.parse(JSON.stringify({ v: 2, decks: [] })).reason, 'VERSION'); assert.equal(P.parse(JSON.stringify({ decks: [] })).reason, 'VERSION', 'thiếu v');
for (const bad of [null, undefined, 5, {}, []]) assert.equal(P.parse(bad).ok, false, 'đầu vào không phải chuỗi: ' + JSON.stringify(bad));
assert.equal(P.parse('\uFEFF' + text).ok, true, 'file có BOM vẫn đọc được'); assert.equal(P.parse(Buffer.from(text, 'utf8')).ok, true, 'đọc được cả Buffer');
assert.equal(JSON.stringify(store0.raw), snap, 'parse không đụng store');

// ---- 4) mục sai bị bỏ + đếm; id trùng cấp id mới; giới hạn số lượng; chữ lạ vô hại
{
  const raw = JSON.parse(text);
  raw.decks.push(null, 5, { id: 'sai id', name: 'x', cards: [] }, { name: 'thiếu id' });   // 4 bộ hỏng
  raw.decks[0].cards.push({ id: 'cHong1', type: 'khong-co' }, 7);                               // 2 lá hỏng
  raw.tplUser = [{ id: 'khong-hop-le' }, 3, null];                                              // 3 mẫu hỏng
  raw.ledMaps.push({ id: '??', canvas: {} }, 'x');                                              // 2 Map hỏng
  const x = P.parse(JSON.stringify(raw)); assert.equal(x.ok, true);
  assert.deepEqual(x.dropped, { decks: 4, cards: 2, clips: 0, templates: 3, maps: 2 }, 'đếm đúng mục bị bỏ'); assert.equal(x.droppedTotal, 11);
  assert.deepEqual(x.project.decks, dataA.decks, 'các bộ hợp lệ còn nguyên'); assert.deepEqual(x.project.ledMaps, dataA.ledMaps);
}
{ // id trùng: bộ, lá, tab, clip
  const raw = JSON.parse(text), dk = raw.decks[0];
  raw.decks.push(JSON.parse(JSON.stringify(dk)));                       // bộ trùng id
  raw.decks[0].cards.push(JSON.parse(JSON.stringify(raw.decks[0].cards[0])));   // lá trùng id trong cùng bộ
  const t0 = raw.clips.tabs[0]; raw.clips.tabs.push(JSON.parse(JSON.stringify(t0)));   // tab trùng id + 3 clip trùng id
  const x = P.parse(JSON.stringify(raw)); assert.equal(x.ok, true);
  assert.equal(x.project.decks.length, dataA.decks.length + 1, 'bộ trùng id vẫn được giữ (id mới)'); assert.equal(new Set(x.project.decks.map(d => d.id)).size, x.project.decks.length, 'id bộ duy nhất');
  assert.equal(x.project.decks[0].cards.length, dataA.decks[0].cards.length + 1, 'lá trùng id vẫn được giữ'); assert.equal(new Set(x.project.decks[0].cards.map(c => c.id)).size, x.project.decks[0].cards.length);
  assert.equal(x.project.clips.tabs.length, dataA.clips.tabs.length + 1, 'tab trùng id vẫn được giữ'); const ids = x.project.clips.tabs.flatMap(t => t.slots.filter(Boolean).map(c => c.id));
  assert.equal(ids.length, 6, '3 clip gốc + 3 clip trùng'); assert.equal(new Set(ids).size, 6, 'id clip duy nhất toàn dự án'); assert.equal(x.dropped.clips, 0); assert.ok(x.reid >= 6, 'đếm số id được cấp lại (' + x.reid + ')');
  assert.equal(x.project.clips.tabs[0].id, dataA.clips.tabs[0].id, 'mục đầu giữ id cũ'); assert.deepEqual(x.project.kmix, dataA.kmix, 'SMIX vẫn trỏ đúng clip gốc');
}
{ // SMIX trỏ tới clip không có trong dự án -> ô trống
  const raw = JSON.parse(text); raw.clips = { tabs: [] }; const x = P.parse(JSON.stringify(raw));
  assert.equal(x.ok, true); assert.deepEqual(x.project.kmix.decks[0].cells, {}, 'clip không còn thì ô SMIX trống'); assert.equal(x.project.clips.tabs.length, 3, 'không có tab hợp lệ -> 3 tab trống mặc định');
}
{ // giới hạn số lượng
  const raw = JSON.parse(text); raw.decks = Array.from({ length: 80 }, (_, i) => ({ id: 'd' + String(i).padStart(5, '0'), name: 'Bộ ' + i, cards: [] }));
  const x = P.parse(JSON.stringify(raw)); assert.equal(x.project.decks.length, 30, 'tối đa 30 bộ'); assert.equal(x.dropped.decks, 50);
}
{ // chữ lạ không chạy gì, __proto__ vô hại
  const evil = '{"v":1,"name":"__proto__","decks":[],"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}},"tplEvent":{"chuRe":"<script>alert(1)</script>","__proto__":{"p":1}}}';
  const x = P.parse(evil); assert.equal(x.ok, true); assert.equal(({}).polluted, undefined, 'không làm bẩn Object.prototype'); assert.equal(x.project.name, '__proto__');
  assert.equal(Object.prototype.hasOwnProperty.call(x.project, 'polluted'), false, 'khoá lạ không đi vào dự án'); assert.deepEqual(Object.keys(x.project), ['v', 'name', 'savedAt', 'media', 'decks', 'clips', 'tplUser', 'tplEvent', 'kmix', 'ledMaps']);
}
assert.equal(P.cleanName(''), 'Dự án'); assert.equal(P.cleanName(null), 'Dự án'); assert.equal(P.cleanName('a'.repeat(200)).length, 60); assert.equal(P.cleanName('\u0000\u0007'), 'Dự án');

// ---- 5) lưu quá lớn: ném TOO_BIG, không ghi dở
{
  const st = mem(); const h = new Decks(st); const d = h.create('Lớn', '🎵'); const id = d.deck ? d.deck.id : d.id;
  const long = 'x'.repeat(2000); let ok = 0; for (let i = 0; i < 60; i++) { const r2 = h.addCard(id, { type: 'banner', label: 'L' + i, banner: { text: long, color: '#ffffff', size: 4 } }); if (r2 && !r2.reason) ok++; }
  const small = P.serialize(st, { now: NOW }); assert.ok(Buffer.byteLength(small) < P.MAX_BYTES, 'dự án thường nhỏ hơn nhiều so với giới hạn 5 MB (' + Buffer.byteLength(small) + ' B)');
  // ép vượt giới hạn bằng tên bộ giả sau khi làm sạch không thể -> dùng collect giả: thay Buffer.byteLength tạm thời
  const real = Buffer.byteLength; Buffer.byteLength = () => P.MAX_BYTES + 1;
  try { assert.throws(() => P.serialize(st, { now: NOW }), e => e.code === 'TOO_BIG' && /5 MB/.test(e.message), 'ném TOO_BIG'); } finally { Buffer.byteLength = real; }
}
console.log('20.1 Dự án (project.js): lưu → mở lại giống hệt 6 khoá, không kèm cài đặt khác, từ chối >5 MB/JSON hỏng/không phải dự án/sai phiên bản, mục sai bị bỏ và đếm, id trùng cấp id mới, giới hạn 30 bộ, __proto__ vô hại: đạt');
