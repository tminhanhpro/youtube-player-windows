'use strict';
// U6.7 (node) — Mapping từng layer được LƯU cùng SMIX trong dự án (logic thuần, không cần Electron):
//  1) lưu dự án → mở lại → layer.map GIỐNG HỆT (hộp, xoay, 4 góc, cắt, bo, viền, vùng nguồn); lưu lần hai ra cùng nội dung;
//  2) dự án cũ (không có map) mở bình thường, lớp không có khoá map (R2: thiếu = hành vi cũ);
//  3) map hỏng trong file → bị bỏ, lớp vẫn còn, không ném lỗi (R4);
//  4) «Về mặc định» (settingsreset) KHÔNG đụng kmix nên không mất Mapping; đóng gói media (projectpack) không đụng Mapping;
//  5) bỏ Mapping (map:null) và nhân bản lớp mang Mapping theo;
//  6) nối dây giao diện: 3 cửa mở hộp (menu lớp, nút thanh SMIX, Cài đặt → Mapping), chỉ cửa sổ chủ gọi được (R3).
const assert = require('assert'), fs = require('fs'), path = require('path');
const P = require('../main/project'), K = require('../main/kmix'), SR = require('../main/settingsreset'), PK = require('../main/projectpack');
const { Clips } = require('../main/clips'), { normMap } = require('../main/layermap');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = (init) => { const m = { ...(init || {}) }; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }, remove: k => { delete m[k]; }, raw: m }; };
const NOW = new Date('2026-12-07T10:00:00Z');

const MAP_BOX = { x: 100, y: 50, w: 640, h: 360, rot: 15, crop: { l: 5, t: 0, r: 0, b: 10 }, radius: 20, border: { w: 4, color: '#ff8800' }, input: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } };
const MAP_PIN = { x: 800, y: 40, w: 400, h: 300, corners: [810, 50, 1190, 70, 1170, 330, 820, 310] };

function build() {
  const st = mem({ volume: 70 }), clips = new Clips(st), km = new K.Kmix(st, { clipHas: id => !!clips.list().tabs.some(t => t.slots.some(c => c && c.id === id)) });
  const tab = clips.list().tabs[0].id, c1 = clips.clipSet(tab, 0, { type: 'fx', fxId: 'wave' }).clip;
  km.cellSet(km.get().deck, 0, 0, c1.id);
  km.layerAdd(); km.layerAdd();
  const ids = km.get().layers.map(l => l.id);
  assert.ok(ids.length >= 3, 'có ít nhất 3 lớp');
  assert.ok(!km.layerSet(ids[0], { map: MAP_BOX }).reason, 'đặt Mapping hộp cho lớp 1');
  assert.ok(!km.layerSet(ids[1], { map: MAP_PIN }).reason, 'đặt Mapping 4 góc cho lớp 2');
  return { st, km, ids };
}

// 1) lưu → mở lại giống hệt
{
  const { st, ids } = build(), data = P.collect(st);
  const want = ids.slice(0, 2).map((id, i) => normMap(i === 0 ? MAP_BOX : MAP_PIN));
  assert.deepEqual(data.kmix.layers.slice(0, 2).map(l => l.map), want, 'collect giữ layer.map đã chuẩn hoá');
  assert.equal(data.kmix.layers[2].map, undefined, 'lớp không đặt Mapping thì không có khoá map');
  const text = P.serializeData(data, { name: 'Test', now: NOW }), r = P.parse(text);
  assert.ok(r.ok, 'mở lại được'); assert.equal(r.droppedTotal, 0, 'không mục nào bị bỏ');
  assert.deepEqual(r.project.kmix.layers.map(l => l.map), data.kmix.layers.map(l => l.map), 'mở lại: layer.map giống hệt');
  const st2 = mem({ volume: 55 }); P.apply(st2, r.project);
  assert.deepEqual(st2.get('kmix').layers.map(l => l.map), data.kmix.layers.map(l => l.map), 'sau khi áp vào store mới vẫn giống hệt');
  assert.equal(st2.get('volume'), 55, 'chỉ áp 6 khoá dữ liệu, không đụng cài đặt khác');
  assert.equal(P.serializeData(P.collect(st2), { name: 'Test', now: NOW }), text, 'lưu lần hai ra cùng nội dung (ổn định)');
}
// 2) dự án cũ không có map
{
  const old = JSON.stringify({ v: 1, name: 'Cũ', decks: [], kmix: { v: 1, layers: [{ id: 'L1', name: 'Lớp 1' }, { id: 'L2', name: 'Lớp 2' }] } });
  const r = P.parse(old); assert.ok(r.ok, 'dự án cũ mở được');
  assert.ok(r.project.kmix.layers.length >= 2 && r.project.kmix.layers.every(l => !('map' in l)), 'không lớp nào có map (R2)');
}
// 3) map hỏng bị bỏ, lớp còn
{
  const { st } = build(), data = JSON.parse(P.serializeData(P.collect(st), { name: 'X', now: NOW }));
  data.kmix.layers[0].map = { x: 'abc', w: -5, h: null, corners: [1, 2, 3] }; data.kmix.layers[1].map = 'rác'; data.kmix.layers[2].map = [1, 2];
  const r = P.parse(JSON.stringify(data)); assert.ok(r.ok, 'file có map hỏng vẫn mở được');
  assert.equal(r.project.kmix.layers.length, data.kmix.layers.length, 'không mất lớp nào');
  for (const l of r.project.kmix.layers) assert.ok(l.map === undefined || normMap(l.map), 'map còn lại (nếu có) là hợp lệ');
  assert.equal(r.project.kmix.layers[1].map, undefined, 'map kiểu chuỗi bị bỏ');
}
// 4) Về mặc định + đóng gói media không đụng Mapping
{
  const { st } = build(), before = JSON.stringify(st.get('kmix'));
  assert.ok(SR.KEPT.includes('kmix') && !SR.KEYS.includes('kmix'), 'settingsreset giữ kmix, không reset');
  SR.reset(st); assert.equal(JSON.stringify(st.get('kmix')), before, 'Về mặc định không làm mất Mapping');
  const data = P.collect(st), out = PK.rewriteMedia(data, { '/tmp/a.mp4': 'media/a.mp4' });
  assert.deepEqual(out.kmix, data.kmix, 'rewriteMedia không đụng kmix/Mapping');
  assert.deepEqual(PK.collectMedia(data).filter(Boolean).length >= 0, true, 'collectMedia chạy được với Mapping');
}
// 5) bỏ Mapping + nhân bản
{
  const { km, ids } = build();
  const dup = km.layerDuplicate(ids[0]); assert.ok(dup && dup.layer, 'nhân bản được');
  assert.deepEqual(dup.layer.map, normMap(MAP_BOX), 'bản sao mang Mapping theo'); dup.layer.map.x = 999;
  assert.equal(km.get().layers.find(l => l.id === ids[0]).map.x, 100, 'bản sao là bản riêng, không dùng chung đối tượng');
  assert.ok(!km.layerSet(ids[0], { map: null }).reason, 'map:null = bỏ Mapping');
  assert.equal(km.get().layers.find(l => l.id === ids[0]).map, undefined, 'đã bỏ khoá map');
  assert.equal(km.layerSet(ids[1], { map: { w: 'x', corners: 5 } }).reason, 'INVALID', 'map hỏng khi đặt → INVALID, không đổi gì');
  assert.deepEqual(km.get().layers.find(l => l.id === ids[1]).map, normMap(MAP_PIN), 'Mapping cũ còn nguyên sau khi bị từ chối');
}
// 6) nối dây giao diện
{
  const kh = read('renderer/kmix.html'), kj = read('renderer/kmix.js'), sj = read('renderer/settings.js'), main = read('main/main.js'), sw = read('main/settingswin.js');
  assert.ok(/id="lmMap"/.test(kh) && /id="bMapOpen"/.test(kh) && /id="lpMapWin"/.test(kh), 'SMIX có 3 nút: menu lớp, thanh trên, ⚙ của lớp');
  assert.ok(/act === 'map'[^\n]*layerMapOpen/.test(kj), 'menu lớp mở thẳng hộp Mapping');
  assert.ok(/\$\('bMapOpen'\)\.onclick[^\n]*layerMapOpen/.test(kj), 'nút «▭ Mapping» trên thanh SMIX mở hộp Mapping');
  assert.ok(!/hộp Mapping đầy đủ sẽ có ở U6/.test(kh), 'không còn chữ hẹn «sẽ có ở U6»');
  assert.ok(sj.includes('CONTENT.mapping = function') && /id: 'mapping', label: 'Mapping', ready: true/.test(sj) && /id: 'mapping',\s+label: 'Mapping',\s+ready: true/.test(sw), 'Cài đặt → Mapping có nội dung và ready ở cả hai danh sách');
  assert.ok(/'mapOpen'/.test(sj) && /Mở hộp thoại Mapping/.test(sj) && /kmixLayerSet', \[l\.id, \{ map: null \}\]/.test(sj), 'Cài đặt: chọn lớp + «Mở hộp thoại Mapping» + «Bỏ Mapping»');
  assert.ok(/layerMapOpen: id => \(settings\.uiMode === 'SMIX'/.test(main), 'main: chỉ mở khi đang SMIX');
  for (const f of ['main/server.js', 'web/app.js', 'web/boot.js', 'web/index.html', 'main/controller.js']) assert.ok(!/layerMapOpen|layermap\.html/.test(read(f)), f + ' không mở được hộp Mapping (R3)');
  assert.ok(read('package.json').includes('layermap-project-test.js'), 'đã đưa vào package.json (check)');
}
console.log('layermap-project-test: OK');
