'use strict';
// GĐ19.6 (node) — test TỔNG của LED FX, nối cả chuỗi cho TỪNG hiệu ứng (không cần Electron/DOM/mạng):
//  1) mỗi hiệu ứng chạy 2 GIÂY (đồng hồ giả 60 Hz) qua bộ chạy thật: không lỗi, ≥ 55 khung, FPS đo được ≥ 25 và ≤ 30,5, t/dt hợp lệ;
//     với tốc độ cực trị (0,2× và 3×), đổi màu giữa chừng, đổi cỡ, dt = 0 / dt lớn: không ném lỗi;
//  2) chuỗi dữ liệu: ô lưới (Clips) → clip Bàn LED (fxClip → normClip) → SMIX (renderPlan): id duy nhất theo hiệu ứng + tham số, không file/URL, tắt tiếng,
//     không tính vào trần video của SMIX; lưu rồi đọc lại giữ nguyên;
//  3) danh sách khớp hằng số trong code: 8 hiệu ứng (5 Nền + 3 Cưới), trần 30 khung/giây, tốc độ 0,2–3.
const assert = require('assert');
const F = require('../renderer/fx-gen');
const { Clips } = require('../main/clips');
const { fxClip, normClip } = require('../main/mixer');
const K = require('../main/kmix');

const IDS = F.list().map(x => x.id);
assert.deepEqual(IDS, ['wave', 'grid', 'plasma', 'aurora', 'stars', 'petals', 'sakura', 'hearts'], '8 hiệu ứng, đúng thứ tự');
assert.deepEqual(F.list().map(x => x.group), ['Nền', 'Nền', 'Nền', 'Nền', 'Nền', 'Cưới', 'Cưới', 'Cưới'], '5 Nền + 3 Cưới');
assert.equal(new Set(IDS).size, 8, 'id không trùng'); assert.equal(new Set(F.list().map(x => x.name)).size, 8, 'tên không trùng');
assert.equal(F.FPS_CAP, 30); assert.equal(F.SPEED_MIN, 0.2); assert.equal(F.SPEED_MAX, 3);

// ---- canvas giả (đủ cho mọi lệnh vẽ, đếm lệnh vẽ)
function fakeCanvas(w, h) {
  const calls = {}; const hit = n => { calls[n] = (calls[n] || 0) + 1; };
  const grad = { addColorStop() { hit('stop'); } };
  const doc = { createElement: () => fakeCanvas(64, 64) };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : k === 'createImageData' ? (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }) : k === 'canvas' ? null : (...a) => { hit(String(k)); }), set: () => true });
  return { width: w, height: h, getContext: () => ctx, calls, ownerDocument: doc };
}
const drawn = c => (c.calls.fillRect || 0) + (c.calls.drawImage || 0) + (c.calls.fill || 0) + (c.calls.stroke || 0) + (c.calls.putImageData || 0);

// ---- 1) từng hiệu ứng chạy 2 giây qua bộ chạy thật với đồng hồ giả 60 Hz
function run2s(id, opts, mid) {
  const def = F.get(id), cv = fakeCanvas(def.w, def.h), inst = def.make(cv, F.normOpts(opts, def.color));
  let now = 0, handle = 0; const q = new Map(); const ts = [];
  const r = F.createRunner({ raf: cb => { const h = ++handle; q.set(h, cb); return h; }, caf: h => q.delete(h), hidden: () => false, draw: (t, dt) => { inst.frame(t, dt); ts.push([t, dt]); } });
  inst.frame(0, 0); r.start();
  while (now < 2000) { now += 1000 / 60; const cbs = [...q.values()]; q.clear(); for (const cb of cbs) cb(now); if (mid && Math.abs(now - 1000) < 9) mid(inst, cv); }
  const info = r.info(); r.stop(); assert.equal(q.size, 0, id + ': dừng thì không còn hẹn khung');
  return { cv, info, ts };
}
const fpsOf = {};
for (const id of IDS) {
  for (const [label, opts] of [['mặc định', {}], ['chậm 0,2×', { color: '#ff8800', speed: 0.2 }], ['nhanh 3×', { color: '#00ff88', speed: 3 }], ['tốc độ hỏng', { color: 'hỏng', speed: 'x' }]]) {
    const { cv, info, ts } = run2s(id, opts, (inst, c) => { inst.setOpts({ color: '#a020ff', speed: 2 }); inst.resize(c.width, c.height); });
    assert.equal(info.error, '', id + ' (' + label + '): không lỗi khi vẽ');
    assert.ok(ts.length >= 55 && ts.length <= 62, id + ' (' + label + '): 2 giây ≈ 60 khung ở trần 30 khung/giây (được ' + ts.length + ')');
    assert.ok(info.fps >= 25 && info.fps <= 30.5, id + ' (' + label + '): FPS ' + info.fps + ' trong 25–30,5');
    assert.ok(ts.every(([t, dt]) => t >= 0 && t < 2.1 && dt > 0 && dt <= 0.1), id + ': t/dt hợp lệ');
    assert.ok(drawn(cv) >= ts.length, id + ' (' + label + '): mỗi khung có vẽ');
    if (label === 'mặc định') fpsOf[id] = info.fps;
  }
  // dt = 0, dt rất lớn, t rất lớn: không ném lỗi
  const def = F.get(id), cv = fakeCanvas(def.w, def.h), inst = def.make(cv, {});
  for (const [t, dt] of [[0, 0], [0, -1], [1, NaN], [1e6, 0.1], [5, 10]]) assert.doesNotThrow(() => inst.frame(t, dt), id + ': frame(' + t + ', ' + dt + ')');
  assert.doesNotThrow(() => { inst.resize(1, 1); inst.frame(1, 0.03); inst.resize(1920, 1080); inst.frame(2, 0.03); }, id + ': đổi cỡ bất kỳ');
}

// ---- 2) chuỗi dữ liệu: lưới -> Bàn LED -> SMIX, cho từng hiệu ứng
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const st = mem(), cl = new Clips(st), tab = cl.list().tabs[0].id, CL = {}, ids = new Set();
IDS.forEach((id, i) => {
  const r = cl.clipSet(tab, i, { type: 'fx', fxId: id, params: { color: '#10a0f0', speed: 1 + i / 10 } });
  assert.equal(r.reason, null, id + ': đặt vào lưới'); assert.equal(r.clip.missing, false, id + ': không bị mất'); assert.ok(!r.clip.file, id + ': lưới không lưu file');
  const fc = fxClip(r.clip, r.clip.name); assert.ok(fc && fc.kind === 'fx', id + ': fxClip ra clip Bàn LED');
  assert.equal(fc.url, '', id + ': không URL'); assert.equal(fc.path, '', id + ': không đường dẫn'); assert.equal(fc.audio, false, id + ': tắt tiếng'); assert.equal(fc.fx.id, id);
  assert.ok(fc.id.length <= 80 && /^fx:[\w-]+:[0-9a-f]{8}$/.test(fc.id), id + ': id mixer hợp lệ ' + fc.id); ids.add(fc.id);
  assert.deepEqual(normClip(JSON.parse(JSON.stringify(fc))), fc, id + ': normClip giữ nguyên clip fx');
  CL['c' + i] = fc;
});
assert.equal(ids.size, 8, '8 clip -> 8 id mixer khác nhau');
{ // lưu / đọc lại
  const back = new Clips(st).getTab(tab); assert.equal(back.count, 8); assert.equal(back.missingCount, 0);
  assert.deepEqual(back.slots.slice(0, 8).map(c => c.fxId), IDS, 'đọc lại đúng thứ tự hiệu ứng');
  assert.deepEqual(back.slots.slice(0, 8).map(c => c.params.speed), IDS.map((_, i) => Math.round((1 + i / 10) * 100) / 100), 'đọc lại giữ tốc độ');
}
{ // SMIX: cả 8 clip fx chạy cùng lúc trên 4 lớp (tối đa), không tính vào trần video, trần video = 1 vẫn không chặn fx
  const km = new K.Kmix(mem(), { clipHas: id => id in CL }); const deck = km.get().deck;
  assert.equal(km.setMaxVideos(1).reason, null);
  for (let r = 0; r < 4; r++) km.cellSet(deck, r, 0, 'c' + r);
  km.runCol(0); let p = km.plan(id => CL[id] || null, true);
  assert.deepEqual(p.layers.map(l => l.state), ['play', 'play', 'play', 'play'], '4 lớp fx cùng chạy dù trần video = 1'); assert.equal(p.skipped.length, 0);
  assert.deepEqual(p.layers.map(l => l.clip.fx.id), IDS.slice(0, 4));
  for (let r = 0; r < 4; r++) km.cellSet(deck, r, 1, 'c' + (r + 4));
  km.runCol(1); p = km.plan(id => CL[id] || null, true); assert.deepEqual(p.layers.map(l => l.clip.fx.id), IDS.slice(4, 8), 'cột 2 chạy 4 hiệu ứng còn lại (nhóm Cưới + Sao)');
  assert.equal(km.plan(id => CL[id] || null, false).layers.length, 0, 'rời SMIX: dọn sạch');
}
{ // hiệu ứng không còn trong app: Bị mất, không phát, không ném lỗi
  const c2 = new Clips(mem()), t2 = c2.list().tabs[0].id; c2.clipSet(t2, 0, { type: 'fx', fxId: 'daxoa' });
  const s = c2.getTab(t2).slots[0]; assert.equal(s.missing, true); assert.equal(fxClip(s, 'x'), null, 'fxClip từ chối hiệu ứng không còn');
}
console.log('19.6 LED FX tổng (8 hiệu ứng × 4 bộ tuỳ chọn chạy 2 giây không lỗi, FPS ' + JSON.stringify(fpsOf) + ' trong 25–30; lưới → Bàn LED → SMIX: id duy nhất, không file/URL, không tính vào trần video, lưu/đọc lại, hiệu ứng mất): đạt');
