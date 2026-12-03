'use strict';
// GĐ17.2 — cài đặt Output LED: ledCanvas / ledMaps / ledMapActive (ép giá trị lạ, đọc không ghi, nhớ lại, file cũ) + upsertMap/removeMap/effective.
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const { Store, Settings } = require('../main/store');
const O = require('../main/outputs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ytp-led17-'));
const Z = (id, x, y, w, h) => ({ id, name: id, x, y, w, h });
const M = (id, name, w, h, zones) => ({ id, name, canvas: { w, h }, zones });

// 1) mặc định: auto, không có Map; đọc không tự ghi
{
  const store = new Store(tmp()), st = new Settings(store);
  assert.deepEqual(st.ledCanvas, { mode: 'auto' }); assert.deepEqual(st.ledMaps, []); assert.equal(st.ledMapActive, '');
  for (const k of ['ledCanvas', 'ledMaps', 'ledMapActive']) assert.equal(store.get(k, null), null, 'đọc không tự ghi: ' + k);
}
// 2) ledCanvas: giá trị lạ -> auto; custom ép khoảng
{
  const st = new Settings(new Store(tmp()));
  st.ledCanvas = { mode: 'custom', w: 1280, h: 384 }; assert.deepEqual(st.ledCanvas, { mode: 'custom', w: 1280, h: 384 });
  for (const bad of [null, undefined, 3, 'x', [], {}, { mode: 'custom' }, { mode: 'custom', w: 'a', h: 5 }]) { st.ledCanvas = { mode: 'custom', w: 640, h: 480 }; st.ledCanvas = bad; assert.deepEqual(st.ledCanvas, { mode: 'auto' }, 'lạ -> auto: ' + JSON.stringify(bad)); }
  st.ledCanvas = { mode: 'custom', w: 99999, h: 99999 }; const c = st.ledCanvas; assert.ok(c.w * c.h <= O.CANVAS_MAX_AREA);
}
// 3) ledMaps: bỏ bản hỏng, tối đa 10, tên trùng thêm (2); ledMapActive chỉ nhận id có thật
{
  const store = new Store(tmp()), st = new Settings(store);
  st.ledMaps = [M('a', 'Sân khấu A', 1920, 1080, [Z('l', 0, 0, 400, 1080), Z('r', 1520, 0, 400, 1080)]), M('b', 'sân khấu a', 1280, 384, []), { id: 'x' }, null, 'x', M('a', 'trùng id', 640, 480, [])];
  const m = st.ledMaps;
  assert.equal(m.length, 2); assert.deepEqual(m.map(x => x.id), ['a', 'b']); assert.equal(m[1].name, 'sân khấu a (2)');
  assert.equal(m[1].zones.length, 1, 'không có vùng -> 1 vùng toàn canvas'); assert.equal(m[1].zones[0].w, 1280);
  st.ledMapActive = 'b'; assert.equal(st.ledMapActive, 'b');
  st.ledMapActive = 'khong-co'; assert.equal(st.ledMapActive, '', 'id lạ -> rỗng');
  for (const bad of [null, undefined, 5, [], {}, true]) { st.ledMapActive = 'a'; st.ledMapActive = bad; assert.equal(st.ledMapActive, '', 'lạ -> rỗng'); }
  st.ledMapActive = 'a'; st.ledMaps = []; assert.equal(st.ledMapActive, '', 'Map đang dùng bị mất -> tự về rỗng (đọc không ghi)');
  store.set('ledMaps', 'hỏng'); assert.deepEqual(st.ledMaps, []); store.set('ledCanvas', { mode: 'custom', w: 'z' }); assert.deepEqual(st.ledCanvas, { mode: 'auto' });
  const many = Array.from({ length: 15 }, (_, i) => M('m' + i, 'M' + i, 800, 600, [])); st.ledMaps = many; assert.equal(st.ledMaps.length, O.MAX_MAPS);
}
// 4) nhớ khi mở lại app; file cũ vẫn chạy, không đổi key khác
{
  const dir = tmp(); let store = new Store(dir), st = new Settings(store);
  st.ledCanvas = { mode: 'custom', w: 1920, h: 1080 }; st.ledMaps = [M('a', 'A', 1920, 1080, [Z('z1', 10, 10, 100, 100)])]; st.ledMapActive = 'a'; store.flush();
  store = new Store(dir); st = new Settings(store);
  assert.deepEqual(st.ledCanvas, { mode: 'custom', w: 1920, h: 1080 }); assert.equal(st.ledMaps[0].zones[0].id, 'z1'); assert.equal(st.ledMapActive, 'a');
  const old = tmp(); fs.writeFileSync(path.join(old, 'settings.json'), JSON.stringify({ duckLevel: 33, uiMode: 'FULL' })); const s2 = new Settings(new Store(old));
  assert.deepEqual(s2.ledCanvas, { mode: 'auto' }); assert.equal(s2.duckLevel, 33); s2.ledCanvas = { mode: 'custom', w: 800, h: 600 }; assert.equal(s2.uiMode, 'FULL');
}
// 5) upsertMap: thêm, thay tại chỗ, trùng tên, hỏng, đủ 10 bản; không sửa mảng gốc
{
  const base = [M('a', 'A', 1920, 1080, [])]; const copy = JSON.stringify(base);
  let r = O.upsertMap(base, M('b', 'B', 1280, 384, [Z('z', 0, 0, 640, 384)])); assert.ok(r.ok); assert.deepEqual(r.maps.map(m => m.id), ['a', 'b']); assert.equal(JSON.stringify(base), copy, 'không sửa mảng gốc');
  r = O.upsertMap(r.maps, M('a', 'A mới', 800, 600, [])); assert.ok(r.ok); assert.equal(r.maps.length, 2); assert.equal(r.maps[0].name, 'A mới'); assert.equal(r.maps[0].canvas.w, 800, 'thay tại chỗ, giữ thứ tự');
  r = O.upsertMap(r.maps, M('c', 'b', 640, 480, [])); assert.equal(r.map.name, 'b (2)', 'tên trùng bản khác');
  r = O.upsertMap(r.maps, M('b', 'B', 1280, 384, [])); assert.equal(r.map.name, 'B', 'đổi lưu lại chính nó không bị thêm (2)');
  for (const bad of [null, 'x', { id: 'x' }, { id: 'bad id', canvas: { w: 100, h: 100 } }]) { const q = O.upsertMap(r.maps, bad); assert.equal(q.ok, false); assert.equal(q.error, 'BAD'); assert.equal(q.maps.length, r.maps.length); }
  let full = []; for (let i = 0; i < O.MAX_MAPS; i++) full = O.upsertMap(full, M('m' + i, 'M' + i, 800, 600, [])).maps;
  assert.equal(full.length, O.MAX_MAPS); const f = O.upsertMap(full, M('thua', 'Thừa', 800, 600, [])); assert.equal(f.ok, false); assert.equal(f.error, 'FULL');
  assert.ok(O.upsertMap(full, M('m3', 'Sửa', 800, 600, [])).ok, 'đủ 10 bản vẫn sửa được bản đã có');
  const z = O.upsertMap([], M('z', 'Z', 1000, 500, [Z('ok', 0, 0, 100, 100), Z('ngoai', 950, 0, 100, 100)])); assert.equal(z.map.zones.length, 1, 'vùng lệch bị bỏ');
}
// 6) removeMap
{
  const list = [M('a', 'A', 800, 600, []), M('b', 'B', 800, 600, [])];
  let r = O.removeMap(list, 'a'); assert.ok(r.removed); assert.deepEqual(r.maps.map(m => m.id), ['b']); assert.equal(list.length, 2, 'không sửa mảng gốc');
  for (const id of ['zz', '', null, undefined, 5, []]) assert.equal(O.removeMap(list, id).removed, false);
}
// 7) effective: Map đang dùng thắng canvas; không Map thì theo canvas
{
  const maps = [M('a', 'A', 2560, 1384, [Z('l', 0, 0, 500, 1384), Z('r', 2060, 0, 500, 1384)])];
  let e = O.effective({ mode: 'auto' }, maps, ''); assert.deepEqual(e.canvas, { mode: 'auto' }); assert.deepEqual(e.zones, []); assert.equal(e.mapId, null); assert.equal(e.aspect, null);
  e = O.effective({ mode: 'custom', w: 1280, h: 384 }, maps, ''); assert.equal(e.zones.length, 1); assert.equal(e.zones[0].id, O.FULL_ZONE_ID); assert.equal(e.zones[0].w, 1280); assert.ok(Math.abs(e.aspect - 1280 / 384) < 1e-9);
  e = O.effective({ mode: 'custom', w: 1280, h: 384 }, maps, 'a'); assert.deepEqual(e.canvas, { mode: 'custom', w: 2560, h: 1384 }); assert.equal(e.zones.length, 2); assert.equal(e.mapId, 'a');
  e = O.effective({ mode: 'auto' }, maps, 'khong-co'); assert.equal(e.mapId, null, 'id lạ -> không dùng Map');
  e = O.effective(null, null, null); assert.deepEqual(e, { canvas: { mode: 'auto' }, zones: [], mapId: null, aspect: null });
  e = O.effective({ mode: 'auto' }, maps, 'a'); e.zones[0].x = 99; assert.equal(maps[0].zones[0].x, 0, 'trả bản sao');
}
console.log('17.2 Output LED trong cài đặt (ledCanvas, ledMaps, ledMapActive; ép giá trị lạ, đọc không ghi, nhớ lại, file cũ; upsertMap/removeMap/effective): đạt');
// 8) phía main: methods có mặt, chỉ ghi cài đặt + báo 'led-output', không đụng nhạc/màn hình/Bàn LED (R11)
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  const body = n => { const i = src.indexOf('  ' + n + ':'); assert.ok(i > 0, 'methods.' + n + ' có mặt'); const j = src.indexOf('\n  },', i), k = src.indexOf('\n  ', i + 4); return src.slice(i, (j > 0 && j < src.indexOf('\n  ledMapRemove:', i) + 1e6 ? Math.min(j > 0 ? j : 1e9, 1e9) : k)); };
  for (const n of ['getLedOutput', 'setLedCanvas', 'ledMapSave', 'ledMapRemove', 'setLedMapActive']) {
    const l = src.slice(src.indexOf('  ' + n + ':'), src.indexOf('  ' + n + ':') + 700);
    assert.ok(src.includes('  ' + n + ':'), n + ' có mặt');
    const stop = l.search(/\n  (get|set|led|mixer)[A-Za-z]*:/g); const b = stop > 0 ? l.slice(0, stop) : l;
    assert.ok(!/\b(ctl|controller|screenApply|setScreen|player|mixer|tv)\./.test(b), n + ' không đụng nhạc/màn hình/Bàn LED (R11)');
    if (n !== 'getLedOutput') assert.ok(/ledOutputPush\(\)/.test(b), n + ' báo cửa sổ sau khi ghi');
  }
  assert.ok(/broadcast\('led-output', i\)/.test(src), "kênh 'led-output'");
}
console.log('17.2 main: methods Output LED chỉ ghi cài đặt + báo cửa sổ (R11): đạt');
