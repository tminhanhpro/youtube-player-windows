'use strict';
// GĐ18.8 — phần main của đồng hồ FPS (main/kmixfps.js) bằng node: chỉ nhận lớp SMIX có thật, kẹp số, cờ chỉ nhận đúng true, hết hạn thì bỏ, không đụng dữ liệu khác (R11).
const assert = require('assert'), fs = require('fs'), path = require('path');
const { createKmixFps, sanitize, STALE_MS, MAX_LAYERS } = require('../main/kmixfps');

const ids = ['lAAAAA', 'lBBBBB', 'lCCCCC'];
const good = { raf: 59.96, playing: 2, hidden: false, rafBad: false, layers: [
  { id: 'lAAAAA', fps: 29.97, nominal: 30, rate: 1, drop: 0, playing: true, bad: false },
  { id: 'lBBBBB', fps: 11.04, nominal: 30, rate: 0.37, drop: 0.2, playing: true, bad: true } ] };

// 1) dữ liệu tốt đi qua, làm tròn, tính slow/overloaded
let c = sanitize(good, ids);
assert.equal(c.raf, 60); assert.equal(c.playing, 2); assert.equal(c.hidden, false); assert.equal(c.layers.length, 2);
assert.equal(c.layers[0].fps, 30); assert.equal(c.layers[1].fps, 11); assert.equal(c.layers[1].rate, 0.37);
assert.deepEqual(c.slow, ['lBBBBB']); assert.equal(c.overloaded, true); assert.equal(c.rafBad, false);
c = sanitize({ ...good, layers: [good.layers[0]] }, ids); assert.deepEqual(c.slow, []); assert.equal(c.overloaded, false);
c = sanitize({ ...good, layers: [good.layers[0]], rafBad: true }, ids); assert.equal(c.overloaded, true, 'rAF chậm cũng là quá tải'); assert.equal(c.rafBad, true);

// 2) dữ liệu hỏng bị từ chối
for (const bad of [null, undefined, 5, 'x', [], {}, { layers: 'x' }, { layers: null }]) assert.equal(sanitize(bad, ids), null, JSON.stringify(bad));

// 3) id lạ/trùng/không phải chuỗi bị bỏ; bị báo "bad" nhưng không playing thì không tính slow
c = sanitize({ raf: 60, playing: 1, layers: [
  { id: 'lZZZZZ', fps: 1, playing: true, bad: true }, { id: 5, fps: 1, playing: true, bad: true }, { fps: 1 }, null, 'x',
  { id: 'lAAAAA', fps: 30, playing: true, bad: false }, { id: 'lAAAAA', fps: 2, playing: true, bad: true },
  { id: 'lCCCCC', fps: 0, playing: false, bad: true } ] }, ids);
assert.deepEqual(c.layers.map(l => l.id), ['lAAAAA', 'lCCCCC'], 'chỉ lớp thật, không trùng'); assert.equal(c.layers[0].fps, 30, 'lấy bản ghi đầu');
assert.deepEqual(c.slow, [], 'lớp không playing không bị tính chậm'); assert.equal(c.layers[1].bad, false);

// 4) số bị kẹp, NaN/Infinity/chuỗi -> null, cờ chỉ nhận đúng true
c = sanitize({ raf: 99999, playing: 999, hidden: 'true', rafBad: 1, layers: [
  { id: 'lAAAAA', fps: -5, nominal: Infinity, rate: 1e9, drop: 7, playing: 'yes', bad: 'true' },
  { id: 'lBBBBB', fps: NaN, nominal: '30', rate: null, drop: undefined, playing: true, bad: 1 } ] }, ids);
assert.equal(c.raf, 1000); assert.equal(c.playing, MAX_LAYERS); assert.equal(c.hidden, false); assert.equal(c.rafBad, false);
assert.equal(c.layers[0].fps, 0); assert.equal(c.layers[0].nominal, null); assert.equal(c.layers[0].rate, 20); assert.equal(c.layers[0].drop, 1); assert.equal(c.layers[0].playing, false); assert.equal(c.layers[0].bad, false);
assert.equal(c.layers[1].fps, null); assert.equal(c.layers[1].nominal, null); assert.equal(c.layers[1].rate, null); assert.equal(c.layers[1].drop, null); assert.equal(c.layers[1].bad, false);
c = sanitize({ raf: 'abc', layers: [] }, ids); assert.equal(c.raf, null); assert.equal(c.playing, 0);

// 5) trần số lớp
const many = Array.from({ length: 30 }, (_, i) => 'l' + String(i).padStart(5, '0'));
c = sanitize({ raf: 60, playing: 1, layers: many.map(id => ({ id, fps: 30, playing: true })) }, many); assert.equal(c.layers.length, MAX_LAYERS);
assert.equal(sanitize(good, undefined).layers.length, 0, 'không biết lớp nào hợp lệ thì không nhận lớp nào');

// 6) createKmixFps: ingest/info/hết hạn/reset, lớp lấy lúc nhận (lớp mới thêm được nhận ngay)
let t = 1000, cur = ids.slice();
const f = createKmixFps({ layerIds: () => cur, now: () => t });
assert.equal(f.info(), null); assert.equal(f.ingest('rác'), null); assert.equal(f.info(), null);
const i1 = f.ingest(good); assert.equal(i1.t, 1000); assert.equal(f.info(), i1);
t += STALE_MS; assert.equal(f.info(), i1, 'đúng hạn vẫn còn'); t += 1; assert.equal(f.info(), null, 'quá hạn thì bỏ');
f.ingest(good); f.reset(); assert.equal(f.info(), null);
cur = ['lBBBBB']; assert.deepEqual(f.ingest(good).layers.map(l => l.id), ['lBBBBB'], 'lớp bị xoá khỏi SMIX thì bị bỏ');
let boom = createKmixFps({ layerIds: () => { throw new Error('x'); } }); assert.equal(boom.ingest(good).layers.length, 0, 'lấy danh sách lớp lỗi thì không nhận lớp nào, không ném');

// 7) R11: file này không require nhạc/hàng đợi/Bàn LED/electron
const src = fs.readFileSync(path.join(__dirname, '..', 'main', 'kmixfps.js'), 'utf8');
for (const m of ['controller', 'mixer', 'player', 'clips', 'electron', 'screen']) assert.ok(!new RegExp("require\\('[^']*" + m).test(src), 'không require ' + m);

// 8) nối main.js: chỉ nhận từ cửa sổ chủ khi đang xem, chỉ đẩy cho cửa sổ SMIX, tắt thì xoá số liệu
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
assert.ok(/ipcMain\.on\('kmix-fps'[\s\S]{0,200}kmixFpsOn[\s\S]{0,120}tv\.masterId\(\)/.test(mainSrc), 'kmix-fps chỉ nhận từ cửa sổ chủ khi đang xem');
assert.ok(/kmixViewSend\('kmix-fps', info\)/.test(mainSrc), 'chỉ đẩy cho cửa sổ SMIX và ma trận nhúng (S9.4)');
assert.ok(/settings\.uiMode === 'SMIX'/.test(mainSrc.slice(mainSrc.indexOf('function kmixFpsWatchOn'), mainSrc.indexOf('function kmixFpsWatchOn') + 200)), 'chỉ đo ở chế độ SMIX');
assert.ok(/modeApi\.set = m => \{ const r = setM\(m\); kmixFpsWatchPush\(\); return r; \}/.test(mainSrc), 'đổi chế độ thì cập nhật bật/tắt đo');
assert.ok(/kmixFpsGet:/.test(mainSrc) && /e\.sender\.send\('kmix-fps-watch', true\)/.test(mainSrc), 'cửa sổ SMIX lấy được số liệu; TV mở sau vẫn nhận lệnh đo');

console.log('kmix-fps-main-test: OK');
