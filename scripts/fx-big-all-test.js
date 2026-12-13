'use strict';
// U11.12b (node) — TEST TỔNG của «LED FX lớn» (U11.1 → U11.12a): cả 269 hiệu ứng, không cần Electron/DOM/mạng.
//  1) DANH MỤC khớp hằng số trong code: 8 nền cũ + 201 mẫu lô (7 lô) = 209 mẫu làm clip nền · 5 nền «Visual LED» · 204 mẫu «LED Effect» · 30 «LED viền» · 30 «Hiệu ứng màn»;
//     id duy nhất + an toàn (chỉ a-z 0-9 _), tên không trùng trong từng tab, mỗi mẫu có màu hợp lệ + cỡ vẽ hợp lệ, phân vùng tab/clip nhất quán;
//  2) MỖI HIỆU ỨNG CHẠY 1 GIÂY (đồng hồ giả 60 Hz) qua đúng bộ gắn `mount()` + bộ chạy thật, theo VAI TRÒ của nó:
//       · làm CLIP NỀN (209 mẫu, không env) · · làm LỚP PHỦ trên Program (269 mẫu = 264 + 5 Visual LED; env overlay, mật độ 1) ·
//     mỗi lần: không lỗi, FPS đo được 25–30,5 (trần 30), ≥ 25 khung, mỗi khung có lệnh vẽ; thêm 2 lần chạy cực trị (tốc độ 0,2×/3× + mật độ 0,25/2 đổi giữa chừng, tuỳ chọn hỏng, theo nhịp) không ném lỗi;
//  3) CHUỖI DỮ LIỆU cho cả 209 clip nền: ô lưới (Clips) → clip Bàn LED (fxClip → normClip) → SMIX (kế hoạch vẽ): id mixer duy nhất, không file/URL, tắt tiếng, KHÔNG tính vào trần video, lưu/đọc lại giữ nguyên;
//     mẫu «LED viền» / «Hiệu ứng màn» bị từ chối làm clip; hiệu ứng không còn trong app = «Bị mất», không ném lỗi.
// FPS ở GPU/CPU thật của Chromium (vẽ 960×540 thật) do `fx-big-all-ui-test.js` đo; ở đây chỉ kiểm bộ chạy + mã vẽ không lỗi.
const assert = require('assert');
const F = require('../renderer/fx-gen'), P = require('../renderer/fx-particles');
const LOTS = ['fx-lot-cuoi', 'fx-lot-letet', 'fx-lot-sankhau', 'fx-lot-anhsang', 'fx-lot-thiennhien', 'fx-lot-vuinhon', 'fx-lot-congnghe'];
for (const lot of LOTS) require('../renderer/' + lot).register(F, P);
require('../renderer/fx-lot-vien').register(F, require('../renderer/fx-border'));
require('../renderer/fx-lot-man').register(F, require('../renderer/fx-screen'));
const { Clips } = require('../main/clips');
const { fxClip, normClip } = require('../main/mixer');
const K = require('../main/kmix');

// ---------------------------------------------------------------- 1) danh mục
const EXPECT_GROUP = { 'Cưới': 33, 'Lễ Tết': 30, 'Sân khấu': 30, 'Ánh sáng': 30, 'Thiên nhiên': 30, 'Vui nhộn': 28, 'Công nghệ': 23 };
const LED_EFFECT_N = Object.values(EXPECT_GROUP).reduce((a, b) => a + b, 0);   // 204 (3 mẫu GĐ19.3 + 201 mẫu lô)
const OV = F.overlayList(), VL = F.visualList(), CL = F.clipList(), OLD = F.list();
const tabOf = d => d.tab || 'LED Effect';
assert.equal(LED_EFFECT_N, 204);
assert.equal(OLD.length, 8, 'list() giữ đúng 8 nền cũ (dữ liệu/test GĐ19 không đổi)');
assert.equal(VL.length, 5, 'tab Visual LED = 5 nền đục');
assert.equal(OV.length, 204 + 30 + 30, 'overlayList() = 204 LED Effect + 30 LED viền + 30 Hiệu ứng màn');
assert.equal(CL.length, 8 + 201, 'clipList() = 8 nền + 201 mẫu lô');
const ledEffect = OV.filter(d => tabOf(d) === 'LED Effect'), vien = OV.filter(d => d.tab === 'LED viền'), man = OV.filter(d => d.tab === 'Hiệu ứng màn');
assert.equal(ledEffect.length, LED_EFFECT_N); assert.equal(vien.length, 30); assert.equal(man.length, 30);
assert.ok(OV.every(d => d.tab === undefined || d.tab === 'LED viền' || d.tab === 'Hiệu ứng màn'), 'tab lạ trong overlayList()');
for (const [g, n] of Object.entries(EXPECT_GROUP)) assert.equal(ledEffect.filter(d => d.group === g).length, n, 'LED Effect · nhóm ' + g + ' = ' + n);
assert.equal(new Set(ledEffect.map(d => d.group)).size, 7, 'LED Effect: đúng 7 nhóm');
for (const [label, arr] of [['LED viền', vien], ['Hiệu ứng màn', man]]) {
  const gs = new Set(arr.map(d => d.group)); for (const g of Object.keys(EXPECT_GROUP)) assert.ok(gs.has(g), label + ' có nhóm ' + g);
  assert.equal(gs.size, 7, label + ': đúng 7 nhóm');
}
// phân vùng: mọi hiệu ứng thuộc đúng một nhóm (Visual · LED Effect · LED viền · Hiệu ứng màn) và tập clip khớp
const ALL = new Map();
for (const d of VL.concat(OV)) { assert.ok(!ALL.has(d.id), 'id trùng giữa các tab: ' + d.id); ALL.set(d.id, d); }
assert.equal(ALL.size, 5 + 264, '269 hiệu ứng khác nhau');
assert.ok(OLD.every(d => ALL.has(d.id)), '8 nền cũ đều có trong bảng LED FX');
assert.deepEqual(CL.map(d => d.id).slice(0, 8), OLD.map(d => d.id), '8 nền cũ đứng đầu clipList()');
const clipIds = new Set(CL.map(d => d.id)); assert.equal(clipIds.size, CL.length, 'clipList() không trùng id');
for (const d of ALL.values()) {
  const def = F.get(d.id); assert.ok(def && typeof def.make === 'function', d.id + ': có hàm vẽ');
  assert.ok(/^[a-z0-9_]{2,40}$/.test(d.id), d.id + ': id an toàn');
  assert.ok(typeof d.name === 'string' && d.name.trim() === d.name && d.name.length >= 2 && d.name.length <= 60, d.id + ': tên hợp lệ');
  assert.ok(/^#[0-9a-f]{6}$/.test(d.color), d.id + ': màu mặc định hợp lệ ' + d.color);
  assert.ok(def.w >= 16 && def.w <= 1920 && def.h >= 16 && def.h <= 1080, d.id + ': cỡ vẽ ' + def.w + '×' + def.h);
  const tab = VL.includes(d) ? 'Visual LED' : tabOf(d);
  assert.equal(F.canClip(d.id), clipIds.has(d.id), d.id + ': canClip khớp clipList');
  assert.equal(F.canClip(d.id), tab === 'LED Effect' || (tab === 'Visual LED' && OLD.some(o => o.id === d.id)), d.id + ': chỉ LED Effect + 5 nền làm được clip nền (' + tab + ')');
  assert.equal(def.visual === true, tab === 'Visual LED', d.id + ': cờ visual chỉ ở tab Visual LED');
  assert.equal(def.overlay === true, tab !== 'Visual LED', d.id + ': overlay chỉ ở 3 tab còn lại');
}
for (const tab of ['Visual LED', 'LED Effect', 'LED viền', 'Hiệu ứng màn']) {
  const arr = [...ALL.values()].filter(d => (VL.includes(d) ? 'Visual LED' : tabOf(d)) === tab), names = arr.map(d => d.name);
  assert.equal(new Set(names).size, names.length, tab + ': tên không trùng');
}
for (const bad of ['', 'khongco', null, undefined, 5, '../wave', {}]) { assert.equal(F.get(bad), null, 'get(' + String(bad) + ') = null'); assert.equal(F.canClip(bad), false); }

// ---------------------------------------------------------------- 2) mỗi hiệu ứng chạy 1 giây bằng đồng hồ giả 60 Hz
function fakeCanvas(w, h) {
  const calls = {}; const hit = n => { calls[n] = (calls[n] || 0) + 1; };
  const grad = { addColorStop() { hit('stop'); } };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createConicGradient' ? () => grad : k === 'createImageData' ? (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }) : k === 'getImageData' ? (x, y, iw, ih) => ({ data: new Uint8ClampedArray(Math.max(1, iw * ih) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'canvas' ? null : (...a) => { hit(String(k)); }), set: () => true });
  return { width: w, height: h, getContext: () => ctx, calls, style: {}, dataset: {}, className: '', remove() {}, ownerDocument: { createElement: () => fakeCanvas(64, 64) } };
}
const drawn = c => (c.calls.fillRect || 0) + (c.calls.drawImage || 0) + (c.calls.fill || 0) + (c.calls.stroke || 0) + (c.calls.putImageData || 0) + (c.calls.fillText || 0) + (c.calls.clearRect || 0);
function world() {   // trình duyệt giả: host + cửa sổ có requestAnimationFrame do bài test điều khiển
  let handle = 0, now = 0; const q = new Map(), kids = [];
  const win = { requestAnimationFrame: cb => { const h = ++handle; q.set(h, cb); return h; }, cancelAnimationFrame: h => q.delete(h) };
  const doc = { createElement: () => fakeCanvas(0, 0), hidden: false, defaultView: win };
  const host = { ownerDocument: doc, kids, appendChild(c) { kids.push(c); } };
  return { host, doc, pending: () => q.size, step(ms, each) { const end = now + ms; while (now < end) { now += 1000 / 60; const cbs = [...q.values()]; q.clear(); for (const cb of cbs) cb(now); if (each) each(now); } }, kids };
}
const fpsClip = {}, fpsOv = {};
function runOne(id, opts, env, mid) {
  const w = world(), m = F.mount(w.host, id, opts, env); assert.ok(m, id + ': gắn được (' + (env ? 'lớp phủ' : 'clip nền') + ')');
  const cv = m.canvas; let fired = false;
  w.step(1000, now => { if (mid && !fired && now >= 500) { fired = true; mid(m, cv); } });
  const info = m.info(); m.pause(); assert.equal(w.pending(), 0, id + ': dừng thì không còn hẹn khung'); m.destroy();
  return { info, cv };
}
for (const [id, def] of [...ALL.keys()].map(i => [i, F.get(i)])) {
  const tag = def.visual ? 'Visual' : def.tab || 'LED Effect';
  // vai trò 1: LỚP PHỦ trên Program (mọi hiệu ứng)
  {
    const { info, cv } = runOne(id, {}, { overlay: true, density: 1, fpsCap: 30 });
    assert.equal(info.error, '', id + ' (' + tag + ', phủ): không lỗi vẽ');
    assert.ok(info.frames >= 25 && info.frames <= 32, id + ' (phủ): 1 giây ≈ 30 khung ở trần 30 (được ' + info.frames + ')');
    assert.ok(info.fps >= 25 && info.fps <= 30.5, id + ' (phủ): FPS ' + info.fps + ' trong 25–30,5');
    assert.ok(drawn(cv) >= info.frames, id + ' (phủ): mỗi khung có lệnh vẽ (' + drawn(cv) + '/' + info.frames + ')');
    fpsOv[id] = info.fps;
  }
  // vai trò 2: CLIP NỀN (209 mẫu)
  if (F.canClip(id)) {
    const { info, cv } = runOne(id, {});
    assert.equal(info.error, '', id + ' (clip nền): không lỗi vẽ');
    assert.ok(info.frames >= 25 && info.frames <= 32, id + ' (clip nền): ≈ 30 khung (được ' + info.frames + ')');
    assert.ok(info.fps >= 25 && info.fps <= 30.5, id + ' (clip nền): FPS ' + info.fps);
    assert.ok((cv.calls.fillRect || 0) + (cv.calls.putImageData || 0) + (cv.calls.drawImage || 0) >= 1, id + ' (clip nền): tô kín khung bằng nền riêng (clip không trong suốt)');
    fpsClip[id] = info.fps;
  }
  // cực trị: tốc độ/mật độ/màu đổi giữa chừng, tuỳ chọn hỏng, theo nhịp — không ném lỗi, vẫn vẽ
  for (const [label, opts, env, mid] of [
    ['chậm 0,2× + mật độ 0,25', { color: '#ff8800', speed: 0.2 }, { overlay: true, density: 0.25 }, (m, c) => { m.setOpts({ color: '#a020ff', speed: 3 }); m.setDensity(2); }],
    ['nhanh 3× + mật độ 2', { color: '#00ff88', speed: 3, beat: true }, { overlay: true, density: 2 }, (m) => { m.beat({ running: true, beat: 1 }); m.setDensity(0.25); }],
    ['tuỳ chọn hỏng', { color: 'hỏng', speed: 'x', beat: 'y' }, { overlay: true, density: 'z' }, (m) => { m.setOpts(null); m.setOpts({ speed: -5, color: 12 }); m.setDensity(NaN); }]
  ]) {
    const { info, cv } = runOne(id, opts, env, mid);
    assert.equal(info.error, '', id + ' (' + label + '): không lỗi vẽ'); assert.ok(info.frames >= 25, id + ' (' + label + '): có vẽ (' + info.frames + ' khung)'); assert.ok(drawn(cv) >= info.frames, id + ' (' + label + '): mỗi khung có vẽ');
  }
  // cửa sổ ẩn → không vẽ; hiện lại → vẽ tiếp
  {
    const w = world(), m = F.mount(w.host, id, {}, { overlay: true, density: 1 }); w.step(300); const f1 = m.info().frames;
    w.doc.hidden = true; w.step(500); assert.equal(m.info().frames, f1, id + ': ẩn thì đứng khung'); w.doc.hidden = false; w.step(500); assert.ok(m.info().frames > f1, id + ': hiện lại thì vẽ tiếp'); m.destroy();
  }
}
// mẫu «LED viền»/«Hiệu ứng màn» không làm clip; nền «Visual LED» phủ được; mẫu hạt phủ được
for (const d of vien.concat(man)) { assert.equal(F.canClip(d.id), false, d.id + ': không làm clip'); }
assert.equal(F.mount(world().host, vien[0].id, {}, undefined) !== null, true, 'mount() không env vẫn gắn được (ranh giới do canClip ở main chặn, không phải ở mount)');
assert.equal(F.mount(world().host, 'wave', {}, { overlay: true }) !== null, true, 'nền Visual LED phủ được');
assert.equal(F.mount(world().host, 'daxoa', {}, {}), null, 'hiệu ứng không tồn tại: mount = null');
assert.equal(F.mount(null, 'wave', {}, {}), null, 'host rỗng: mount = null');

// ---------------------------------------------------------------- 3) chuỗi dữ liệu: lưới → Bàn LED → SMIX cho cả 209 clip nền
const mem = () => { const m = {}; return { get: (k, d) => (m[k] === undefined ? d : JSON.parse(JSON.stringify(m[k]))), set: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); } }; };
const CLIP = {}, mixIds = new Set(), order = CL.map(d => d.id), stores = [];
for (let base = 0; base < order.length; base += 12) {
  const st = mem(), cl = new Clips(st), tab = cl.list().tabs[0].id, chunk = order.slice(base, base + 12); stores.push([st, tab, chunk]);
  chunk.forEach((id, i) => {
    const speed = Math.round((0.5 + ((base + i) % 25) / 10) * 100) / 100, color = F.get(id).color;
    const r = cl.clipSet(tab, i, { type: 'fx', fxId: id, name: F.get(id).name, params: { color, speed } });
    assert.equal(r.reason, null, id + ': đặt vào lưới'); assert.equal(r.clip.missing, false, id + ': không bị mất'); assert.ok(!r.clip.file, id + ': lưới không lưu file');
    assert.equal(r.clip.params.color, color, id + ': giữ màu riêng của mẫu');
    const fc = fxClip(r.clip, r.clip.name); assert.ok(fc && fc.kind === 'fx', id + ': fxClip ra clip Bàn LED');
    assert.equal(fc.url, '', id + ': không URL'); assert.equal(fc.path, '', id + ': không đường dẫn'); assert.equal(fc.audio, false, id + ': tắt tiếng'); assert.equal(fc.fx.id, id);
    assert.ok(fc.id.length <= 80 && /^fx:[\w-]+:[0-9a-f]{8}$/.test(fc.id), id + ': id mixer hợp lệ ' + fc.id); assert.ok(!mixIds.has(fc.id), id + ': id mixer trùng ' + fc.id); mixIds.add(fc.id);
    assert.deepEqual(normClip(JSON.parse(JSON.stringify(fc))), fc, id + ': normClip giữ nguyên clip fx');
    CLIP[id] = fc;
  });
}
assert.equal(mixIds.size, 209, '209 clip -> 209 id mixer khác nhau');
for (const [st, tab, chunk] of stores) {   // lưu rồi đọc lại
  const back = new Clips(st).getTab(tab); assert.equal(back.count, chunk.length); assert.equal(back.missingCount, 0, 'không ô nào bị mất sau khi đọc lại');
  assert.deepEqual(back.slots.slice(0, chunk.length).map(c => c.fxId), chunk, 'đọc lại đúng thứ tự hiệu ứng');
}
{ // SMIX: từng clip chạy ở lớp 1; rồi 4 lớp cùng lúc; trần video = 1 vẫn không chặn clip fx
  const km = new K.Kmix(mem(), { clipHas: id => id in CLIP }), deck = km.get().deck, lookup = id => CLIP[id] || null;
  assert.equal(km.setMaxVideos(1).reason, null);
  const idOf = id => 'c_' + id;
  for (const id of order) CLIP[idOf(id)] = CLIP[id];
  for (const id of order) { km.cellSet(deck, 0, 0, idOf(id)); km.runCol(0); const p = km.plan(lookup, true); assert.equal(p.layers[0].state, 'play', id + ': chạy ở lớp 1 của SMIX'); assert.equal(p.layers[0].clip.fx.id, id); assert.equal(p.skipped.length, 0, id + ': không bị bỏ qua vì trần video'); }
  for (let b = 0; b + 4 <= order.length; b += 4) {
    for (let r = 0; r < 4; r++) km.cellSet(deck, r, 1, idOf(order[b + r]));
    km.runCol(1); const p = km.plan(lookup, true);
    assert.deepEqual(p.layers.map(l => l.state), ['play', 'play', 'play', 'play'], 'bộ ' + b + ': 4 lớp fx cùng chạy dù trần video = 1'); assert.deepEqual(p.layers.map(l => l.clip.fx.id), order.slice(b, b + 4)); assert.equal(p.skipped.length, 0);
  }
  assert.equal(km.plan(lookup, false).layers.length, 0, 'rời SMIX: dọn sạch');
}
{ // mẫu viền / hiệu ứng màn: lưới vẫn chấp nhận id (R2) nhưng main từ chối ở hộp chọn (canClip=false); hiệu ứng đã xoá = Bị mất, không ném lỗi
  const c2 = new Clips(mem()), t2 = c2.list().tabs[0].id; c2.clipSet(t2, 0, { type: 'fx', fxId: 'daxoa' });
  const s = c2.getTab(t2).slots[0]; assert.equal(s.missing, true, 'hiệu ứng không còn: Bị mất'); assert.equal(fxClip(s, 'x'), null, 'fxClip từ chối hiệu ứng không còn');
}
const range = o => { const v = Object.values(o); return Math.min(...v) + '–' + Math.max(...v); };
console.log('fx-big-all-test (U11.12b): OK — 269 hiệu ứng (5 Visual LED · 204 LED Effect · 30 LED viền · 30 Hiệu ứng màn), mỗi cái chạy 1 giây ở vai trò phủ (FPS ' + range(fpsOv) + ') và 209 cái làm clip nền (FPS ' + range(fpsClip) + '); lưới → Bàn LED → SMIX cho 209 clip');
